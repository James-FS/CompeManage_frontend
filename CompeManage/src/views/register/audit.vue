<script setup>
import { computed, ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Search, Refresh, CircleCheck, CircleClose, Message, Iphone } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox, ElPagination } from 'element-plus'
import api from '@/api/index.js'
import ListTableCard from '@/components/ListTableCard.vue'
import { getRegistrationAuditStatus } from '@/utils/registrationAuditStatus'

const total = ref(0)
const router = useRouter()
const regList = ref([])

// ---  筛选与重置 ---
const queryForm = reactive({
  page: 1,
  pageSize: 10,
  keyword: '',
  status: '',
  comp_name: '',
  email: '',
  phone: '',
  participate_type: '', // 参赛类型
})
const loading = ref(false)
const listError = ref('')
let listRequest = 0
const tableRef = ref(null)
const selectedRows = ref([])
const batchRejectDialogVisible = ref(false)
const batchRejectReason = ref('')
const batchRunning = ref(false)
const batchResultVisible = ref(false)
const batchResults = ref([])
const pendingRows = computed(() => selectedRows.value.filter((item) => item.status === 0))
const resultCounts = computed(() => {
  const counts = { success: 0, failed: 0, unknown: 0 }
  for (const row of batchResults.value) counts[row.outcome]++
  return counts
})
const auditResultLabels = {
  success: { label: '成功', type: 'success' },
  failed: { label: '失败', type: 'danger' },
  unknown: { label: '待确认', type: 'warning' },
}
const localErrors = { handleErrorLocally: true }

function handleReset() {
  queryForm.keyword = ''
  queryForm.status = ''
  queryForm.comp_name = ''
  queryForm.email = ''
  queryForm.phone = ''
  queryForm.participate_type = ''
  ElMessage.info('筛选条件已重置')
  fetchRegList()
}

const handleSelectionChange = (val) => {
  selectedRows.value = val
}

async function auditRegistration(item, status, reason) {
  try {
    const response = await api.auditReg({ id: item.id, status, ...(reason ? { reason } : {}) }, localErrors)
    if (response?.code === 200 || response?.code === 0) {
      return { outcome: 'success', message: status === 1 ? '已通过' : '已驳回' }
    }
  } catch (error) {
    const response = error?.response
    const data = response?.data
    const statusCode = response?.status === 200 ? data?.code : response?.status
    if (statusCode >= 400 && statusCode < 500 && statusCode !== 408) {
      const detail = data?.message || data?.msg
      const fallback = statusCode === 403 ? '服务器拒绝了本次审核' : '审核请求未成功'
      return { outcome: 'failed', message: typeof detail === 'string' && detail.trim() ? detail.trim() : fallback }
    }
  }
  return { outcome: 'unknown', message: '未确认审核结果，请先查看这条报名的最新状态。' }
}

async function handleQuickPass(row) {
  const confirmed = await ElMessageBox.confirm('确认通过「' + row.leader_name + '」的报名申请吗？', '快捷审核', {
    confirmButtonText: '确定通过',
    cancelButtonText: '取消',
    type: 'success',
  }).catch(() => false)
  if (!confirmed || batchRunning.value || row.status !== 0) return

  const result = await auditRegistration(row, 1)
  if (result.outcome === 'success') {
    row.status = 1
    ElMessage.success('审核已通过')
  } else {
    ElMessage.warning(result.message)
    await fetchRegList()
  }
}

async function handleBatchPass() {
  if (batchRunning.value) return
  if (!selectedRows.value.length) return ElMessage.info('请先勾选记录')
  const items = pendingRows.value
  if (!items.length) return ElMessage.warning('选中的记录中没有待审核项')

  const confirmed = await ElMessageBox.confirm('确定通过选中的 ' + items.length + ' 条待审核记录吗？', '批量通过', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'success',
  }).catch(() => false)
  if (confirmed) await runBatchAudit(items, 1)
}

function openBatchRejectDialog() {
  if (batchRunning.value) return
  if (!selectedRows.value.length) return ElMessage.warning('请先勾选记录')
  if (!pendingRows.value.length) return ElMessage.warning('选中的记录中没有待审核项')

  batchRejectReason.value = ''
  batchRejectDialogVisible.value = true
}

async function handleBatchReject() {
  const reason = batchRejectReason.value.trim()
  if (!reason) return ElMessage.warning('请输入驳回原因')
  if (!pendingRows.value.length) return ElMessage.warning('当前没有待审核记录')
  await runBatchAudit(pendingRows.value, 2, reason)
}

