<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Delete, Paperclip, Refresh, UploadFilled } from '@element-plus/icons-vue'
import api from '@/api'
import { fileUploadPolicies } from '@/config/fileUploadPolicies'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  businessType: { type: String, default: '' },
  accept: { type: String, default: undefined },
  maxSizeMb: { type: Number, default: undefined },
  maxFiles: { type: Number, default: undefined },
  multiple: { type: Boolean, default: undefined },
  autoUpload: { type: Boolean, default: false },
  selectionOnly: { type: Boolean, default: false },
  variant: { type: String, default: 'dropzone' },
  disabled: { type: Boolean, default: false },
  showFileList: { type: Boolean, default: true },
  buttonText: { type: String, default: '' },
  helperText: { type: String, default: undefined },
})

const emit = defineEmits(['update:modelValue', 'success', 'upload-error', 'preview', 'select'])
const inputRef = ref(null)
const componentUnmounted = ref(false)
// 组件先更新本地文件列表，再通知父组件同步 v-model。
const files = ref([...(props.modelValue || [])])
// 同步父组件主动回填或清空的文件列表。
watch(() => props.modelValue, (next) => {
  if (next !== files.value) files.value = [...(next || [])]
})
const activeUploads = new Map()
const knownUrls = new Set()
watch(files, (items) => {
  for (const item of items) {
    if (item.url) knownUrls.add(item.url)
  }
}, { immediate: true, deep: true })
const isUploading = computed(() => files.value.some((item) => item.status === 'uploading'))
const policy = computed(() => fileUploadPolicies[props.businessType] || {})
const acceptValue = computed(() => props.accept ?? policy.value.accept ?? '')
const maxSizeMb = computed(() => props.maxSizeMb ?? policy.value.maxSizeMb ?? 30)
const maxFiles = computed(() => props.maxFiles ?? policy.value.maxFiles ?? 5)
const multiple = computed(() => props.multiple ?? policy.value.multiple ?? true)
const helperText = computed(() => props.helperText ?? policy.value.helperText ?? '')
const allowedExtensions = computed(() => acceptValue.value
  .split(',')
  .map((value) => value.trim().toLowerCase())
  .filter((value) => value.startsWith('.')))

const emitFiles = (next) => { files.value = next; emit('update:modelValue', next) }

function openPicker() {
  if (!props.disabled) inputRef.value?.click()
}

function validateFile(file) {
  if (file.size > maxSizeMb.value * 1024 * 1024) {
    return `「${file.name}」超过 ${maxSizeMb.value} MB，请选择较小的文件`
  }

  if (allowedExtensions.value.length) {
    const lowerName = file.name.toLowerCase()
    const allowed = allowedExtensions.value.some((extension) => lowerName.endsWith(extension))
    if (!allowed) return `「${file.name}」格式不支持`
  }

  return ''
}

