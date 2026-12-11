const ALLOWED_ORIGINS = ['https://x.com', 'https://twitter.com', 'https://mobile.twitter.com']

function googleTranslate(text) {
  const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=zh-CN&dt=t'
  const body = new URLSearchParams({ q: text })
  return fetch(url, { method: 'POST', body })
    .then(res => {
      if (!res.ok) throw new Error('Google Translate failed: ' + res.status)
      return res.json()
    })
    .then(data => {
      if (!data || !Array.isArray(data[0])) {
        throw new Error('Invalid Google Translate response structure')
      }
      return data[0]
        .filter(seg => Array.isArray(seg) && typeof seg[0] === 'string')
        .map(seg => seg[0])
        .join('')
    })
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete') return
  if (!tab.url || !ALLOWED_ORIGINS.some(origin => tab.url.startsWith(origin))) return

  chrome.scripting.executeScript({
    target: { tabId },
    files: ['inject.js'],
  })
})

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type !== 'DEEPL_TRANSLATE' && message.type !== 'DEEPL_USAGE') return false

  chrome.storage.local.get('deeplApiKey', ({ deeplApiKey }) => {
    if (!deeplApiKey) {
      if (message.type === 'DEEPL_TRANSLATE') {
        googleTranslate(message.text)
          .then(text => sendResponse({ ok: true, text }))
          .catch(err => sendResponse({ ok: false, error: err.message }))
      } else {
        sendResponse({ ok: false, error: 'No DeepL API key configured' })
      }
      return
    }

    const cleanKey = deeplApiKey.trim()
    const isFree = cleanKey.endsWith(':fx')
    const domain = isFree ? 'api-free.deepl.com' : 'api.deepl.com'
    const headers = { Authorization: 'DeepL-Auth-Key ' + cleanKey }

    if (message.type === 'DEEPL_USAGE') {
      fetch(`https://${domain}/v2/usage`, { headers })
        .then(res => res.json())
        .then(data => sendResponse({ ok: true, ...data }))
        .catch(err => sendResponse({ ok: false, error: err.message }))
      return
    }

    const body = new URLSearchParams({
      text: message.text,
      target_lang: message.target_lang,
      tag_handling: 'xml',
      ignore_tags: 'br',
    })

    fetch(`https://${domain}/v2/translate`, {
      method: 'POST',
      headers,
      body,
    })
      .then(async res => {
        if (res.status === 456) return googleTranslate(message.text)
        const data = await res.json()
        if (!res.ok) throw new Error(data.message || `DeepL API error: ${res.status}`)
        if (!data.translations || !data.translations[0]) {
          throw new Error('DeepL returned no translations')
        }
        return data.translations[0].text
      })
      .then(text => sendResponse({ ok: true, text }))
      .catch(err => sendResponse({ ok: false, error: err.message }))
  })

  return true // 保持消息通道开放，等待异步响应
})
