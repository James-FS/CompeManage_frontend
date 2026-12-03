<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import {
  Setting, Select, User, UserFilled,
  Top, Bottom, Delete, Plus, Warning
} from '@element-plus/icons-vue'
import { api } from '@/api'
import { formatToGoTime } from '@/utils/format'
import { ElMessageBox } from 'element-plus'
import { debounce } from '@/utils/debounce'

const route = useRoute()
const router = useRouter()
const isSaving = ref(false)
const canEdit = ref(false)
const formRef = ref(null)
const comp_name = ref('')

const defaultTime = [new Date(2000, 1, 1, 0, 0, 0), new Date(2000, 2, 1, 23, 59, 59)]

const gradeOptions = [
  { label: '大一', value: 1 },
  { label: '大二', value: 2 },
  { label: '大三', value: 3 },
  { label: '大四', value: 4 },
]

const competitionYear = ref(2026)
const reviewWasOn = ref(false)  // 追踪是否之前开启了评审
const getEntranceYear = (gradeValue) => {
  return `${competitionYear.value - gradeValue}级`
}

// 表单数据模型
const form = reactive({
  type: 1, 
  minMember: 1,
  maxMember: 3,
  needRegAudit: true,
  timeRange: [], 
  workTimeRange: [], 
  grades: [], 
  advisorRequired: 0, 
  allowAdvisor: false,
  attachmentType: null,
  enableTrack: false,  // 新增：是否启用赛道配置
  tracks: [],  // 新增：赛道列表
  awards: ['特等奖', '一等奖', '二等奖', '三等奖'],
  // 专家评审配置
  needReview: false,
  reviewTimeRange: [],
  experts: [],
})

// ========== 专家选择弹窗逻辑 ==========
const expertDialogVisible = ref(false)
const expertTableData = ref([])
const expertLoading = ref(false)
const selectedExpertRows = ref([])
const expertFilters = reactive({ name: '', work_id: '', college: '' })
const expertDepartments = ref([])
const expertPage = ref(1)
const expertTotal = ref(0)
const expertPageSize = ref(10)

const openExpertSelect = () => {
  selectedExpertRows.value = form.experts.map(expert => ({ ...expert }))
  expertFilters.name = ''
  expertFilters.work_id = ''
  expertFilters.college = ''
  expertPage.value = 1
  expertTableData.value = []
  expertTotal.value = 0
  expertDialogVisible.value = true
}

const loadExpertTable = async () => {
  expertLoading.value = true
  try {
    const res = await api.getExpertList({
      page: expertPage.value,
      size: expertPageSize.value,
      name: expertFilters.name || undefined,
      work_id: expertFilters.work_id || undefined,
      college: expertFilters.college || undefined,
    })
    const data = res.data || res
    expertTableData.value = (data.list || []).map(item => ({
      ...item,
      disabled: form.experts.some(e => e.id === item.id),
    }))
    expertTotal.value = data.total || 0
  } catch {
    expertTableData.value = []
  } finally {
    expertLoading.value = false
  }
}

const handleExpertSearch = () => {
  expertPage.value = 1
  loadExpertTable()
}

const debouncedExpertSearch = debounce(() => {
  expertPage.value = 1
  loadExpertTable()
}, 500)

const isExpertSelected = (row) => selectedExpertRows.value.some(expert => expert.id === row.id)

const toggleExpertSelection = (row) => {
  if (row.disabled) return
  if (isExpertSelected(row)) {
    selectedExpertRows.value = selectedExpertRows.value.filter(expert => expert.id !== row.id)
  } else {
    selectedExpertRows.value = [...selectedExpertRows.value, row]
  }
}

const confirmExpertSelect = () => {
  form.experts = selectedExpertRows.value.map(expert => ({
    id: expert.id,
    name: expert.name,
    username: expert.username,
  }))
  expertDialogVisible.value = false
}

const removeExpert = (id) => {
  form.experts = form.experts.filter(e => e.id !== id)
}

const expertRoleLabels = {
  school_admin: '校级管理员',
  college_admin: '院级管理员',
  competition_manager: '赛事负责人',
  teacher: '老师',
  expert: '专家',
}

