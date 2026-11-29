import { describe, expect, it } from 'vitest'
import { studentSubmissionError } from './studentSubmissionError'

describe('学生获奖申报提交提示', () => {
  it('网关返回 HTML 403 时提供问题编号和下一步', () => {
    const issue = studentSubmissionError({
      response: { status: 403, data: '<html>Forbidden</html>', headers: { 'x-request-id': '0123456789abcdef' } },
    })
    expect(issue.requestID).toBe('0123456789abcdef')
    expect(issue.message).toContain('系统未提供具体原因')
    expect(issue.message).not.toContain('<html>')
  })

  it('根据稳定错误码指出账号角色异常', () => {
    const issue = studentSubmissionError({ response: { status: 403, data: { error_type: 'user_role_invalid' } } })
    expect(issue.message).toContain('账号的身份配置异常')
  })

  it.each([
    [401, {}, { action: 'login' }],
    [400, { error_type: 'award_already_submitted' }, { action: 'declarations' }],
    [400, { error_type: 'award_proof_unusable' }, { field: 'certImage' }],
    [404, { error_type: 'award_competition_missing' }, { field: 'compID' }],
    [409, { error_type: 'award_submission_changed' }, { action: 'declarations' }],
    [504, {}, { action: 'declarations' }],
  ])('HTTP %s 为学生提供对应的后续操作', (status, data, expected) => {
    expect(studentSubmissionError({ response: { status, data } })).toMatchObject(expected)
  })

  it('请求超时且无响应时提示先查看申报记录', () => {
    const issue = studentSubmissionError({ code: 'ECONNABORTED' })
    expect(issue.action).toBe('declarations')
    expect(issue.message).toContain('暂未确认提交结果')
    expect(issue.requestID).toBe('')
  })
})
