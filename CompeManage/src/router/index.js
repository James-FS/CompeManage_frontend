import { createRouter, createWebHashHistory } from 'vue-router'
import MainLayout from '@/layouts/MainLayout.vue'
import EmptyLayout from '@/layouts/EmptyLayout.vue'
import { ElMessage } from 'element-plus'
import { useUserStore } from '@/stores/user'

const routes = [
  {
    path: '/',
    redirect: '/login',
  },
  //需要侧边导航栏的页面
  {
    path: '/',
    component: MainLayout,
    children: [
      {
        path: 'home',
        name: 'Home',
        component: () => import('@/views/home.vue'),
        meta: {
          title: '首页',
          roles: ['school_admin', 'college_admin', 'competition_manager', 'student', 'teacher', 'expert'],
        },
      },
    ],
  },
  {
    path: '/competition',
    component: MainLayout,
    children: [
      {
        path: 'list',
        name: 'CompetitionList',
        component: () => import('@/views/competition/list.vue'),
        meta: {
          title: '赛事目录',
          roles: ['school_admin', 'college_admin', 'competition_manager', 'student', 'teacher', 'expert'],
        },
      },
      {
        path: 'add',
        name: 'CompetitionAdd',
        component: () => import('@/views/competition/add.vue'),

        meta: {
          title: '新增赛事',
          roles: ['school_admin'],
          parent: 'CompetitionList',
          activeMenu: '/competition/list',
        },
      },
      {
        path: 'edit/:id',
        name: 'CompetitionEdit',
        component: () => import('@/views/competition/edit.vue'),
        props: true,
        meta: {
          title: '编辑赛事',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
          parent: 'CompetitionList',
          activeMenu: '/competition/list',
        }
      },
      {
        path: 'audit',
        name: 'CompetitionAudit',
        component: () => import('@/views/competition/audit.vue'),
        meta: {
          title: '赛事审核',
          roles: ['school_admin', 'college_admin'],
          isDynamic: true,
          // 分别定义校级和院级的标题
          schoolTitle: '赛事审核',
          collegeTitle: '赛事申报',
        },
      },
      {
        path: 'declare',
        name: 'CompetitionDeclare',
        component: () => import('@/views/competition/declare.vue'),
        meta: {
          title: '新增申报',
          roles: ['college_admin', 'school_admin'],
          parent: 'CompetitionAudit',
          activeMenu: '/competition/audit',
        },
      },
    ],
  },
  {
    path: '/register',
    component: MainLayout,
    children: [
      {
        path: '/register',
        name: 'CompetitionRegister',
        component: () => import('@/views/register/register.vue'),
        meta: {
          title: '赛事报名',
          roles: ['school_admin', 'college_admin', 'competition_manager', 'student'],
        },
      },
      {
        path: '/register/detail/:id',
        name: 'detail',
        component: () => import('@/views/register/registerDetail.vue'),
        meta: {
          title: '报名详情',
          roles: ['school_admin', 'college_admin', 'competition_manager', 'student'],
          parent: 'CompetitionRegister',
        },
        props: true,
      },
      {
        path: '/register/edit',
        name: 'register-edit',
        component: () => import('@/views/register/edit.vue'),
        meta: {
          title: '报名设置',
          roles: ['school_admin', 'college_admin', 'competition_manager', 'student'],
        },
      },
      {
        path: '/register/edit/:id',
        name: 'edit-detail',
        component: () => import('@/views/register/editDetail.vue'),
        meta: {
          title: '设置详情',
          roles: ['school_admin', 'college_admin', 'competition_manager', 'student'],
          parent: 'register-edit',
        },
        props: true,
      },
      {
        path: '/register/audit',
        name: 'register-audit',
        meta: {
          title: '报名审核',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
        },
        component: () => import('@/views/register/audit.vue'),
      },
      {
        path: '/register/work-audit',
        name: 'register-work-audit',
        component: () => import('@/views/register/workAudit.vue'),
        meta: {
          title: '作品审核',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
        },
      },
      {
        path: '/register/work-audit/comp/:id',
        name: 'work-audit-comp-detail',
        component: () => import('@/views/register/workAuditCompDetail.vue'),
        meta: {
          title: '作品列表',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
          parent: 'register-work-audit',
          activeMenu: '/register/work-audit',
        },
        props: true,
      },
      {
        path: '/register/work-audit/detail/:id',
        name: 'work-audit-detail',
        component: () => import('@/views/register/workAuditDetail.vue'),
        meta: {
          title: '作品详情',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
          parent: 'work-audit-comp-detail',
          activeMenu: '/register/work-audit',
        },
        props: true,
      },
      {
        path: '/register/audit/detail/:id',
        name: 'audit-detail',
        meta: {
          title: '审核详情',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
          parent: 'register-audit',
        },
        component: () => import('@/views/register/auditDetail.vue'),
        props: true,
      },
      {
        path: '/register/work',
        name: 'register-work',
        component: () => import('@/views/register/work.vue'),
        meta: {
          title: '作品提交',
          roles: ['student'],
        },
      },
      {
        path: '/register/work/detail/:id',
        name: 'work-detail',
        component: () => import('@/views/register/workDetail.vue'),
        meta: {
          title: '作品详情',
          roles: ['student'],
          parent: 'register-work',
          activeMenu: '/register/work',
        },
        props: true,
      },
    ],
  },
  {
    path: '/award',
    component: MainLayout,
    children: [
      {
        path: 'advisor',
        name: 'AwardAdvisor',
        component: () => import('@/views/award/advisor.vue'),
        meta: { title: '我的指导获奖', roles: ['teacher', 'competition_manager', 'college_admin'] },
      },
      {
        path: 'list',
        name: 'AwardList',
        component: () => import('@/views/award/list.vue'),
        meta: {
          title: '获奖填报',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
        },
      },
      {
        path: 'detail/:id',
        name: 'AwardDetail',
        component: () => import('@/views/award/detail.vue'),
        meta: {
          title: '获奖详情',
          parent: 'AwardList',
          activeMenu: '/award/list',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
        },
      },
      {
        path: 'import-all',
        name: 'AwardUnifiedImport',
        component: () => import('@/views/award/import.vue'),
        meta: {
          title: '统一导入获奖名单',
          parent: 'AwardList',
          activeMenu: '/award/list',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
        },
      },
      {
        path: 'import/:id',
        name: 'AwardImport',
        component: () => import('@/views/award/import.vue'),
        meta: {
          title: '导入获奖名单',
          parent: 'AwardDetail',
          activeMenu: '/award/list',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
        },
      },
      {
        path: 'student',
        name: 'AwardStudent',
        component: () => import('@/views/award/student.vue'),
        meta: {
          title: '我的竞赛',
          roles: ['school_admin', 'college_admin', 'competition_manager', 'student'],
        },
      },
      {
        path: 'student/declare',
        name: 'AwardStudentDeclare',
        component: () => import('@/views/award/studentDeclare.vue'),
        meta: {
          title: '学生申报',
          roles: ['school_admin', 'college_admin', 'competition_manager', 'student'],
        },
      },
      {
        path: 'audit',
        name: 'AwardAudit',
        component: () => import('@/views/award/audit.vue'),
        meta: {
          title: '填报审核',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
        },
      },
      {
        path: 'audit/detail/:id',
        name: 'AwardAuditDetail',
        component: () => import('@/views/award/auditDetail.vue'),
        props: true,
        meta: {
          title: '审核详情',
          parent: 'AwardAudit',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
        },
      },
    ],
  },
  {
    path: '/summary',
    component: MainLayout,
    children: [
      {
        path: 'summary-list',
        name: 'SummaryList',
        component: () => import('@/views/summary/summaryList.vue'),
        meta: {
          title: '赛事总结', // 这会在侧边栏显示
          roles: ['school_admin', 'college_admin', 'competition_manager'],
        },
      },
      {
        path: 'summary/edit/:id',
        name: 'SummaryEdit',
        component: () => import('@/views/summary/summaryEdit.vue'),
        props: true,
        meta: {
          title: '填写总结',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
          parent: 'SummaryList', // 面包屑导航用
          activeMenu: '/summary', // 保持侧边栏高亮
          hidden: true // 不在侧边栏显示，只作为详情页
        }
      },
      {
        path: 'summary/view/:id',
        name: 'SummaryView',
        component: () => import('@/views/summary/summaryView.vue'),
        props: true,
        meta: {
          title: '查看总结',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
          parent: 'SummaryList', // 面包屑导航用
          activeMenu: '/summary', // 保持侧边栏高亮
          hidden: true // 不在侧边栏显示，只作为详情页
        }
      }
    ]
  },
  {
    path: '/statistics',
    component: MainLayout,
    children: [
      {
        path: 'dashboard',
        name: 'StatisticsDashboard',
        component: () => import('@/views/statistics/dashboard.vue'),
        meta: {
          title: '数据汇总',
          roles: ['school_admin', 'college_admin'], // 仅限管理员查看
        },
      },
    ],
  },
  {
    path: '/review',
    component: MainLayout,
    children: [
      {
        path: '',
        name: 'ReviewDashboard',
        component: () => import('@/views/review/index.vue'),
        meta: {
          title: '专家评审',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
        },
      },
      {
        path: 'progress/:compId',
        name: 'ReviewProgress',
        component: () => import('@/views/review/progress.vue'),
        props: true,
        meta: {
          title: '评审进度',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
          parent: 'ReviewDashboard',
          activeMenu: '/review',
          hidden: true,
        },
      },
      {
        path: 'result/:compId',
        name: 'ReviewResult',
        component: () => import('@/views/review/result.vue'),
        props: true,
        meta: {
          title: '评审结果',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
          parent: 'ReviewDashboard',
          activeMenu: '/review',
          hidden: true,
        },
      },
      {
        path: 'expert',
        name: 'ExpertReview',
        component: () => import('@/views/review/expert.vue'),
        meta: {
          title: '专家评审',
          roles: ['school_admin', 'college_admin', 'competition_manager', 'teacher', 'expert'],
          reviewerTaskRequired: true,
        },
      },
      {
        path: 'expert/works/:compId',
        name: 'ExpertWorks',
        component: () => import('@/views/review/expertWorks.vue'),
        props: true,
        meta: {
          title: '作品列表',
          roles: ['school_admin', 'college_admin', 'competition_manager', 'teacher', 'expert'],
          reviewerTaskRequired: true,
          parent: 'ExpertReview',
          activeMenu: '/review/expert',
          hidden: true,
        },
      },
      {
        path: 'expert/score/:regId',
        name: 'ExpertScore',
        component: () => import('@/views/review/expertScore.vue'),
        props: true,
        meta: {
          title: '评审打分',
          roles: ['school_admin', 'college_admin', 'competition_manager', 'teacher', 'expert'],
          reviewerTaskRequired: true,
          parent: 'ExpertWorks',
          activeMenu: '/review/expert',
          hidden: true,
        },
      },
    ],
  },
  {
    path: '/permission',
    component: MainLayout,
    children: [
      {
        path: '',
        name: 'permission',
        component: () => import('@/views/permission/permission.vue'),
        meta: { title: '角色权限', roles: ['school_admin'] },
      },
      {
        path: 'users',
        name: 'UserManage',
        component: () => import('@/views/permission/userManage.vue'),
        meta: { title: '用户管理', roles: ['school_admin'] },
      },
    ],
  },
  {
    path: '/notice',
    component: MainLayout,
    children: [
      {
        path: 'notice/:id',
        name: 'Notice',
        component: () => import('@/views/notice/notice.vue'),
        meta: {
          title: '通知',
          roles: ['school_admin', 'college_admin', 'competition_manager', 'student', 'teacher'],
        },
      },
       {
        path: 'detail/:id',
        name: 'NoticeDetail',
        component: () => import('@/views/notice/detail.vue'),
        props: true,
        meta: {
          title: '通知详情',
          roles: ['school_admin', 'college_admin', 'competition_manager', 'student', 'teacher'],
          parent:"register-Edit",
        },
      },
    ],
  },
  //不需要侧边导航栏的页面
  {
    path: '/',
    component: EmptyLayout,
    children: [
      {
        path: 'login',
        name: 'Login',
        component: () => import('@/views/login.vue'),
        meta: {
          title: '登录',
          roles: ['school_admin', 'college_admin', 'competition_manager', 'student'],
        },
      },

      {
        path: 'notice/list',
        name: 'NoticeList',
        component: () => import('@/views/notice/list.vue'),
        meta: {
          title: '通知列表',
          roles: ['school_admin', 'college_admin', 'competition_manager', 'student', 'teacher'],
        },
      },

      {
        path: 'notice/edit/:id',
        name: 'NoticeEdit',
        component: () => import('@/views/notice/edit.vue'),
        props: true,
        meta: {
          title: '编辑通知',
          roles: ['school_admin', 'college_admin', 'competition_manager'],
        },
      },
    ],
  },
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
})

