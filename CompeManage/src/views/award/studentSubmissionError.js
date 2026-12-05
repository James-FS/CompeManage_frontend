export function studentSubmissionError({ response } = {}) {
  const data = response?.data
  const status = response?.status === 200 ? data?.code : response?.status
  const header = response?.headers?.['x-request-id']
  const requestID = typeof header === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(header) ? header : ''
  const rawMessage = data?.message || data?.msg
  const serverMessage = typeof rawMessage === 'string' ? rawMessage.trim() : ''
  const issue = { requestID }

  if (status === 401) {
    return { ...issue, message: '登录已失效。请在新标签页用同一账号重新登录，再返回此页提交。', action: 'login' }
  }
  if (status === 403 && data?.error_type === 'user_role_invalid') {
    return { ...issue, message: '当前账号的身份配置异常，请联系学科竞赛管理员核查。' }
  }
  if (status === 403) {
    const hasDetail = serverMessage && !['没有权限访问该资源', '权限不足，禁止访问', 'Forbidden'].includes(serverMessage)
    return {
      ...issue,
      message: hasDetail
        ? serverMessage
        : '本次申报未能提交，系统未提供具体原因。请确认当前账号具备该赛事的申报权限；如仍无法提交，请联系学科竞赛管理员，并提供页面显示的问题编号（如有）及提交时间。',
    }
  }
  if (data?.error_type === 'award_already_submitted') {
    return { ...issue, message: '你已提交该赛事的获奖申报，可在「我的申报」查看进度。', action: 'declarations' }
  }
  if (data?.error_type === 'award_record_exists') {
    return { ...issue, message: '本赛事已有相关获奖记录。若需更正，请联系学科竞赛管理员。' }
  }
  if (data?.error_type === 'award_proof_unusable') {
    return { ...issue, message: serverMessage || '当前证明材料无法用于这次申报，请重新上传后提交。', field: 'certImage' }
  }
  if (data?.error_type === 'award_competition_missing') {
    return { ...issue, message: '所选赛事已无法使用，请重新选择赛事。', field: 'compID' }
  }
  if (data?.error_type === 'award_submission_changed') {
    return { ...issue, message: '这条申报的状态已变化，请先到「我的申报」查看最新状态。', action: 'declarations' }
  }
  if ([400, 409, 422].includes(status) && serverMessage) {
    return { ...issue, message: serverMessage }
  }
  if (status === 429) {
    return { ...issue, message: '提交过于频繁，请稍后再试。' }
  }
  if (!response || status === 408 || status >= 500 || response.status === 200) {
    return { ...issue, message: '暂未确认提交结果，请先到「我的申报」查看是否已有记录，再决定是否重试。', action: 'declarations' }
  }
  return { ...issue, message: '本次申报提交未成功，请稍后重试。若仍无法提交，请联系学科竞赛管理员。' }
}
