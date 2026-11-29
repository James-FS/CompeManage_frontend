const statusLookupErrors = {
  registration_exists: '你已报名该赛事，请在「我的报名」查看状态。',
  registration_already_approved: '该报名已通过审核，请在「我的报名」查看最新状态。',
  work_registration_unapproved: '当前报名尚未通过审核，请先确认报名状态。',
  review_already_submitted: '该作品已有评审记录，请查看已保存的评分后再决定是否修改。',
}

export function readRequestFailure(error) {
  const response = error?.response
  const data = response?.data
  const status = response?.status === 200 ? data?.code : response?.status
  const header = response?.headers?.['x-request-id']
  const requestID = typeof header === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(header) ? header : ''
  const text = data?.message || data?.msg
  const detail = typeof text === 'string' ? text.trim().replace(/^非法请求[：:]\s*/, '') : ''
  return { status, requestID, detail, errorType: data?.error_type }
}

export function submissionFeedback(error, statusLabel) {
  const { status, requestID, detail, errorType } = readRequestFailure(error)
  const issue = { requestID }
  if (status === 401) {
    return { ...issue, text: '登录已失效。请在新标签页用同一账号重新登录，再返回此页提交。', login: true }
  }
  if (errorType === 'user_role_invalid') {
    return { ...issue, text: '当前账号的身份配置异常，请联系学科竞赛管理员。' }
  }
  if (Object.hasOwn(statusLookupErrors, errorType)) {
    return { ...issue, text: statusLookupErrors[errorType], checkStatus: true, checkRegistration: errorType === 'work_registration_unapproved' }
  }
  if (!status || status === 408 || status >= 500) {
    return { ...issue, text: `暂未确认提交结果，请先查看${statusLabel}，再决定是否重试。`, checkStatus: true }
  }
  if (status === 429) return { ...issue, text: '提交过于频繁，请稍后再试。' }
  if (status === 403 && (!detail || /^(没有权限访问该资源|权限不足，禁止访问|Forbidden)$/i.test(detail))) {
    return { ...issue, text: '本次提交被拒绝。请联系学科竞赛管理员核查。' }
  }
  return { ...issue, text: detail || '本次提交未成功，请检查填写内容后再试。' }
}

export function listFeedback(error, label, hasLastResult = false) {
  const { status, detail, requestID } = readRequestFailure(error)
  if (status === 401) return { requestID, text: '登录已失效，请重新登录后再加载。', login: true }
  const reason = status === 403 && detail ? detail : '请重新加载。'
  return { requestID, text: `暂时无法加载${label}。${hasLastResult ? '当前显示上一次查询结果。' : ''}${reason}` }
}
