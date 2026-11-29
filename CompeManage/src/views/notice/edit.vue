<script setup>
import { reactive, ref, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft, Promotion } from '@element-plus/icons-vue'
import { formatTime } from '@/utils/format'
import FileUploadField from '@/components/FileUploadField.vue'
import { fileAttachmentsToJSON, normalizeFileAttachments } from '@/utils/fileAttachments'
import api from '@/api'
const route = useRoute()
const router = useRouter()
const formRef = ref(null)
const isSubmitting = ref(false)
const uploadRef = ref(null)
const noticeID = ref(Number(route.params.id) || null)
const isEditMode = computed(() => Number(route.params.id) > 0)
const noticeLoaded = ref(!isEditMode.value)
const loadingNotice = ref(false)
const isPublished = ref(false)
const savedSnapshot = ref('')
const creationNeedsVerification = ref(false)
const submissionError = ref('')
const localErrors = { handleErrorLocally: true }

const submitLabel = computed(() => isPublished.value ? '保存修改' : savedSnapshot.value ? '重新发布' : '确认发布')

// 2. 表单数据
const form = reactive({
  title: '',
  content: '',
  fileList: [],
  compID: route.query.compID || '',
})

// 3. 校验规则
const rules = {
  title: [{ required: true, message: '请输入通知标题', trigger: 'blur' }],
  content: [{ required: true, message: '请输入正文内容', trigger: 'blur' }],
}

const goBack = () => {
  router.back()
}

const isSuccessCode = (code) => code === 0 || code === 200

const getNotice = (response) => response?.data?.notice || response?.data

function submissionMessage(response, fallback) {
  const data = response?.data
  const message = data?.message || data?.msg || response?.message || response?.msg
  return typeof message === 'string' && message.trim() ? message.trim() : fallback
}

function saveNeedsVerification(response) {
  const status = response?.status === 200 ? response.data?.code : response?.status
  return !status || status >= 500 || status === 408
}

const handleSubmit = async () => {
  if (!formRef.value || !noticeLoaded.value || isSubmitting.value || creationNeedsVerification.value) return
  isSubmitting.value = true
  try {
    if (!await formRef.value.validate().catch(() => false)) return
    submissionError.value = ''
    if (!form.compID) {
      submissionError.value = '请从赛事通知列表进入此页，以便关联赛事。'
      return
    }
    const files = await uploadRef.value?.uploadPending()
    await saveAndPublish(files || form.fileList)
  } catch (error) {
    submissionError.value = '附件尚未全部上传成功。请根据文件旁的提示处理后再提交。'
  } finally {
    isSubmitting.value = false
  }
}

async function saveAndPublish(files) {
  const saveOnly = isPublished.value
  const attachment = fileAttachmentsToJSON(files)
  const snapshot = JSON.stringify([form.title, form.content, form.compID, attachment])

  if (snapshot !== savedSnapshot.value) {
    const params = new FormData()
    params.append('title', form.title)
    params.append('content', form.content)
    params.append('publish_time', formatTime(new Date()))
    params.append('compID', form.compID)
    params.append('attachment', attachment)

    try {
      const response = noticeID.value
        ? await api.updateNotice(noticeID.value, params, localErrors)
        : await api.createNotice(params, localErrors)
      if (!isSuccessCode(response?.code)) throw new Error('无法确认保存结果')

      const notice = getNotice(response)
      noticeID.value ||= Number(notice?.ID || notice?.id) || null
      if (!noticeID.value) throw new Error('保存响应缺少通知编号')

      savedSnapshot.value = snapshot
      if (notice?.status != null) isPublished.value = Number(notice.status) === 1
    } catch (error) {
      const response = error?.response
      if (saveNeedsVerification(response)) {
        creationNeedsVerification.value = !noticeID.value
        submissionError.value = '暂未确认通知是否保存成功。请先返回通知列表核对，再决定是否重试。'
      } else {
        submissionError.value = submissionMessage(response, '通知未能保存，请检查表单后重试。')
      }
      return
    }
  }

  if (saveOnly || isPublished.value) {
    ElMessage.success('修改已保存')
    goBack()
    return
  }

  try {
    const response = await api.publishNotice(noticeID.value, localErrors)
    if (!isSuccessCode(response?.code)) throw new Error('无法确认发布结果')
  } catch (error) {
    const detail = await api.getNoticeDetail(noticeID.value, localErrors).catch(() => null)
    const status = getNotice(detail)?.status
    if (status == null || Number(status) !== 1) {
      if (status == null && saveNeedsVerification(error?.response)) {
        submissionError.value = '草稿已保存，暂未确认发布结果。请先到通知列表核对发布状态。'
      } else {
        const message = submissionMessage(error?.response, '请点击「重新发布」重试。')
        submissionError.value = `草稿已保存，发布未完成。${message}`
      }
      return
    }
  }

  isPublished.value = true
  ElMessage.success('通知发布成功')
  goBack()
}

