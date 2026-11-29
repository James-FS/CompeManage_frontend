<script setup>
import { ref, watch } from 'vue'

const props = defineProps({
  issue: { type: Object, default: null },
  retry: Boolean,
  statusTo: { type: [Object, String], default: null },
  statusLabel: { type: String, default: '查看最新状态' },
})
defineEmits(['retry'])

const copyResult = ref('')
watch(() => props.issue, () => { copyResult.value = '' })

async function copyRequestID() {
  const issue = props.issue
  try {
    await navigator.clipboard.writeText(issue.requestID)
    if (props.issue === issue) copyResult.value = '已复制'
  } catch {
    if (props.issue === issue) copyResult.value = '请手动复制编号'
  }
}
</script>

<template>
  <el-alert v-if="issue" type="warning" :closable="false" show-icon class="request-issue">
    <p>{{ issue.text }}</p>
    <div v-if="issue.login || issue.checkStatus || retry || issue.requestID" class="request-issue__actions">
      <router-link v-if="issue.login" :to="{ name: 'Login' }" target="_blank" rel="noopener">在新标签页重新登录</router-link>
      <router-link v-if="issue.checkStatus && statusTo" :to="statusTo" target="_blank" rel="noopener">{{ statusLabel }}</router-link>
      <el-button v-if="retry" type="primary" link native-type="button" @click="$emit('retry')">重新加载</el-button>
      <template v-if="issue.requestID">
        <span>问题编号 <code>{{ issue.requestID }}</code></span>
        <el-button link type="primary" native-type="button" @click="copyRequestID">复制问题编号</el-button>
        <span v-if="copyResult" role="status">{{ copyResult }}</span>
      </template>
    </div>
  </el-alert>
</template>

<style scoped>
.request-issue { margin: 12px 0; }
.request-issue p { margin: 0; color: var(--el-text-color-primary); }
.request-issue__actions { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; margin-top: 4px; }
.request-issue__actions a { color: var(--el-color-primary-dark-2); text-decoration: underline; }
.request-issue__actions code { overflow-wrap: anywhere; user-select: all; }
</style>