// 路由守卫
router.beforeEach(async (to, from, next) => {
  const userStore = useUserStore()

  // 判断是否为生产环境（服务器部署）
  const isProduction = import.meta.env.PROD

  // 白名单页面放行
  if (to.path === '/login') {
    // 生产环境：直接跳转到 CAS 认证（除非是 CAS 回调或明确请求密码登录）
    if (isProduction && !to.query.token && to.query.method !== 'password') {
      window.location.href = '/api/cas/login'
      return
    }
    // 开发环境或 CAS 回调或管理员密码登录：放行
    next()
    return
  }

  if (userStore.token) await userStore.refreshSession({ maxAge: 5_000 })

  // 设置页面标题
  let pageTitle = '学科竞赛管理系统'
  if (to.meta.isDynamic && userStore.role === 'school_admin') {
    pageTitle = to.meta.schoolTitle || to.meta.title || pageTitle
  } else if (userStore.role === 'college_admin') {
    pageTitle = to.meta.collegeTitle || to.meta.title || pageTitle
  } else {
    pageTitle = to.meta.title || pageTitle
  }
  document.title = pageTitle

  // 检查是否登录
  const token = userStore.token
  if (!token) {
    // 生产环境：直接跳转到 CAS 认证
    if (isProduction) {
      window.location.href = '/api/cas/login'
      return
    }
    // 开发环境：跳转到登录页面
    next('/login')
    return
  }

  // 确保角色已经被设置
  if (!userStore.role) {
    console.warn('请重新登录')
    if (isProduction) {
      window.location.href = '/api/cas/login'
    } else {
      next('/login')
    }
    return
  }

  // 检查角色权限
  const allowedRoles = to.meta.roles
  if (allowedRoles) {
    const allowed = allowedRoles.includes(userStore.role)
      && (!to.meta.reviewerTaskRequired || await userStore.refreshReviewerAccess())
    if (allowed) {
      next()
    } else {
      // 无权限：轻提示并留在当前页，避免误以为平台故障
      ElMessage.error('您暂无访问该页面的权限')
      if (to.path === '/home') {
        next({ path: '/login', query: { method: 'password' } })
        return
      }
      const previousRoles = from.meta.roles
      next(from.path === '/' || (previousRoles && !previousRoles.includes(userStore.role)) ? '/home' : from.path)
    }
  } else {
    // 没有设置roles，默认允许访问
    next()
  }
})
export default router
