let readActiveToken = () => localStorage.getItem('token') || ''

export function setSessionTokenSource(readToken) {
  readActiveToken = readToken
}

export function hasStoredSession(token) {
  return token === (localStorage.getItem('token') || '')
}

export function checkSessionStorage() {
  if (hasStoredSession(readActiveToken())) return true
  window.dispatchEvent(new Event('auth-session-replaced'))
  return false
}

export function getRequestToken() {
  if (!checkSessionStorage()) throw new DOMException('登录会话已变更', 'AbortError')
  return readActiveToken()
}

export function isCurrentRequestSession(token) {
  return token === readActiveToken() && hasStoredSession(token)
}