const expertRoleType = (roleCode) => ({
  school_admin: 'danger',
  college_admin: 'success',
  competition_manager: 'warning',
  expert: 'primary',
}[roleCode] || 'info')

const handleExpertPageChange = () => {
  loadExpertTable()
}

const handleExpertPageSizeChange = () => {
  expertPage.value = 1
  loadExpertTable()
}

const loadExpertDepartments = async () => {
  try {
    const res = await api.getDepartmentList()
    if (res.code === 200 || res.code === 0) {
      expertDepartments.value = res.data || []
    }
  } catch {
    expertDepartments.value = []
  }
}

const rules = {
  timeRange: [{ required: true, message: '请设置报名起止时间', trigger: 'change' }],
  attachmentType: [{ required: true, message: '请选择附件上传要求', trigger: 'change' }],
}



// --- 赛道操作逻辑 ---
const addTrack = () => {
  form.tracks.push({
    trackName: '', // 赛道名称
    subTrack: [{ title: '' }] // 赛题列表（默认1个赛题）
  })
}

const removeTrack = (index) => form.tracks.splice(index, 1)

// 3. 新增：给指定赛道添加赛题
const addQuestion = (trackIndex) => {
  form.tracks[trackIndex].subTrack.push({ title: '' })
}

// 4. 新增：删除指定赛道下的指定赛题
const removeQuestion = (trackIndex, qIndex) => {
  form.tracks[trackIndex].subTrack.splice(qIndex, 1)
}

// --- 奖项操作逻辑 (朴素版) ---
const addAward = () => form.awards.push('')

const removeAward = (index) => form.awards.splice(index, 1)

const moveUp = (index) => {
  if (index === 0) return
  const temp = form.awards[index]
  form.awards[index] = form.awards[index - 1]
  form.awards[index - 1] = temp
}

const moveDown = (index) => {
  if (index === form.awards.length - 1) return
  const temp = form.awards[index]
  form.awards[index] = form.awards[index + 1]
  form.awards[index + 1] = temp
}

const handleTypeChange = (val) => {
  if (val === 1) {
    form.minMember = 1
    form.maxMember = 1
  } else {
    form.minMember = 2
    form.maxMember = 5
  }
}

// 保存逻辑
async function handleSave() {
  if (!canEdit.value) return
  if (!formRef.value) return

  await formRef.value.validate(async (valid) => {
    if (valid) {
      isSaving.value = true
      const workRange = Array.isArray(form.workTimeRange) ? form.workTimeRange : []
      const submitData = {
        comp_id: Number(route.params.id),
        participant_type: form.type,
        min_team_member: form.type === 2 ? form.minMember : 1,
        max_team_member: form.type === 2 ? form.maxMember : 1,
        grade_requirement: form.grades,
        need_advisor: form.allowAdvisor ? (form.advisorRequired ? 2 : 1) : 0,
        need_attachment: form.attachmentType,
        need_reg_audit: form.needRegAudit ? 1 : 0,
        
        // 过滤空行提交
        award_hierarchy: form.awards.filter(item => item && item.trim() !== ''),
        // 提交完整赛道+赛题结构
        track: form.enableTrack
          ? form.tracks
              .map((track) => ({
                trackName: (track.trackName || '').trim(),
                subTrack: Array.isArray(track.subTrack)
                  ? track.subTrack
                      .map((q) => ({
                        title: (q.title || '').trim(),
                      }))
                      .filter((q) => q.title !== '')
                  : [],
              }))
              .filter((track) => track.trackName !== '')
          : [],

        reg_start_time: formatToGoTime(form.timeRange[0]),
        reg_end_time: formatToGoTime(form.timeRange[1]),
        submit_start_time: workRange.length === 2 ? formatToGoTime(workRange[0]) : null,
        submit_end_time: workRange.length === 2 ? formatToGoTime(workRange[1]) : null,

        // 专家评审配置
        need_review: form.needReview ? 1 : 0,
        review_start_time: form.reviewTimeRange?.[0] ? formatToGoTime(form.reviewTimeRange[0]) : null,
        review_end_time: form.reviewTimeRange?.[1] ? formatToGoTime(form.reviewTimeRange[1]) : null,
        expert_ids: form.experts.map(e => e.id),
        force_close_review: false,
      }

      try {
        // 如果关闭专家评审，弹窗确认
        if (!form.needReview && reviewWasOn.value) {
          try {
            await ElMessageBox.confirm(
              '已存在评审记录，关闭后评审数据将不再展示，是否继续？',
              '关闭专家评审',
              { confirmButtonText: '确认关闭', cancelButtonText: '取消', type: 'warning' }
            )
            submitData.force_close_review = true
          } catch {
            isSaving.value = false
            return
          }
        }

        const response = await api.saveRegConfig(submitData)
        if (response.code === 200) {
          ElMessage.success('报名设置已更新')
          router.back()
        }
      } catch (err) {
        console.error(err)
      } finally {
        isSaving.value = false
      }
    } else {
      ElMessage.error('表单验证未通过，请检查输入项')
    }
  })
}

