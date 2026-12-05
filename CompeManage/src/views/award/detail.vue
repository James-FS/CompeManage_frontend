<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Download, Upload, Edit, Delete } from '@element-plus/icons-vue'
import { saveAs } from 'file-saver'
import api from '@/api'
import { put } from '@/utils/request'
import { normalizeAwardProofAttachments } from '@/utils/fileAttachments'
import { downloadFile } from '@/utils/fileDownload'
import { useUserStore } from '@/stores/user'
const advisorNames = value => {
  try { const data = typeof value === 'string' ? JSON.parse(value || '[]') : value; return Array.isArray(data) ? data.map(a => a.name).join('、') : '' }
  catch { return '' }
}
const route = useRoute()
const compID = computed(() => String(route.params.id || ''))
const defaultAwardYear = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Hong_Kong', year: 'numeric' }).format(new Date())
const selectedYear = computed(() => {
  if (route.query.year === undefined) return defaultAwardYear
  const year = typeof route.query.year === 'string' ? route.query.year.trim() : ''
  return /^\d{4}$/.test(year) ? year : ''
})
const router = useRouter()
const userStore = useUserStore()
const dataLoaded = ref(false)
const competitionName = ref('')
const teams = ref([])
const teamCount = ref(0)
const studentCount = ref(0)
const keyword = ref('')
const searchKeyword = ref('')
const categoryFilter = ref('')
const levelFilter = ref('')
const page = ref(1)
const pageSize = ref(10)
const awardTable = ref(null)
const selectedAwards = ref([])
const memberTeam = ref(null)
const teamEdit = ref(null)
const teamAdvisorsChanged = ref(false)
const memberEdit = ref(null)
const saving = ref(false)
const exporting = ref(false)
const downloadingAwardID = ref('')
const downloadingAllAttachments = ref(false)
const deletingAwardID = ref('')
const colleges = ref([])
const competitionOptions = ref([])
let competitionSearchTimer = null
let competitionSearchRequest = 0
let awardDataRequest = 0
const awardFilters = () => ({
  keyword: searchKeyword.value,
  category: categoryFilter.value,
  level: levelFilter.value,
})
const handleAwardSelectionChange = selection => { selectedAwards.value = selection }
const isAwardSelectable = row => !!row.can_delete && !deletingAwardID.value
const clearAwardSelection = () => {
  awardTable.value?.clearSelection()
  selectedAwards.value = []
}
watch(keyword, (value, _, onCleanup) => {
  const timer = setTimeout(() => { searchKeyword.value = value.trim() }, 250)
  onCleanup(() => clearTimeout(timer))
})
watch([searchKeyword, categoryFilter, levelFilter, pageSize], () => {
  page.value = 1
  clearAwardSelection()
}, { flush: 'sync' })
const errorMessage = e => e.response?.data?.message || e.message || '操作失败'
const awardProofAttachments = row => normalizeAwardProofAttachments(row?.proof_urls, row?.proof_url)
const downloadAttachmentArchive = async params => {
  const result = await downloadFile(api.awardAttachmentsDownloadUrl(params), false)
  if (result?.skipped > 0) {
    ElMessage.warning(`已下载 ${result.included} 份附件，${result.skipped} 份未能读取，详情见 ZIP 内的失败清单`)
  } else if (result?.included !== null && result?.included !== undefined) {
    ElMessage.success(`附件下载完成，共 ${result.included} 份`)
  }
}
const downloadRowAttachments = async row => {
  if (!awardProofAttachments(row).length || downloadingAllAttachments.value || downloadingAwardID.value) return
  downloadingAwardID.value = String(row.id)
  try {
    await downloadAttachmentArchive({ awardId: row.id })
  } catch (e) {
    ElMessage.error(errorMessage(e))
  } finally {
    downloadingAwardID.value = ''
  }
}
const downloadAllAwardAttachments = async () => {
  if (!compID.value || downloadingAllAttachments.value || downloadingAwardID.value) return
  downloadingAllAttachments.value = true
  try {
    await downloadAttachmentArchive({ compId: compID.value })
  } catch (e) {
    ElMessage.error(errorMessage(e))
  } finally {
    downloadingAllAttachments.value = false
  }
}
const upsertCompetitionOption = competition => {
  if (!competition?.id) return
  const id = String(competition.id)
  const normalized = { ...competition, id }
  const existingIndex = competitionOptions.value.findIndex(item => String(item.id) === id)
  if (existingIndex === -1) competitionOptions.value.unshift(normalized)
  else competitionOptions.value.splice(existingIndex, 1, { ...competitionOptions.value[existingIndex], ...normalized })
}
const loadCompetitionOptions = async keyword => {
  const requestID = ++competitionSearchRequest
  try {
    const params = { page: 1, size: 20, keyword: String(keyword || '').trim() }
    if (selectedYear.value) params.year = selectedYear.value
    const res = await api.getAwardCompList(params)
    if (requestID !== competitionSearchRequest) return
    const list = (res.data?.list || []).map(item => ({ ...item, id: String(item.id) }))
    const current = competitionOptions.value.find(item => String(item.id) === compID.value)
    if (current && !list.some(item => item.id === compID.value)) list.unshift(current)
    competitionOptions.value = list
  } catch (e) {
    if (requestID === competitionSearchRequest) ElMessage.error(`赛事列表加载失败：${errorMessage(e)}`)
  }
}
const searchCompetitionOptions = keyword => {
  clearTimeout(competitionSearchTimer)
  competitionSearchTimer = setTimeout(() => loadCompetitionOptions(keyword), 250)
}
const competitionOptionLabel = item => {
  const year = item.year ? `${item.year}年 · ` : ''
  const level = item.comp_level ? ` · ${item.comp_level}` : ''
  return `${year}${item.comp_name}${level}`
}
const switchCompetition = async id => {
  const nextID = String(id || '')
  if (!nextID || nextID === compID.value) return
  if (teamEdit.value || memberEdit.value) {
    try {
      await ElMessageBox.confirm('切换赛事会丢弃当前未保存的修改，是否继续？', '切换赛事', { type: 'warning' })
    } catch {
      return
    }
  }
  router.push({ name: 'AwardDetail', params: { id: nextID }, query: { ...route.query, year: selectedYear.value } })
}
const fetchCompetitionName = async id => {
  try {
    const res = await api.getCompetitionDetail(id)
    if (id !== compID.value) return
    const competition = res.data || {}
    competitionName.value = competition.comp_name || ''
    upsertCompetitionOption({ ...competition, id, comp_name: competitionName.value || `赛事 ${id}` })
  } catch (e) {
    if (id === compID.value) {
      // 2026-11-27 修复：详情接口失败时，从赛事列表（competitionOptions）回退取名称，
      // 避免显示"赛事 123"占位符。找不到才用占位。
      const existing = competitionOptions.value.find(item => String(item.id) === String(id))
      const fallbackName = existing?.comp_name || `赛事 ${id}`
      competitionName.value = existing?.comp_name || ''
      upsertCompetitionOption({ id, comp_name: fallbackName, ...(existing || {}) })
      ElMessage.error(errorMessage(e))
    }
  }
}
const fetchData = async (id = compID.value) => {
  if (!id) return
  const requestID = ++awardDataRequest
  dataLoaded.value = false
  try {
    const res = await api.getCompAwards(id, { ...awardFilters(), page: page.value, page_size: pageSize.value })
    if (id !== compID.value || requestID !== awardDataRequest) return
    teams.value = res.data.list || []
    teamCount.value = Number(res.data.team_count ?? teams.value.length)
    studentCount.value = Number(res.data.student_count ?? 0)
    const lastPage = Math.max(1, Math.ceil(teamCount.value / pageSize.value))
    if (!teams.value.length && page.value > lastPage) {
      page.value = lastPage
      return
    }
    if (memberTeam.value) memberTeam.value = teams.value.find(team => team.id === memberTeam.value.id) || null
  } catch (e) {
    if (id === compID.value && requestID === awardDataRequest) ElMessage.error(errorMessage(e))
  } finally {
    if (id === compID.value && requestID === awardDataRequest) dataLoaded.value = true
  }
}
const openTeam = t => {
  teamAdvisorsChanged.value = false
  teamEdit.value = { ...t, advisors: (t.advisors || []).map(a => ({ username: a.username, name: a.name, college: a.college })) }
  if (teamEdit.value.award_category === '校级') teamEdit.value.award_category = '校赛'
}
// —— 指导教师选择弹窗（任务7：仅可从教师列表选择，不支持手填工号）——
const teacherDialog = ref(false)
const teacherSearch = ref('')
const teacherList = ref([])
const teacherLoading = ref(false)
let teacherTimer = null
const searchTeachers = async () => {
  teacherLoading.value = true
  try {
    const res = await api.getTeacherList({ page: 1, page_size: 20, search: teacherSearch.value.trim() })
    teacherList.value = res.data?.list || []
  } catch (e) {
    teacherList.value = []
  } finally {
    teacherLoading.value = false
  }
}
const openTeacherPicker = () => {
  teacherDialog.value = true
  teacherSearch.value = ''
  searchTeachers()
}
const onTeacherSearch = () => {
  clearTimeout(teacherTimer)
  teacherTimer = setTimeout(searchTeachers, 300)
}
const addAdvisor = u => {
  const list = teamEdit.value.advisors || (teamEdit.value.advisors = [])
  if (list.some(a => a.username === u.username)) {
    ElMessage.info('该教师已在列表中')
    return
  }
  list.push({ username: u.username, name: u.name, college: u.college })
  teamAdvisorsChanged.value = true
}
const removeAdvisor = u => {
  teamEdit.value.advisors = (teamEdit.value.advisors || []).filter(a => a.username !== u.username)
  teamAdvisorsChanged.value = true
}
const saveTeam = async () => {
  saving.value = true
  try {
    const { advisors, ...team } = teamEdit.value
    if (teamAdvisorsChanged.value) team.advisors = advisors
    await put(`/api/award/teams/${team.id}`, team)
    teamEdit.value = null
    await fetchData()
    ElMessage.success('获奖信息已更新')
  } catch (e) { ElMessage.error(errorMessage(e)) }
  finally { saving.value = false }
}
const saveMember = async () => {
  if (!memberEdit.value.student_id?.trim()) { ElMessage.warning('学号不能为空'); return }
  saving.value = true
  try {
    const body = { student_id: memberEdit.value.student_id, remark: memberEdit.value.remark }
    if (userStore.role === 'school_admin' && memberEdit.value.assign_college) body.submitted_college_id = memberEdit.value.assign_college
    await put(`/api/award/members/${memberEdit.value.id}`, body)
    memberEdit.value = null
    await fetchData()
    ElMessage.success('成员信息已更新')
  } catch (e) { ElMessage.error(errorMessage(e)) }
  finally { saving.value = false }
}
const deleteAward = async row => {
  try {
    await ElMessageBox.confirm(
      `删除“${row.project_name || '该项目'}”后，此获奖项目及其全部成员、指导老师将从名单中移除。确定继续吗？`,
      '删除获奖信息',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }

  deletingAwardID.value = String(row.id)
  try {
    await api.deleteAward(row.id)
    if (memberTeam.value?.id === row.id) memberTeam.value = null
    if (teamEdit.value?.id === row.id) teamEdit.value = null
    clearAwardSelection()
    await fetchData()
    ElMessage.success('获奖信息已删除')
  } catch (e) {
    if (!e.messageShown) ElMessage.error(errorMessage(e))
  } finally {
    deletingAwardID.value = ''
  }
}
const deleteSelectedAwards = async () => {
  const rows = selectedAwards.value.filter(row => row.can_delete)
  if (!rows.length) {
    ElMessage.warning('请先勾选要删除的导入获奖项目')
    return
  }
  if (rows.length > 100) {
    ElMessage.warning('每次最多删除100个获奖项目，请减少勾选数量')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确定删除选中的 ${rows.length} 个获奖项目吗？每个项目的全部成员和指导老师也会从名单中移除。`,
      '批量删除获奖信息',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }

  deletingAwardID.value = 'batch'
  try {
    await api.batchDeleteAwards(compID.value, rows.map(row => row.id))
    clearAwardSelection()
    await fetchData()
    ElMessage.success(`已删除 ${rows.length} 个获奖项目`)
  } catch (e) {
    if (!e.messageShown) ElMessage.error(errorMessage(e))
  } finally {
    deletingAwardID.value = ''
  }
}
const handleExport = async () => {
  if (exporting.value) return
  const id = compID.value
  // 2026-11-27 修复：导出文件名也回退到列表数据，避免"赛事123"
  const fallbackExportName = competitionOptions.value.find(item => String(item.id) === String(compID.value))?.comp_name || `赛事${compID.value}`
  const safeCompetitionName = (competitionName.value || fallbackExportName).replace(/[\\/:*?"<>|]/g, '_').trim()
  exporting.value = true
  try {
    const res = await api.getCompAwards(id, { ...awardFilters(), keyword: keyword.value.trim() })
    const exportTeams = res.data.list || []
    if (!exportTeams.some(team => team.members.length)) {
      ElMessage.warning('暂无可导出的成员数据')
      return
    }
    await exportAwardWorkbook(exportTeams, safeCompetitionName)
  } catch (e) { ElMessage.error(errorMessage(e)) }
  finally { exporting.value = false }
}
const exportAwardWorkbook = async (exportTeams, safeCompetitionName) => {
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('获奖名单')
  const headers = ['序号', '学号', '学生姓名', '所属单位', '所在专业', '参赛项目名称', '获奖时间（年/月）', '获奖类别', '获奖等级', '指导老师', '备注']
  const widths = [7, 15, 12, 23, 21, 38, 15, 13, 13, 24, 14]
  sheet.columns = headers.map((header, i) => ({ header, width: widths[i] }))
  sheet.getColumn(2).numFmt = '@'
  sheet.getColumn(7).numFmt = '@'
  let index = 0
  exportTeams.forEach(t => {
    const advisorNameList = (t.advisors || []).map(a => a.name).filter(Boolean)
    const teacherNames = advisorNameList.length ? advisorNameList.join(' ') : advisorNames(t.advisor_info).replace(/、/g, ' ')
    t.members.forEach(m => sheet.addRow([++index, m.student_id, m.name, m.college, m.major, t.project_name, t.award_month, t.award_category, t.award_name, teacherNames, m.remark]))
  })
  const cellBorder = {
    top: { style: 'thin', color: { argb: 'FF000000' } },
    right: { style: 'thin', color: { argb: 'FF000000' } },
    bottom: { style: 'thin', color: { argb: 'FF000000' } },
    left: { style: 'thin', color: { argb: 'FF000000' } }
  }
  sheet.eachRow(row => {
    const isHeader = row.number === 1
    row.height = isHeader ? 42 : 34
    row.eachCell({ includeEmpty: true }, cell => {
      cell.font = { name: '宋体', size: isHeader ? 12 : 11, bold: isHeader, color: { argb: 'FF000000' } }
      cell.border = cellBorder
      cell.alignment = { horizontal: cell.col === 6 && !isHeader ? 'left' : 'center', vertical: 'middle', wrapText: true }
    })
  })
  saveAs(new Blob([await workbook.xlsx.writeBuffer()]), `${safeCompetitionName}获奖名单.xlsx`)
}
watch(() => route.params.id, id => {
  const nextID = String(id || '')
  if (!nextID) return
  competitionName.value = ''
  teams.value = []
  teamCount.value = 0
  studentCount.value = 0
  keyword.value = ''
  searchKeyword.value = ''
  categoryFilter.value = ''
  levelFilter.value = ''
  page.value = 1
  pageSize.value = 10
  memberTeam.value = null
  selectedAwards.value = []
  awardTable.value?.clearSelection()
  teamEdit.value = null
  memberEdit.value = null
  // 2026-11-27 修复：占位名称优先用已有列表数据，避免显示"赛事 123"
  const existingOpt = competitionOptions.value.find(item => String(item.id) === nextID)
  upsertCompetitionOption({ id: nextID, comp_name: existingOpt?.comp_name || `赛事 ${nextID}`, ...(existingOpt || {}) })
  fetchCompetitionName(nextID)
}, { immediate: true })
watch([compID, page, pageSize, searchKeyword, categoryFilter, levelFilter], () => fetchData(), { immediate: true })
watch(() => route.query.year, () => loadCompetitionOptions(''))
onMounted(async () => {
  loadCompetitionOptions('')
  if (userStore.role === 'school_admin') {
    try { colleges.value = (await api.getCollegeList()).data || [] }
    catch (e) { ElMessage.error(errorMessage(e)) }
  }
})
onUnmounted(() => clearTimeout(competitionSearchTimer))
</script>
<template>
  <div class="award-detail">
    <el-card shadow="never">
      <template #header>
        <div class="header">
          <div class="title">
            <el-select
              :model-value="compID"
              filterable
              remote
              :remote-method="searchCompetitionOptions"
              :disabled="saving || !!deletingAwardID"
              placeholder="搜索并切换赛事"
              style="width: min(440px, 55vw)"
              @change="switchCompetition"
            >
              <el-option
                v-for="item in competitionOptions"
                :key="item.id"
                :label="competitionOptionLabel(item)"
                :value="String(item.id)"
              />
            </el-select>
            <span>获奖名单</span>
          </div>
          <span>{{ teamCount }} 个团队项目 · {{ studentCount }} 名获奖学生</span>
        </div>
      </template>
      <div class="toolbar">
        <el-input v-model="keyword" placeholder="搜索项目、姓名、学号、学院或指导老师" clearable style="width: 360px" />
        <el-select v-model="categoryFilter" placeholder="获奖类别" clearable style="width: 150px">
          <el-option label="校级" value="校级" />
          <el-option label="省部级" value="省部级" />
          <el-option label="省级" value="省级" />
          <el-option label="国家级" value="国家级" />
        </el-select>
        <el-select v-model="levelFilter" placeholder="获奖等级" clearable style="width: 150px">
          <el-option label="特等奖" value="特等奖" />
          <el-option label="一等奖" value="一等奖" />
          <el-option label="金奖" value="金奖" />
          <el-option label="冠军" value="冠军" />
          <el-option label="二等奖" value="二等奖" />
          <el-option label="银奖" value="银奖" />
          <el-option label="亚军" value="亚军" />
          <el-option label="三等奖" value="三等奖" />
          <el-option label="铜奖" value="铜奖" />
          <el-option label="季军" value="季军" />
        </el-select>
        <el-button type="primary" :icon="Upload" @click="router.push({ name: 'AwardImport', params: { id: compID } })">导入获奖名单</el-button>
        <el-button type="success" :icon="Download" :loading="exporting" @click="handleExport">导出 Excel</el-button>
        <el-button type="warning" plain :icon="Download" :loading="downloadingAllAttachments" :disabled="!!downloadingAwardID" @click="downloadAllAwardAttachments">下载所有附件</el-button>
        <el-button v-if="selectedAwards.length" type="danger" plain :icon="Delete" :loading="deletingAwardID === 'batch'" @click="deleteSelectedAwards">删除选中（{{ selectedAwards.length }}）</el-button>
      </div>
      <el-table ref="awardTable" v-loading="!dataLoaded" :data="teams" row-key="id" border :header-cell-style="{ textAlign: 'center' }" :cell-style="{ textAlign: 'center' }" style="margin-top: 18px" max-height="calc(100vh - 260px)" @selection-change="handleAwardSelectionChange">
        <el-table-column type="selection" width="46" align="center" reserve-selection :selectable="isAwardSelectable" />
        <el-table-column prop="project_name" label="参赛项目名称" min-width="200" show-overflow-tooltip align="center" />
        <el-table-column prop="award_category" label="获奖类别" width="100" align="center" />
        <el-table-column prop="award_name" label="获奖等级" width="115" align="center" />
        <el-table-column prop="award_month" label="获奖时间" width="105" align="center" />
        <el-table-column label="获奖成员（可点击查看）" min-width="230" align="center"><template #default="{ row }"><el-button link type="primary" @click="memberTeam = row">{{ row.members.map(m => m.name).join('、') || '历史成员待核对' }}</el-button></template></el-table-column>
        <el-table-column label="指导老师" min-width="140" show-overflow-tooltip><template #default="{ row }">{{ advisorNames(row.advisor_info) }}</template></el-table-column>
        <el-table-column prop="remark" label="备注" min-width="145" show-overflow-tooltip />
        <el-table-column label="操作" width="285" align="center"><template #default="{ row }"><el-button link type="primary" :icon="Download" :loading="downloadingAwardID === String(row.id)" :disabled="!awardProofAttachments(row).length || downloadingAllAttachments || (!!downloadingAwardID && downloadingAwardID !== String(row.id))" @click="downloadRowAttachments(row)">下载附件</el-button><el-button v-if="row.can_edit_team" link type="primary" :icon="Edit" @click="openTeam(row)">修改</el-button><el-button v-if="row.can_delete" link type="danger" :icon="Delete" :loading="deletingAwardID === String(row.id)" :disabled="!!deletingAwardID && deletingAwardID !== String(row.id)" @click="deleteAward(row)">删除</el-button></template></el-table-column>
        <template #empty><el-empty v-if="dataLoaded" description="暂无数据" /></template>
      </el-table>
      <el-pagination v-model:current-page="page" v-model:page-size="pageSize" :total="teamCount" :page-sizes="[10,20,50]" layout="total, sizes, prev, pager, next" style="margin-top: 18px; justify-content: flex-end" />
    </el-card>
    <el-dialog :model-value="!!memberTeam" title="获奖成员" width="1000px" @close="memberTeam = null">
      <template v-if="memberTeam">
        <p>{{ memberTeam.project_name }}</p>
        <el-table :data="memberTeam.members" border :header-cell-style="{ textAlign: 'center' }" :cell-style="{ textAlign: 'center' }">
          <el-table-column prop="student_id" label="学号" width="150" />
          <el-table-column prop="name" label="姓名" width="110" />
          <el-table-column prop="college" label="所属单位" min-width="200" />
          <el-table-column prop="major" label="专业" min-width="180" />
          <el-table-column prop="remark" label="备注" min-width="180" />
          <el-table-column label="填报归属" width="150"><template #default="{ row }">{{ row.submitted_college_name || colleges.find(c => c.id === row.submitted_college_id)?.name || (row.submitted_college_id ? '已确认' : '待校管理员确认') }}</template></el-table-column>
          <el-table-column label="操作" width="90"><template #default="{ row }"><el-button v-if="row.can_edit" link type="primary" @click="memberEdit = { ...row }">编辑</el-button></template></el-table-column>
          <template #empty><el-empty description="暂无数据" /></template>
        </el-table>
      </template>
    </el-dialog>
    <el-dialog :model-value="!!teamEdit" title="修改获奖信息" width="560px" @close="teamEdit = null">
      <template v-if="teamEdit">
        <el-alert title="修改将影响该团队所有获奖成员。不同学院提交的信息不会被删除。" type="info" :closable="false" />
        <el-form label-width="110px" style="margin-top: 18px">
          <el-form-item label="项目名称"><el-input v-model="teamEdit.project_name" maxlength="255" /></el-form-item>
          <el-form-item label="获奖类别"><el-select v-model="teamEdit.award_category"><el-option v-for="c in ['校赛', '省部级', '省级', '国家级', '国际级']" :key="c" :label="c === '校赛' ? '校级' : c" :value="c" /></el-select></el-form-item>
          <el-form-item label="获奖等级"><el-input v-model="teamEdit.award_name" maxlength="100" /></el-form-item>
          <el-form-item label="获奖时间"><el-date-picker v-model="teamEdit.award_month" type="month" format="YYYY-MM" value-format="YYYY-MM" /></el-form-item>
          <el-form-item label="指导老师">
            <div class="advisor-chips">
              <el-tag v-for="a in teamEdit.advisors || []" :key="a.username" closable size="small" @close="removeAdvisor(a)">{{ a.name }}（{{ a.username }}）· {{ a.college }}</el-tag>
              <el-button size="small" @click="openTeacherPicker">+ 选择教师</el-button>
            </div>
            <div class="hint">从教师列表选择，姓名与学院自动取系统资料；多人按顺序导出。</div>
          </el-form-item>
        </el-form>
      </template>
      <template #footer><el-button @click="teamEdit = null">取消</el-button><el-button type="primary" :loading="saving" @click="saveTeam">保存</el-button></template>
    </el-dialog>
    <el-dialog v-model="teacherDialog" title="选择指导教师" width="540px" append-to-body>
      <el-input v-model="teacherSearch" placeholder="搜索教师姓名或工号" clearable @input="onTeacherSearch" />
      <div v-loading="teacherLoading" class="teacher-list">
        <div v-for="u in teacherList" :key="u.username" class="teacher-item">
          <span class="teacher-info">{{ u.name }}（{{ u.username }}）· {{ u.college }}</span>
          <el-button link type="primary" @click="addAdvisor(u)">添加</el-button>
        </div>
        <el-empty v-if="!teacherList.length && !teacherLoading" description="无匹配教师" :image-size="56" />
      </div>
    </el-dialog>
    <el-dialog :model-value="!!memberEdit" title="修改成员信息" width="540px" @close="memberEdit = null">
      <el-form v-if="memberEdit" label-width="110px">
        <el-form-item label="学号"><el-input v-model="memberEdit.student_id" /><div class="hint">修正学号时，姓名、学院、专业随系统学生资料更新。</div></el-form-item>
        <el-form-item label="备注"><el-input v-model="memberEdit.remark" type="textarea" maxlength="2000" /></el-form-item>
        <el-form-item v-if="userStore.role === 'school_admin' && !memberEdit.submitted_college_id" label="确认填报学院"><el-select v-model="memberEdit.assign_college" clearable filterable fit-input-width><el-option v-for="c in colleges" :key="c.id" :label="c.name" :value="c.id"><span class="college-option-label" :title="c.name">{{ c.name }}</span></el-option></el-select><div class="hint">仅用于确认历史或尚未确定的填报归属。</div></el-form-item>
      </el-form>
      <template #footer><el-button @click="memberEdit = null">取消</el-button><el-button type="primary" :loading="saving" @click="saveMember">保存</el-button></template>
    </el-dialog>
  </div>
</template>
<style scoped>
.award-detail { padding: 20px; }
.header, .toolbar { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
.header { justify-content: space-between; }
.title { display: flex; gap: 12px; align-items: baseline; flex-wrap: wrap; }
.title strong { font-size: 18px; }
.hint { font-size: 12px; color: #909399; margin-top: 6px; }
.advisor-chips { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.teacher-list { margin-top: 12px; max-height: 320px; overflow-y: auto; }
.teacher-item { display: flex; justify-content: space-between; align-items: center; padding: 8px 4px; border-bottom: 1px solid #f0f0f0; }
.teacher-info { font-size: 14px; }
</style>
