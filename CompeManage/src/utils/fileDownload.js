import { getRequestToken, isCurrentRequestSession } from '@/utils/sessionCredentials'
import { ElMessage } from 'element-plus'

async function responseError(response, contentType) {
  const data = /\bjson\b/i.test(contentType) ? await response.json().catch(() => null) : null
  const status = response.ok && typeof data?.code === 'number' ? data.code : response.status
  const text = data?.message || data?.msg
  const detail = typeof text === 'string' ? text.trim() : ''
  let message = '未能获取附件，请从原页面重试。'
  if (status === 401) message = '登录已失效，请重新登录后再打开附件。'
  else if (status === 403) message = '当前无法访问此附件，请确认访问权限或联系管理员。'
  else if (status === 404 || status === 410) message = detail || '附件不存在或已失效，请联系上传者核实。'
  else if (status === 400) message = detail || '附件链接无效，请从原页面重新打开。'
  else if (status === 408 || status === 504) message = '获取附件超时，请稍后重试。'
  else if (status >= 500) message = '附件服务暂不可用，请稍后重试。'

  const header = response.headers?.get('X-Request-ID')
  const requestID = typeof header === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(header) ? header : ''
  return Object.assign(new Error(message), { status, requestID })
}

function attachmentName(disposition, fallbackName) {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1]?.trim()
  if (encoded) {
    try {
      return decodeURIComponent(encoded.replace(/\+/g, ' '))
    } catch {
      // An invalid encoded name must not prevent the attachment from opening.
    }
  }
  const plain = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(disposition)
  return plain?.[1] || plain?.[2]?.trim() || fallbackName || '附件'
}

export async function downloadFile(url, preview = true, fallbackName = '') {
  let target
  try {
    if (!url) throw new Error('缺少附件地址')
    target = new URL(url, window.location.href)
    if (target.protocol !== 'https:' && target.protocol !== 'http:') throw new Error('附件协议无效')
  } catch {
    throw new Error('附件链接无效，请从原页面重新打开。')
  }

  // Reserve a preview window during the click. If blocked, download the file instead.
  const previewWindow = preview ? window.open('', '_blank') : null
  if (previewWindow) previewWindow.opener = null
  let opened = false
  let blobUrl
  try {
    const token = target.origin === window.location.origin ? getRequestToken() : null
    let response
    try {
      response = await fetch(target.href, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
    } catch (cause) {
      throw new Error('网络连接失败，未能获取附件。请检查网络后重试。', { cause })
    }
    const disposition = response.headers?.get('Content-Disposition') || ''
    const contentType = response.headers?.get('Content-Type') || ''
    if (!response.ok || (!disposition && /\bjson\b|\btext\/html\b/i.test(contentType))) {
      throw await responseError(response, contentType)
    }
    const includedHeader = response.headers?.get('X-Attachment-Included')
    const skippedHeader = response.headers?.get('X-Attachment-Skipped')

    const blob = await response.blob().catch(cause => {
      throw new Error('附件未能接收完整，请重新打开。', { cause })
    })
    if (token !== null && !isCurrentRequestSession(token)) {
      throw new DOMException('登录会话已变更', 'AbortError')
    }
    blobUrl = URL.createObjectURL(blob)
    if (previewWindow && !previewWindow.closed && /^(image\/|application\/pdf)/i.test(blob.type)) {
      previewWindow.location.href = blobUrl
      opened = true
    } else {
      const link = document.createElement('a')
      link.href = blobUrl
      link.download = attachmentName(disposition, fallbackName)
      document.body.appendChild(link)
      try { link.click() } finally { link.remove() }
    }
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000)
    return {
      included: includedHeader === null ? null : Number(includedHeader),
      skipped: skippedHeader === null ? 0 : Number(skippedHeader),
    }
  } catch (error) {
    if (blobUrl) URL.revokeObjectURL(blobUrl)
    throw error
  } finally {
    if (!opened && !previewWindow?.closed) previewWindow?.close()
  }
}

export async function openAttachment(...args) {
  try {
    await downloadFile(...args)
  } catch (error) {
    const message = error?.message || '未能获取附件，请重试。'
    ElMessage.warning(error?.requestID ? `${message} 问题编号 ${error.requestID}` : message)
  }
}