// 获取配置
async function fetchConfig() {
  const compID = Number(route.params.id)
  try {
    const response = await api.getRegConfig(compID)
    if (response.code === 200) {
      const data = response.data
      canEdit.value = !!data.capabilities?.can_edit_registration
      form.type = data.participant_type
      form.minMember = data.min_team_member || 1
      form.maxMember = data.max_team_member || 1
      form.grades = (data.grade_requirement || []).map(Number).filter(value => gradeOptions.some(option => option.value === value))
      form.attachmentType = data.need_attachment ?? null
      const needRegAuditValue = Number(data.need_reg_audit ?? 1)
      form.needRegAudit = needRegAuditValue !== 0
      comp_name.value = data.comp_name || ''
      
      const needAdvisor = Number(data.need_advisor) || 0
      if (needAdvisor === 0) {
        form.allowAdvisor = false
        form.advisorRequired = false
      } else {
        form.allowAdvisor = true
        form.advisorRequired = (needAdvisor === 2)
      }

      if (data.reg_start_time && data.reg_end_time) {
        form.timeRange = [new Date(data.reg_start_time), new Date(data.reg_end_time)]
      }
      if(data.submit_start_time && data.submit_end_time) {
        form.workTimeRange = [new Date(data.submit_start_time), new Date(data.submit_end_time)]
      }

      // 赛道回显：仅使用新格式对象数组
      if (data.track && data.track.length > 0) {
        form.enableTrack = true
        form.tracks = data.track.map((t) => {
          const trackName = t.trackName || ''
          const subTrackList = Array.isArray(t.subTrack) && t.subTrack.length > 0
            ? t.subTrack
            : [{ title: '' }]
          return { trackName, subTrack: subTrackList }
        })
      } else {
        form.enableTrack = false
        form.tracks = []
      }

      // 专家评审配置回显
      form.needReview = data.need_review === 1
      reviewWasOn.value = form.needReview
      if (data.review_start_time && data.review_end_time) {
        form.reviewTimeRange = [new Date(data.review_start_time), new Date(data.review_end_time)]
      }
      form.experts = (data.experts || []).map(e => ({ id: e.id, name: e.name, username: e.username }))

      // 奖项回显
      if (data.award_hierarchy) {
         try {
           form.awards = typeof data.award_hierarchy === 'string' 
             ? JSON.parse(data.award_hierarchy) 
             : data.award_hierarchy
         } catch (e) {
           form.awards = ['特等奖', '一等奖', '二等奖', '三等奖']
         }
      } else {
         form.awards = ['特等奖', '一等奖', '二等奖', '三等奖']
      }
    }
  } catch (error) {
    ElMessage.error(error.message || '获取配置失败')
  }
}

onMounted(() => {
  fetchConfig()
  loadExpertDepartments()
})
</script>