async function runBatchAudit(items, status, reason) {
  if (batchRunning.value) return
  batchRunning.value = true
  try {
    // 每个请求都有独立结果，等待全部完成后再刷新报名列表。
    batchResults.value = await Promise.all(items.map(async (item) => {
      const result = await auditRegistration(item, status, reason)
      if (result.outcome === 'success') item.status = status
      return { id: item.id, comp_name: item.comp_name, leader_name: item.leader_name, ...result }
    }))
    batchRejectDialogVisible.value = false
    tableRef.value?.clearSelection()
    selectedRows.value = []
    batchResultVisible.value = true
    await fetchRegList()
  } finally {
    batchRunning.value = false
  }
}

// --- 跳转详情页 ---
function NavigateToDetail(row) {
  router.push(`/register/audit/detail/${row.id}`)
}

function getAdvisorName(row) {
  if (!row?.advisor_info) return '-'

  try {
    const parsed = typeof row.advisor_info === 'string' ? JSON.parse(row.advisor_info) : row.advisor_info
    const advisors = Array.isArray(parsed) ? parsed : parsed ? [parsed] : []
    return advisors.map(advisor => advisor?.name?.trim()).filter(Boolean).join('、') || '-'
  } catch (e) {
    return '-'
  }
}

async function fetchRegList() {
  const request = ++listRequest
  loading.value = true
  listError.value = ''
  try {
    const response = await api.getRegList(queryForm, localErrors)
    if (request !== listRequest) return
    if (response?.code !== 200) throw new Error('无法确认报名列表')
    regList.value = response.data.list || []
    total.value = response.data.total || 0
  } catch {
    if (request === listRequest) listError.value = '暂时无法获取最新报名列表，请重新加载。'
  } finally {
    if (request === listRequest) loading.value = false
  }
}

onMounted(() => {
  fetchRegList()
})
</script>

