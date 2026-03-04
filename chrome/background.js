const ALLOWED_ORIGINS = ['https://x.com', 'https://twitter.com', 'https://mobile.twitter.com']

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete') return
  if (!tab.url || !ALLOWED_ORIGINS.some(origin => tab.url.startsWith(origin))) return

  chrome.scripting.executeScript({
    target: { tabId },
    files: ['inject.js'],
  })
})