onMounted(() => {
  if (isEditMode.value) loadNoticeDetail()
})

const loadNoticeDetail = async () => {
  loadingNotice.value = true
  submissionError.value = ''
  try {
    const response = await api.getNoticeDetail(noticeID.value, localErrors)
    const notice = getNotice(response)
    if (!isSuccessCode(response?.code) || notice?.status == null) throw new Error('无法读取通知状态')

    form.title = notice.title || ''
    form.content = notice.content || ''
    form.compID = notice.compID || notice.competition_detail_id || ''
    form.fileList = normalizeFileAttachments(notice.attachment)
    isPublished.value = Number(notice.status) === 1
    noticeLoaded.value = true
  } catch (error) {
    submissionError.value = submissionMessage(error?.response, '暂时无法加载该通知，请重试。')
  } finally {
    loadingNotice.value = false
  }
}
</script>

<template>
  <div class="paper-container">
    <div class="paper-sheet">
      <div class="paper-header">
        <div class="header-content">
          <div class="back-area" @click="goBack">
            <el-icon><ArrowLeft /></el-icon>
            <span>返回</span>
          </div>
          <div class="header-divider"></div>
          <div class="header-text">
            <h1 class="main-title">{{ isEditMode ? '通知公告编辑' : '发布赛事通知' }}</h1>
          </div>
        </div>

        <div class="header-decoration"></div>
      </div>

      <div class="paper-body">
        <el-form ref="formRef" :model="form" :rules="rules" :disabled="isSubmitting || loadingNotice" class="paper-form">
          <div class="section-block">
            <div class="section-label">
              <span class="text">通知标题</span>
            </div>
            <el-form-item prop="title" class="input-item-underline">
              <el-input v-model="form.title" placeholder="在此输入通知标题" class="input-title" />
            </el-form-item>
          </div>

          <div class="section-block">
            <div class="section-label">
              <span class="text">正文内容</span>
            </div>
            <el-form-item prop="content">
              <el-input
                v-model="form.content"
                type="textarea"
                :autosize="{ minRows: 12 }"
                placeholder="在此撰写通知正文..."
                resize="none"
                class="input-content"
              />
            </el-form-item>
          </div>

          <div class="section-block">
            <div class="section-label">
              <span class="text">附件材料</span>
            </div>
            <FileUploadField
              ref="uploadRef"
              v-model="form.fileList"
              business-type="notice"
              :disabled="isSubmitting || loadingNotice"
            />
          </div>

          <el-alert v-if="submissionError" type="warning" :closable="false" show-icon>
            {{ submissionError }}
            <el-button v-if="!noticeLoaded" link type="primary" @click="loadNoticeDetail">重试加载</el-button>
            <el-button v-if="creationNeedsVerification" link type="primary" @click="goBack">返回通知列表</el-button>
          </el-alert>

          <div class="form-footer">
            <el-button @click="goBack" class="cancel-btn">取消</el-button>
            <el-button
              type="primary"
              :loading="isSubmitting"
              :disabled="!noticeLoaded || creationNeedsVerification"
              @click="handleSubmit"
              class="submit-btn"
            >
              <el-icon class="mr-1"><Promotion /></el-icon> {{ submitLabel }}
            </el-button>
          </div>
        </el-form>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
/* ================= 布局容器 ================= */
.paper-container {
  background-color: #f2f4f7; /* 浅灰背景，突出白纸 */
  /* 页面在顶栏+面包屑(约110px)之下，100vh 会固定多出滚动量 */
  min-height: calc(100vh - 110px);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 30px 20px;
  box-sizing: border-box;
}