async function addFiles(fileList) {
  if (props.disabled) return

  const incoming = Array.from(fileList || [])
  if (!incoming.length) return

  let next = props.selectionOnly || !multiple.value ? [] : [...files.value]
  const accepted = []
  const rejected = []

  for (const file of incoming) {
    const validationError = validateFile(file)
    if (validationError) {
      rejected.push(validationError)
      continue
    }

    const currentCount = multiple.value ? next.length : accepted.length
    if (currentCount >= maxFiles.value) {
      rejected.push(`最多只能添加 ${maxFiles.value} 个文件`)
      continue
    }

    const item = {
      uid: `upload-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name: file.name,
      size: file.size,
      raw: file,
      status: 'ready',
      progress: 0,
    }
    next.push(item)
    accepted.push(item)
  }

  if (!accepted.length && !multiple.value && !props.selectionOnly) next = [...files.value]
  if (!props.selectionOnly) emitFiles(next)
  rejected.forEach((message) => ElMessage.warning(message))

  if (props.selectionOnly) {
    const rawFiles = accepted.map((item) => item.raw)
    if (rawFiles.length) emit('select', multiple.value ? rawFiles : rawFiles[0])
    return
  }

  if (props.autoUpload) {
    for (const item of accepted) {
      if (componentUnmounted.value) break
      await uploadItem(item.uid).catch(() => {})
    }
  }
}

function handleInputChange(event) {
  addFiles(event.target.files)
  event.target.value = ''
}

function handleDrop(event) {
  event.preventDefault()
  if (!props.disabled) addFiles(event.dataTransfer?.files)
}

function updateItem(uid, patch) {
  const index = files.value.findIndex((item) => item.uid === uid)
  if (index === -1 || componentUnmounted.value) return false

  const next = [...files.value]
  next[index] = { ...next[index], ...patch }
  emitFiles(next)
  return true
}

function uploadItem(uid) {
  const active = activeUploads.get(uid)
  if (active) return active

  const job = Promise.resolve().then(() => uploadCurrentFile(uid)).finally(() => activeUploads.delete(uid))
  activeUploads.set(uid, job)
  return job
}

function uploadErrorMessage(error) {
  const response = error?.response
  const data = response?.data
  const status = response?.status === 200 ? data?.code : response?.status
  if (status === 401) return '登录已失效，请重新登录后再上传'
  if (status === 413) return `文件超过上传大小限制（页面上限 ${maxSizeMb.value} MB）`

  const detail = data?.message || data?.msg
  if (typeof detail === 'string' && detail.trim()) return detail.trim()
  if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') return '上传超时，请重试'
  if (error?.request && !status) return '未收到上传响应，请检查网络后重试'
  if (status === 403) return '服务器拒绝了上传，请联系管理员'
  return status ? '上传未成功，请重试' : error?.message || '上传失败，请重试'
}

async function uploadCurrentFile(uid) {
  const item = files.value.find((candidate) => candidate.uid === uid)
  if (!props.businessType) throw new Error('缺少文件业务类型')
  const rawFile = item?.raw || item?.file
  if (!item || !rawFile || item.url) return item

  if (!updateItem(uid, { status: 'uploading', progress: 0, error: '' })) return

  try {
    const response = await api.uploadFile(rawFile, props.businessType, {
      timeout: 120000,
      handleErrorLocally: true,
      onUploadProgress: (event) => {
        if (!event.total || !activeUploads.has(uid)) return
        updateItem(uid, { progress: Math.round((event.loaded * 100) / event.total) })
      },
    })
    if (response?.code !== 200 && response?.code !== 0) {
      throw new Error(response?.message || response?.msg || '上传失败')
    }

    const data = response?.data || {}
    if (!data.url) throw new Error('上传完成，但服务器没有返回文件地址')
    const uploaded = {
      ...item,
      name: data.name || item.name,
      url: data.url,
      size: data.size ?? item.size,
      mime_type: data.mime_type || '',
      raw: undefined,
      file: undefined,
      status: 'success',
      progress: 100,
      error: '',
    }
    if (!updateItem(uid, uploaded)) {
      api.cleanupUploadedFile(data.url).catch(() => {})
      return
    }
    knownUrls.add(data.url)
    emit('success', uploaded, response)
    return uploaded
  } catch (error) {
    const message = uploadErrorMessage(error)
    if (!updateItem(uid, { status: 'error', error: message })) return
    const failure = error && typeof error === 'object' ? error : new Error(message, { cause: error })
    failure.messageShown = true
    emit('upload-error', failure, item)
    if (!props.showFileList) ElMessage.error(`${item.name}：${message}`)
    throw failure
  }
}

async function uploadPending() {
  const pending = files.value.filter((item) => !item.url && (item.raw || item.file))
  const errors = []
  for (const item of pending) {
    try {
      await uploadItem(item.uid)
    } catch (error) {
      errors.push(error)
    }
  }
  if (errors.length) throw errors[0]
  await nextTick()
  return files.value
}

function removeFile(uid) {
  emitFiles(files.value.filter((item) => item.uid !== uid))
}

function retryFile(uid) {
  uploadItem(uid).catch(() => {})
}

function previewFile(item) {
  if (item.url) emit('preview', item)
}

onBeforeUnmount(() => {
  componentUnmounted.value = true
  for (const url of knownUrls) {
    api.cleanupUploadedFile(url).catch(() => {})
  }
})

defineExpose({ uploadPending, openPicker, isUploading })
</script>

<template>
  <div
    class="file-upload-field"
    :class="[`is-${variant}`, { 'is-disabled': disabled }]"
    @dragover.prevent
    @drop="handleDrop"
  >
    <input
      ref="inputRef"
      class="file-upload-field__input"
      type="file"
      :accept="acceptValue"
      :multiple="multiple"
      :disabled="disabled"
      tabindex="-1"
      @change="handleInputChange"
    />

    <div v-if="variant === 'dropzone'" class="file-upload-field__dropzone">
      <button
        class="file-upload-field__trigger"
        type="button"
        :disabled="disabled"
        :aria-label="buttonText || '点击或拖拽文件上传'"
        @click="openPicker"
      >
        <slot name="trigger" :files="files" :open="openPicker">
          <el-icon aria-hidden="true"><Paperclip /></el-icon>
          <span>{{ buttonText || '点击或拖拽文件上传' }}</span>
        </slot>
      </button>
      <p v-if="helperText" class="file-upload-field__hint">{{ helperText }}</p>
    </div>

    <div v-else class="file-upload-field__button-wrap">
      <button
        class="file-upload-field__button"
        type="button"
        :disabled="disabled"
        :aria-label="buttonText || '选择文件'"
        @click="openPicker"
      >
        <slot name="trigger" :files="files" :open="openPicker">
          <el-icon aria-hidden="true"><UploadFilled /></el-icon>
          <span>{{ buttonText || '选择文件' }}</span>
        </slot>
      </button>
      <p v-if="helperText" class="file-upload-field__hint">{{ helperText }}</p>
    </div>

    <ul v-if="showFileList && files.length" class="file-upload-field__list">
      <li v-for="item in files" :key="item.uid || item.url || item.name" class="file-upload-field__item">
        <button
          class="file-upload-field__name"
          type="button"
          :disabled="!item.url"
          @click="previewFile(item)"
        >
          {{ item.name }}
        </button>
        <span class="file-upload-field__status" :class="`is-${item.status || 'success'}`">
          {{ item.status === 'uploading' ? `上传中 ${item.progress || 0}%` : item.status === 'error' ? '上传失败' : item.url ? '已上传' : '待上传' }}
        </span>
        <button
          v-if="item.status === 'error' && (item.raw || item.file)"
          class="file-upload-field__icon-button"
          type="button"
          aria-label="重试上传"
          :disabled="disabled"
          @click="retryFile(item.uid)"
        >
          <el-icon><Refresh /></el-icon>
        </button>
        <button
          class="file-upload-field__icon-button"
          type="button"
          aria-label="移除文件"
          :disabled="disabled || item.status === 'uploading'"
          @click="removeFile(item.uid)"
        >
          <el-icon><Delete /></el-icon>
        </button>
        <p v-if="item.status === 'error' && item.error" class="file-upload-field__error" role="alert">{{ item.error }}</p>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.file-upload-field {
  width: 100%;
  color: #303133;
}

.file-upload-field__input {
  display: none;
}

.file-upload-field__dropzone {
  min-height: 78px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 14px 18px;
  border: 1px dashed #cbd5e1;
  border-radius: 6px;
  background: #fff;
  transition: border-color 160ms ease, background-color 160ms ease;
}

.file-upload-field__dropzone:hover,
.file-upload-field__dropzone:focus-within {
  border-color: #2b4c7e;
  background: #f8fafc;
}

.file-upload-field__trigger,
.file-upload-field__button {
  min-height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 4px 8px;
  border: 0;
  background: transparent;
  color: #425b7a;
  font: inherit;
  cursor: pointer;
}

.file-upload-field__button-wrap {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.is-button .file-upload-field__hint {
  text-align: left;
}

.is-button {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.file-upload-field__trigger:focus-visible,
.file-upload-field__button:focus-visible,
.file-upload-field__icon-button:focus-visible,
.file-upload-field__name:focus-visible {
  outline: 2px solid #2b4c7e;
  outline-offset: 2px;
}

.file-upload-field__trigger:hover,
.file-upload-field__button:hover {
  color: #2b4c7e;
}

.file-upload-field__hint {
  margin: 0;
  color: #596579;
  font-size: 12px;
  line-height: 1.45;
  text-align: center;
}

.file-upload-field__button {
  min-height: 40px;
  padding: 6px 12px;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
  background: #fff;
}

.file-upload-field__button:hover {
  border-color: #2b4c7e;
  background: #f8fafc;
}

.file-upload-field__list {
  display: grid;
  gap: 6px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}

.file-upload-field__item {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 9px;
  border: 1px solid #e4e9f0;
  border-radius: 5px;
  background: #fff;
}

.file-upload-field__item:has(.file-upload-field__error) {
  flex-wrap: wrap;
}

.file-upload-field__error {
  flex: 0 0 100%;
  margin: 0;
  color: #9b332a;
  font-size: 13px;
  overflow-wrap: anywhere;
}

.file-upload-field__name {
  min-width: 0;
  overflow: hidden;
  flex: 1;
  border: 0;
  background: transparent;
  color: #35465e;
  font: inherit;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-upload-field__name:not(:disabled) {
  cursor: pointer;
}

.file-upload-field__status {
  flex: none;
  color: #667085;
  font-size: 12px;
}

.file-upload-field__status.is-success {
  color: #34785b;
}

.file-upload-field__status.is-error {
  color: #b54747;
}

.file-upload-field__icon-button {
  width: 28px;
  height: 28px;
  flex: none;
  display: inline-grid;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #68778d;
  cursor: pointer;
}

.file-upload-field__icon-button:hover:not(:disabled) {
  background: #eef2f7;
  color: #2b4c7e;
}

.file-upload-field__icon-button:disabled,
.file-upload-field__trigger:disabled,
.file-upload-field__button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.is-disabled .file-upload-field__dropzone {
  background: #f8fafc;
}

@media (max-width: 600px) {
  .file-upload-field__item {
    flex-wrap: wrap;
  }

  .file-upload-field__name {
    flex-basis: calc(100% - 70px);
  }

  .file-upload-field__hint {
    max-width: 100%;
  }
}
</style>
