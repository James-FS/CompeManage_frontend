import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from '@/api'
import { checkSessionStorage, hasStoredSession } from '@/utils/sessionCredentials'

export const useUserStore = defineStore('user', () => {
    // 用户信息
    const role = ref('')
    const token = ref('')
    const userInfo = ref(JSON.parse(localStorage.getItem('userInfo') || '{}'))
    const reviewerAccess = ref(false)
    const scopeRevision = ref(0)
    let accessScope
    let sessionRequest
    let sessionCheckedAt = 0
    let reviewerAccessRequest
    let reviewerAccessToken
    let reviewerAccessExpiresAt = 0

    // 模拟后端数据库中的用户表（用于开发测试）
    const mockUsers = [
        { username: 'T2023001', password: '123', role: 'school_admin', name: '校级管理员' },
        { username: 'T2023002', password: '123', role: 'college_admin', name: '计算机学院管理员' },
        { username: 'T2023003', password: '123', role: 'competition_manager', name: '张老师(赛事负责人)' },
        { username: 'S2024001', password: '123', role: 'student', name: '李同学' },
        { username: 'expert', password: '123', role: 'expert', name: '王专家' }
    ]

    // 登录动作
    async function login(loginForm) {
        try {
            // 调用后端登录接口
            const response = await api.login({
                username: loginForm.username,
                password: loginForm.password
            })

            // 检查响应
            if (response.code === 200 && response.data) {
                const { token: resToken, userInfo: resUserInfo } = response.data
                
                setSession(resToken, resUserInfo.role, {
                    id: resUserInfo.id,
                    name: resUserInfo.realname || resUserInfo.username,
                    username: resUserInfo.username
                })

                return response
            } else {
                throw new Error(response.msg || '登录失败')
            }
        } catch (error) {
            console.error('登录失败:', error)
            throw error
        }
    }

    function setSession(newToken, newRole, profile) {
        resetSession()
        role.value = newRole
        token.value = newToken
        userInfo.value = profile
        localStorage.setItem('role', newRole)
        localStorage.setItem('userInfo', JSON.stringify(profile))
        localStorage.setItem('token', newToken)
    }

    function logout() {
        const canClearStorage = hasStoredSession(token.value)
        role.value = ''
        token.value = ''
        resetSession()
        userInfo.value = {}
        if (canClearStorage) {
            localStorage.removeItem('token')
            localStorage.removeItem('role')
            localStorage.removeItem('userInfo')
        }
    }

    function restoreState() {
        const savedToken = localStorage.getItem('token')
        if (!savedToken) return
        role.value = localStorage.getItem('role') || ''
        token.value = savedToken
        userInfo.value = JSON.parse(localStorage.getItem('userInfo') || '{}')
    }

    function resetSession() {
        sessionRequest = undefined
        sessionCheckedAt = 0
        accessScope = undefined
        resetReviewerAccess()
    }

    async function refreshSession({ maxAge = 0 } = {}) {
        const currentToken = token.value
        if (!currentToken || !hasStoredSession(currentToken)) {
            checkSessionStorage()
            return
        }
        if (sessionRequest?.token === currentToken) return sessionRequest.promise
        if (accessScope && Date.now() - sessionCheckedAt < maxAge) return

        const request = { token: currentToken }
        sessionRequest = request
        request.promise = api.getCurrentSession().then(response => {
            if (sessionRequest !== request || localStorage.getItem('token') !== currentToken) return
            const session = response.data
            if (!session?.role) return
            const changed = role.value !== session.role ||
                (accessScope && (
                    accessScope.managed_college_id !== session.managed_college_id ||
                    accessScope.permission_version !== session.permission_version
                ))
            sessionCheckedAt = Date.now()
            accessScope = session
            role.value = session.role
            localStorage.setItem('role', session.role)
            if (changed) {
                resetReviewerAccess()
                scopeRevision.value++
            }
        }).catch(error => {
            if (sessionRequest !== request || localStorage.getItem('token') !== currentToken) return
            if (error.response?.status === 401 ||
                error.response?.data?.error_type === 'user_role_invalid') {
                logout()
            }
        }).finally(() => {
            if (sessionRequest === request) sessionRequest = undefined
        })
        return request.promise
    }

    function resetReviewerAccess() {
        reviewerAccessRequest = undefined
        reviewerAccessToken = undefined
        reviewerAccessExpiresAt = 0
        reviewerAccess.value = false
    }

    async function refreshReviewerAccess({ force = true } = {}) {
        const currentToken = token.value
        if (!currentToken) return false
        if (reviewerAccessRequest?.token === currentToken) return reviewerAccessRequest.promise
        if (!force && reviewerAccessToken === currentToken && Date.now() < reviewerAccessExpiresAt) {
            return reviewerAccess.value
        }

        const request = { token: currentToken }
        reviewerAccessRequest = request
        request.promise = api.getMyReviewAccess().then(response => {
            if (reviewerAccessRequest !== request || token.value !== currentToken) return false
            reviewerAccess.value = response.code === 200 && !!response.data?.can_review
            reviewerAccessToken = currentToken
            reviewerAccessExpiresAt = Date.now() + 30_000
            return reviewerAccess.value
        }).catch(() => {
            if (reviewerAccessRequest === request && token.value === currentToken) {
                reviewerAccess.value = false
                reviewerAccessExpiresAt = 0
            }
            return false
        }).finally(() => {
            if (reviewerAccessRequest === request) reviewerAccessRequest = undefined
        })
        return request.promise
    }

    // 检查是否有权限
    function hasPermission(allowedRoles) {
        if (!allowedRoles || allowedRoles.length === 0) {
            return true
        }
        return allowedRoles.includes(role.value)
    }

    return {
        role,
        token,
        userInfo,
        reviewerAccess,
        scopeRevision,
        mockUsers,
        login,
        setSession,
        logout,
        restoreState,
        refreshSession,
        refreshReviewerAccess,
        hasPermission
    }
})