.action-bar {
  width: 100%;
  max-width: 800px;
  margin-bottom: 16px;
  .back-btn {
    font-size: 14px;
    color: #606266;
    &:hover {
      color: var(--el-color-primary);
    }
  }
}

/* ================= 纸张样式 ================= */
/* 例外：本页为仿真纸张/打印风格，圆角与阴影刻意区别于后台卡片令牌体系 */
.paper-sheet {
  width: 100%;
  max-width: 800px; /* A4 比例限制 */
  background: #ffffff;
  border-radius: 4px; /* 纸张圆角很小 */
  overflow: hidden;
  /* 悬浮投影 */
  box-shadow:
    0 8px 24px rgba(0, 0, 0, 0.08),
    0 2px 6px rgba(0, 0, 0, 0.04);
  display: flex;
  flex-direction: column;
}

/* 页眉 (深蓝风格) */
.paper-header {
  background-color: #2b4c7e; /* 深蓝 */
  color: #ffffff;
  padding: 40px 50px;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;

  .header-content {
    display: flex;
    align-items: center;
    gap: 16px;
    z-index: 2;
    .back-area {
      display: flex;
      align-items: center;
      gap: 4px;
      cursor: pointer;
      font-size: 14px;
      opacity: 0.8;
      transition: opacity 0.2s;
      user-select: none;

      &:hover {
        opacity: 1;
      }

      .el-icon {
        font-size: 16px;
      }
    }
  }

  .icon-box {
    border: 1px solid rgba(255, 255, 255, 0.3);
    border-radius: 8px;
    padding: 8px;
    display: flex;
    font-size: 24px;
  }

  .main-title {
    margin: 0;
    font-size: 22px;
    font-weight: 600;
    letter-spacing: 1px;
  }
  .sub-title {
    margin: 4px 0 0 0;
    font-size: 12px;
    opacity: 0.6;
    font-family: Arial, sans-serif;
    letter-spacing: 2px;
  }

  .header-decoration {
    position: absolute;
    right: -20px;
    top: -20px;
    width: 100px;
    height: 100px;
    border: 10px solid rgba(255, 255, 255, 0.03);
    border-radius: 50%;
  }
}

/* 正文区域 */
.paper-body {
  padding: 50px 60px;
}

/* 章节样式 */
.section-block {
  margin-bottom: 40px;

  .section-label {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin-bottom: 16px;

    .num {
      font-size: 24px;
      font-weight: 900;
      color: #e4e7ed; /* 浅灰数字 */
      font-family: Georgia, serif;
    }
    .text {
      font-size: 14px;
      font-weight: bold;
      color: #606266;
      text-transform: uppercase;
    }
  }
}

/* 1. 标题输入框 (下划线风格) */
:deep(.input-item-underline) {
  .el-input__wrapper {
    box-shadow: none !important;
    background: transparent;
    padding: 0;
    border-bottom: 2px solid #e4e7ed; /* 只有底边框 */
    border-radius: 0;
    transition: border-color 0.3s;

    &.is-focus {
      border-color: #2b4c7e; /* 聚焦变蓝 */
    }
  }

  .el-input__inner {
    font-size: 20px;
    font-weight: bold;
    color: #303133;
    height: 40px;
    padding: 0 10px;
  }
}

/* 2. 正文输入框 (像信纸) */
:deep(.input-content .el-textarea__inner) {
  box-shadow: none !important;
  background: #fafafa; /* 极淡的灰底，区分区域 */
  border: 1px dashed #dcdfe6; /* 虚线框 */
  border-radius: 4px;
  padding: 15px;
  font-size: 15px;
  line-height: 1.8;
  color: #303133;

  &:focus {
    background: #fff;
    border-color: #2b4c7e;
  }
}

/* 底部按钮 */
.form-footer {
  margin-top: 50px;
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 20px;
  border-top: 1px solid #f2f2f2;
}

.paper-footer-text {
  background: #fcfcfc;
  color: #c0c4cc;
  text-align: center;
  font-size: 12px;
  padding: 12px;
  border-top: 1px solid #f2f2f2;
  font-family: monospace;
}

.mr-1 {
  margin-right: 4px;
}

/* 垂直分割线 */
.header-divider {
  width: 1px;
  height: 18px;
  background-color: rgba(255, 255, 255, 0.2);
  margin: 0 20px; /* 控制分割线左右间距 */
}
</style>
