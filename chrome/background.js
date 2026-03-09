const ALLOWED_ORIGINS = ['https://x.com', 'https://twitter.com', 'https://mobile.twitter.com']

function googleTranslate(text) {
  const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=zh-CN&dt=t'
  const body = new URLSearchParams({ q: text })
  return fetch(url, { method: 'POST', body })
    .then(res => res.json())
    .then(data => data[0].map(seg => seg[0]).join(''))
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

    const headers = { Authorization: 'DeepL-Auth-Key ' + deeplApiKey }

    if (message.type === 'DEEPL_USAGE') {
      fetch('https://api-free.deepl.com/v2/usage', { headers })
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

    fetch('https://api-free.deepl.com/v2/translate', {
      method: 'POST',
      headers,
      body,
    })
      .then(res => {
        if (res.status === 456) return googleTranslate(message.text)
        return res.json().then(data => data.translations[0].text)
      })
      .then(text => sendResponse({ ok: true, text }))
      .catch(err => sendResponse({ ok: false, error: err.message }))
  })

  return true // 保持消息通道开放，等待异步响应
})