<template>
  <div class="config-container">
    <el-card shadow="never" class="form-card">
      <template #header>
        <div class="card-header">
          <div class="header-title">
            <el-icon class="icon"><Setting /></el-icon>
            <span class="title">报名规则配置</span>
            <el-tag type="info" size="small" effect="plain" class="ml-2">当前赛事：{{ comp_name }}</el-tag>
          </div>
          <el-button type="primary" :loading="isSaving" v-if="canEdit" @click="handleSave">
            <el-icon><Select /></el-icon> 保存设置
          </el-button>
        </div>
      </template>

      <el-form :disabled="!canEdit"
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="140px"
        label-position="right"
        class="config-form"
      >
        <div class="form-section-title">基础模式</div>

        <el-form-item label="参赛形式" prop="type">
          <el-radio-group v-model="form.type" @change="handleTypeChange">
            <el-radio-button :value="1">
              <el-icon class="mr-1"><User /></el-icon> 个人赛
            </el-radio-button>
            <el-radio-button :value="2">
              <el-icon class="mr-1"><UserFilled /></el-icon> 团队赛
            </el-radio-button>
          </el-radio-group>
        </el-form-item>

        <transition name="el-zoom-in-top">
          <el-form-item label="团队人数限制">
            <div class="flex-row">
              <el-input-number
                v-model="form.minMember"
                :min="1"
                :max="form.maxMember"
                controls-position="right"
                :disabled="form.type === 1"
              />
              <span class="separator">至</span>
              <el-input-number
                v-model="form.maxMember"
                :min="form.minMember"
                :max="20"
                controls-position="right"
                :disabled="form.type === 1"
              />
              <span class="suffix">人 / 队</span>
            </div>
          </el-form-item>
        </transition>

        <el-form-item label="报名起止时间" prop="timeRange">
          <el-date-picker
            v-model="form.timeRange"
            type="datetimerange"
            range-separator="至"
            start-placeholder="开始报名"
            end-placeholder="报名截止"
            format="YYYY-MM-DD HH:mm"
            :default-time="defaultTime"
            style="width: 100%; max-width: 400px"
          />
        </el-form-item>

        <el-form-item label="作品提交时间" prop="workTimeRange">
          <el-date-picker
            v-model="form.workTimeRange"
            type="datetimerange"
            range-separator="至"
            start-placeholder="开始提交"
            end-placeholder="提交截止"
            format="YYYY-MM-DD HH:mm"
            :default-time="defaultTime"
            style="width: 100%; max-width: 400px"
          />
        </el-form-item>

        
        <el-form-item label="需要审核" class="need-audit-switch">
          <el-switch
            v-model="form.needRegAudit"
            active-text="开"
            inactive-text="关"
          />
          <el-tooltip content="开：学生报名需要审核通过；关：学生提交报名即自动通过审核。" placement="top" :show-after="200">
            <el-icon class="help-icon" tabindex="0" aria-label="报名审核说明"><Warning /></el-icon>
          </el-tooltip>
        </el-form-item>

        <el-divider border-style="dashed" />

        <div class="form-section-title">资格与限制</div>

        <el-form-item label="允许参赛年级" prop="grades">
          <el-select
            v-model="form.grades"
            multiple
            collapse-tags
            max-collapse-tags="3"
            collapse-tags-tooltip
            placeholder="留空则代表全校不限年级"
            style="width: 100%; max-width: 400px"
          >
            <el-option
              v-for="item in gradeOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            >
              <span style="float: left">{{ item.label }}</span>
              <span style="float: right; color: #8492a6; font-size: 13px; margin-left: 10px">
                {{ getEntranceYear(item.value) }}
              </span>
            </el-option>
          </el-select>
          <el-tooltip content="不选默认所有年级学生均可报名；选择后，仅允许所选年级的学生报名。" placement="top" :show-after="200">
            <el-icon class="help-icon" tabindex="0" aria-label="允许参赛年级说明"><Warning /></el-icon>
          </el-tooltip>
        </el-form-item>

        <el-form-item label="指导老师设置">
          <div class="flex-column">
            <el-switch
              v-model="form.allowAdvisor"
              active-text="允许填写指导老师"
              inactive-text="无需指导老师"
            />
            <transition name="el-fade-in">
              <div v-if="form.allowAdvisor" class="sub-option">
                <el-checkbox v-model="form.advisorRequired" label="指导老师为必填项" />
              </div>
            </transition>
          </div>
        </el-form-item>

        <el-divider border-style="dashed" />