<template>
  <div class="table-list-page">
    <div class="filter-card">
      <el-form :inline="true" :model="queryForm" class="table-list-filters">
        <el-form-item label="赛事名称">
          <el-input
            v-model="queryForm.comp_name"
            placeholder="请输入赛事名称"
            style="width: 220px"
            clearable
            @keyup.enter="fetchRegList"
            @clear="fetchRegList"
          />
        </el-form-item>

        <el-form-item label="审核状态">
          <el-select v-model="queryForm.status" placeholder="全部状态" style="width: 180px" clearable @change="fetchRegList">
            <el-option label="待审核" :value="0" />
            <el-option label="已通过" :value="1" />
            <el-option label="已驳回" :value="2" />
          </el-select>
        </el-form-item>

        <el-form-item label="赛事负责人">
          <el-input
            v-model="queryForm.keyword"
            placeholder="请输入赛事负责人"
            style="width: 200px"
            clearable
            @keyup.enter="fetchRegList"
            @clear="fetchRegList"
          />
        </el-form-item>

        <el-form-item label="联系电话">
          <el-input
            v-model="queryForm.phone"
            placeholder="请输入联系电话"
            style="width: 200px"
            clearable
            @keyup.enter="fetchRegList"
            @clear="fetchRegList"
          />
        </el-form-item>

        <!-- <el-form-item label="联系邮箱">
          <el-input
            v-model="queryForm.email"
            placeholder="搜邮箱"
            style="width: 160px"
            :prefix-icon="Message"
            @keyup.enter="fetchRegList"
          />
        </el-form-item> -->

        <el-form-item>
          <el-button type="primary" :icon="Search" @click="fetchRegList">
            搜索
          </el-button>
          <el-button :icon="Refresh" @click="handleReset"> 重置 </el-button>
        </el-form-item>
      </el-form>
    </div>

    <ListTableCard>
      <template #toolbar>
        <div class="action-bar">
          <div class="left-actions">
            <el-button type="success" plain :icon="CircleCheck" :disabled="loading || batchRunning" @click="handleBatchPass">
              批量通过
            </el-button>

            <el-button type="danger" plain :icon="CircleClose" :disabled="loading || batchRunning" @click="openBatchRejectDialog">
              批量驳回
            </el-button>
          </div>
          <div class="right-info">
            已选 <span class="num">{{ selectedRows.length }}</span> 项
          </div>
          <span v-if="batchRunning" role="status">正在等待各条报名的审核结果…</span>
        </div>
        <el-alert v-if="listError" class="audit-list-error" type="warning" :closable="false" show-icon>
          {{ listError }}
          <el-button link type="primary" :disabled="loading || batchRunning" @click="fetchRegList">重新加载</el-button>
        </el-alert>
      </template>
      <el-table
        ref="tableRef"
        :data="regList"
        v-loading="loading || batchRunning"
        stripe
        height="100%"
        @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="50" align="center" />
        <!-- <el-table-column prop="id" label="ID" width="60" align="center" /> -->

        <el-table-column label="赛事名称" min-width="170" show-overflow-tooltip align="center">
          <template #default="{ row }">
            <span class="comp-text">{{ row.comp_name }}</span>
          </template>
        </el-table-column>

        <el-table-column label="负责人" width="130" align="center">
          <template #default="{ row }">
            <div class="leader-cell">
              <span class="name">{{ row.leader_name }}</span>
              <span class="stu-id">{{ row.stu_id }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column prop="phone" label="电话" width="120" show-overflow-tooltip align="center" />

        <el-table-column prop="email" label="邮箱" width="150" show-overflow-tooltip align="center" />

        <el-table-column label="指导老师" width="120" show-overflow-tooltip align="center">
          <template #default="{ row }">
            <span>{{ getAdvisorName(row) }}</span>
          </template>
        </el-table-column>

        <el-table-column prop="create_time" label="报名时间" width="150" sortable align="center" />

        <el-table-column label="状态" width="116" align="center">
          <template #default="{ row }">
            <div class="status-dot-wrapper">
              <span class="status-dot" :class="getRegistrationAuditStatus(row.status).type"></span>
              <span>{{ getRegistrationAuditStatus(row.status).label }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="130" align="center" fixed="right">
          <template #default="{ row }">
            <el-button link class="btn-detail" @click="NavigateToDetail(row)">详情</el-button>
            <el-button v-if="row.status === 0" link class="btn-pass" :disabled="batchRunning" @click="handleQuickPass(row)">
              通过
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty v-if="!listError && !loading" description="暂无报名记录" />
        </template>
      </el-table>

      <template #pagination>
        <el-pagination
          background
          layout="total, sizes, prev, pager, next, jumper"
          :total="total"
          v-model:current-page="queryForm.page"
          v-model:page-size="queryForm.pageSize"
          @current-change="fetchRegList"
          @size-change="fetchRegList"
        />
      </template>
    </ListTableCard>

    <el-dialog v-model="batchRejectDialogVisible" title="批量驳回" width="min(400px, 94vw)" align-center
      :close-on-click-modal="!batchRunning" :close-on-press-escape="!batchRunning" :show-close="!batchRunning">
      <div style="margin-bottom: 12px; color: #606266; font-size: 14px">
        即将驳回
        <span style="color: #f56c6c; font-weight: bold">{{
          pendingRows.length
        }}</span>
        条待审核记录
      </div>

      <el-input
        v-model="batchRejectReason"
        type="textarea"
        :rows="4"
        :disabled="batchRunning"
        placeholder="请输入驳回原因（必填）"
      />

      <template #footer>
        <el-button :disabled="batchRunning" @click="batchRejectDialogVisible = false">取消</el-button>
        <el-button type="danger" @click="handleBatchReject" :loading="batchRunning">
          确认驳回
        </el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="batchResultVisible" title="批量审核结果" width="min(760px, 94vw)" align-center>
      <p class="audit-result-counts" role="status">
        成功 {{ resultCounts.success }} 条 · 失败 {{ resultCounts.failed }} 条 · 待确认 {{ resultCounts.unknown }} 条
      </p>
      <p v-if="resultCounts.unknown">请先查看待确认记录的最新状态，再决定是否重新审核。</p>
      <el-table :data="batchResults" row-key="id" max-height="360">
        <el-table-column prop="id" label="报名编号" width="92" />
        <el-table-column prop="leader_name" label="负责人" width="100" />
        <el-table-column prop="comp_name" label="赛事" min-width="110" show-overflow-tooltip />
        <el-table-column label="结果" width="84">
          <template #default="{ row }">
            <el-tag :type="auditResultLabels[row.outcome].type">{{ auditResultLabels[row.outcome].label }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="message" label="说明" min-width="170" />
      </el-table>
      <template #footer>
        <el-button type="primary" @click="batchResultVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.audit-list-error {
  margin-top: 12px;
}

.audit-result-counts {
  margin-top: 0;
  font-weight: 600;
}

.action-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;

  .right-info {
    color: #909399;
    font-size: 13px;
    .num {
      color: var(--primary-color);
      font-weight: bold;
      margin: 0 2px;
    }
  }
}

.comp-text {
  font-weight: 500;
  color: var(--text-primary);
}

.leader-cell {
  display: flex;
  flex-direction: column;
  line-height: 1.4;
  .name {
    font-weight: 500;
    color: var(--text-primary);
  }
  .stu-id {
    font-size: 12px;
    color: #909399;
  }
}

.status-dot-wrapper {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 13px;
}
.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: var(--el-color-info);
  &.warning {
    background-color: #faad14;
  }
  &.success {
    background-color: #52c41a;
  }
  &.danger {
    background-color: #ff4d4f;
  }
}

.btn-detail {
  color: #606266;
  &:hover {
    color: var(--primary-color);
  }
}
.btn-pass {
  color: var(--primary-color);
  font-weight: 500;
  &:hover {
    color: #08979c;
  }
}
</style>