<div class="form-section-title">赛道配置</div>

<el-form-item label="启用赛道">
  <el-switch
    v-model="form.enableTrack"
    active-text="启用赛道"
    inactive-text="无赛道"
  />
</el-form-item>

<transition name="el-fade-in">
  <el-form-item v-if="form.enableTrack" label="">
    <div class="track-list-container" style="max-width: 600px;"> <div v-if="form.tracks.length === 0" class="empty-state">
        <span>暂无赛道，请添加</span>
      </div>

      <div v-for="(track, index) in form.tracks" :key="index" class="track-item-box">
        <div class="track-row">
          <span class="track-label">赛道 {{ index + 1 }}</span>
          <el-input
            v-model="track.trackName"
            placeholder="请输入赛道名称"
            style="width: 240px"
            clearable
          />
          <el-button
            link
            type="danger"
            @click="removeTrack(index)"
            :icon="Delete"
          />
        </div>

        <div class="topic-section">
          <div v-for="(topic, tIndex) in track.subTrack" :key="tIndex" class="topic-row">
            <span class="topic-dot">●</span>
            <el-input
              v-model="topic.title"
              placeholder="具体赛题名称"
              size="small"
              style="width: 200px"
            />
            <el-button
              link
              type="danger"
              :icon="Delete"
              @click="removeQuestion(index, tIndex)"
              v-if="track.subTrack.length > 1"
            />
          </div>
          <el-button
            type="primary"
            link
            size="small"
            :icon="Plus"
            @click="addQuestion(index)"
          >
            添加赛题
          </el-button>
        </div>
      </div>

      <el-button
        type="primary"
        plain
        :icon="Plus"
        @click="addTrack"
        style="margin-top: 12px;"
      >
        新增整个赛道
      </el-button>
    </div>
  </el-form-item>
</transition>

<el-divider border-style="dashed" />

        <div class="form-section-title">专家评审配置</div>

        <el-form-item label="专家评审">
          <el-switch
            v-model="form.needReview"
            active-text="需要专家评审"
            inactive-text="无需评审"
          />
          <el-tooltip content="开启后，获奖名单将由专家评审结果自动生成。" placement="top" :show-after="200">
            <el-icon class="help-icon" tabindex="0" aria-label="专家评审说明"><Warning /></el-icon>
          </el-tooltip>
        </el-form-item>

        <transition name="el-fade-in">
          <div v-if="form.needReview">
            <el-form-item label="评审时间窗口">
              <el-date-picker
                v-model="form.reviewTimeRange"
                type="datetimerange"
                range-separator="至"
                start-placeholder="评审开始"
                end-placeholder="评审截止"
                format="YYYY-MM-DD HH:mm"
                :default-time="defaultTime"
                style="width: 100%; max-width: 400px"
              />
            </el-form-item>

            <el-form-item label="评审专家">
              <div class="expert-tags">
                <el-tag
                  v-for="expert in form.experts"
                  :key="expert.id"
                  closable
                  @close="removeExpert(expert.id)"
                  style="margin-right: 8px; margin-bottom: 4px"
                >
                  {{ expert.name }} ({{ expert.username }})
                </el-tag>
                <el-button type="primary" link @click="openExpertSelect">
                  + 添加专家
                </el-button>
              </div>
            </el-form-item>
          </div>
        </transition>

        <!-- 专家选择弹窗 -->
        <el-dialog
          v-model="expertDialogVisible"
          title="选择评审专家"
          width="800px"
          align-center
          append-to-body
          :close-on-click-modal="false"
        >
          <div class="expert-search-bar">
            <el-form :inline="true" :model="expertFilters" class="expert-search-form">
              <el-form-item label="姓名">
                <el-input
                  v-model="expertFilters.name"
                  placeholder="输入姓名"
                  clearable
                  @input="debouncedExpertSearch"
                  @clear="handleExpertSearch"
                  @keyup.enter="handleExpertSearch"
                  style="width: 120px"
                />
              </el-form-item>
              <el-form-item label="工号">
                <el-input
                  v-model="expertFilters.work_id"
                  placeholder="输入工号"
                  clearable
                  @input="debouncedExpertSearch"
                  @clear="handleExpertSearch"
                  @keyup.enter="handleExpertSearch"
                  style="width: 120px"
                />
              </el-form-item>
              <el-form-item label="所属单位">
                <el-select
                  v-model="expertFilters.college"
                  placeholder="选择所属单位"
                  clearable
                  filterable
                  @change="handleExpertSearch"
                  @clear="handleExpertSearch"
                  popper-class="dept-select-popper"
                  fit-input-width
                  style="width: 330px"
                >
                  <el-option v-for="department in expertDepartments" :key="department.id" :label="department.name" :value="department.name">
                    <span class="college-option-label" :title="department.name">{{ department.name }}</span>
                  </el-option>
                </el-select>
              </el-form-item>
            </el-form>
          </div>
          <el-table
            v-loading="expertLoading"
            :data="expertTableData"
            border
            stripe
            height="350"
            style="width: 100%"
          >
            <el-table-column prop="username" label="工号" width="120" align="center" />
            <el-table-column prop="name" label="姓名" width="120" align="center" />
            <el-table-column prop="college" label="所属单位" min-width="200" align="center" show-overflow-tooltip />
            <el-table-column label="当前角色" width="120" align="center">
              <template #default="{ row }">
                <el-tag :type="expertRoleType(row.role_code)" size="small">
                  {{ row.role_name || expertRoleLabels[row.role_code] || row.role_code }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="100" align="center" fixed="right">
              <template #default="{ row }">
                <el-button
                  :type="isExpertSelected(row) ? 'success' : 'primary'"
                  link
                  :disabled="row.disabled"
                  @click="toggleExpertSelection(row)"
                >
                  {{ row.disabled ? '已添加' : isExpertSelected(row) ? '取消选择' : '选择' }}
                </el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty description="请输入姓名或工号查询评审专家" :image-size="80" />
            </template>
          </el-table>
          <div class="expert-pagination">
            <el-pagination
              v-model:current-page="expertPage"
              v-model:page-size="expertPageSize"
              :page-sizes="[10, 20, 30]"
              layout="total, sizes, prev, pager, next, jumper"
              :total="expertTotal"
              @size-change="handleExpertPageSizeChange"
              @current-change="handleExpertPageChange"
            />
          </div>
          <template #footer>
            <el-button @click="expertDialogVisible = false">取消</el-button>
            <el-button type="primary" @click="confirmExpertSelect">确认添加</el-button>
          </template>
        </el-dialog>

        <el-divider border-style="dashed" />

        <div class="form-section-title">奖项排名规则</div>

        <el-form-item>
          <div class="award-list-simple">
            <div v-for="(item, index) in form.awards" :key="index" class="award-row-simple">
              <span class="rank-label">第 {{ index + 1 }} 级</span>
              
              <el-input 
                v-model="form.awards[index]" 
                placeholder="请输入，如：一等奖" 
                style="width: 220px"
              />
              
              <div class="btn-box">
                <el-button 
                  link 
                  type="primary" 
                  :disabled="index === 0"
                  @click="moveUp(index)"
                  :icon="Top"
                  title="上移"
                />
                <el-button 
                  link 
                  type="primary" 
                  :disabled="index === form.awards.length - 1"
                  @click="moveDown(index)"
                  :icon="Bottom"
                  title="下移"
                />
                <el-button 
                  link 
                  type="danger" 
                  @click="removeAward(index)"
                  :icon="Delete"
                  title="删除"
                />
              </div>
            </div>

            <el-button type="primary" link :icon="Plus" @click="addAward" style="margin-top: 5px;">
              添加一个等级
            </el-button>
          </div>
        </el-form-item>

        <el-divider border-style="dashed" />

        <div class="form-section-title">材料提交</div>

        <el-form-item label="附件上传要求" prop="attachmentType">
          <el-radio-group v-model="form.attachmentType">
            <el-radio :value="0" border>无需附件</el-radio>
            <el-radio :value="1" border>选填 (可选上传)</el-radio>
            <el-radio :value="2" border class="is-required-radio">必须上传 (必填)</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
    </el-card>
  </div>
</template>

<style scoped lang="scss">
.config-container {
  box-sizing: border-box;
  padding: var(--container-padding);
  background-color: var(--background-color);
  min-height: calc(100vh - 110px);
  display: flex;
  justify-content: center;
}

.form-card {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 800px;
  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;

    .header-title {
      display: flex;
      align-items: center;
      gap: 8px;

      .title {
        font-size: 16px;
        font-weight: bold;
        color: #303133;
      }
      .icon {
        font-size: 18px;
        color: #409eff;
      }
    }
  }
}

.config-form {
  padding: 10px 20px;
}

.form-section-title {
  font-size: 14px;
  font-weight: bold;
  color: #909399;
  margin-bottom: 20px;
  padding-left: 10px;
  border-left: 3px solid #409eff;
  line-height: 1;
}

.flex-row {
  display: flex;
  align-items: center;
  gap: 10px;
  .separator { color: #909399; }
  .suffix { margin-left: 10px; color: #606266; font-size: 13px; }
}

.flex-column {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sub-option {
  margin-left: 0px;
  padding-left: 10px;
  border-left: 2px solid #e4e7ed;
}

.help-icon {
  margin-left: 10px;
  font-size: 16px;
  color: #909399;
  flex-shrink: 0;
  cursor: help;

  &:hover, &:focus-visible {
    color: var(--primary-color);
  }
}

.ml-2 { margin-left: 8px; }
.mr-1 { margin-right: 4px; }

.expert-search-bar {
  margin-bottom: 15px;

  :deep(.expert-search-form) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
  }

  :deep(.el-form-item) {
    margin-right: 15px;
    margin-bottom: 8px;
  }

}

.expert-pagination {
  display: flex;
  justify-content: flex-end;
  padding: 15px 0;
  margin-top: 15px;
  border-top: 1px solid #eee;
}

/* === 赛道配置样式 === */
.track-list-container {
  display: flex;
  flex-direction: column;
  gap: 15px; /* 增加卡片间的间距 */
  width: 100%;
  max-width: 600px; /* 稍微调宽一点，容纳嵌套内容 */
}

/* 每一个赛道的独立卡片外框 */
.track-item-box {
  border: 1px solid #ebeef5;
  border-radius: var(--card-radius);
  padding: 16px;
  background-color: #fcfcfc;
  box-shadow: var(--card-shadow);
  transition: all 0.3s ease;
}

.track-item-box:hover {
  border-color: #409eff; /* 鼠标悬停时高亮边框 */
}

/* 赛道行布局 */
.track-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;

  .track-label {
    width: 60px;
    font-size: 14px;
    font-weight: bold;
    color: #303133;
  }
}

/* === 核心：赛题显示逻辑 === */
.topic-section {
  margin-left: 60px; /* 关键：左侧大缩进，体现父子关系 */
  padding-left: 15px;
  border-left: 2px dashed #e4e7ed; /* 左侧虚线引导 */
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.topic-row {
  display: flex;
  align-items: center;
  gap: 10px;

  .topic-dot {
    color: #909399;
    font-size: 12px;
  }
}

.empty-state {
  font-size: 13px;
  color: #909399;
  padding: 20px;
  text-align: center;
  background-color: #f5f7fa;
  border-radius: var(--card-radius);
}
/* === 简约奖项样式 === */
.award-list-simple {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  max-width: 450px;
}

.award-tip {
  font-size: 13px;
  color: #606266;
  background-color: #f4f4f5;
  padding: 8px 12px;
  border-radius: var(--card-radius);
  margin-bottom: 5px;
}

.award-row-simple {
  display: flex;
  align-items: center;
  gap: 10px;
  
  .rank-label {
    width: 60px;
    font-size: 13px;
    color: #606266;
  }
  
  .btn-box {
    display: flex;
    gap: 2px;
    /* 让图标稍微大一点 */
    :deep(.el-button) {
      padding: 6px;
      font-size: 16px;
    }
  }
}
</style>
