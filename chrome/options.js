const input = document.getElementById('deeplKey')
const saveBtn = document.getElementById('save')
const usageBtn = document.getElementById('usage')
const status = document.getElementById('status')

chrome.storage.local.get('deeplApiKey', ({ deeplApiKey }) => {
  if (deeplApiKey) input.value = deeplApiKey
})

saveBtn.addEventListener('click', () => {
  const key = input.value.trim()
  chrome.storage.local.set({ deeplApiKey: key }, () => {
    status.textContent = '已保存'
    status.className = 'ok'
    setTimeout(() => { status.textContent = ''; status.className = '' }, 2000)
  })
})

usageBtn.addEventListener('click', () => {
  status.textContent = '查询中...'
  status.className = ''
  chrome.runtime.sendMessage({ type: 'DEEPL_USAGE' }, response => {
    if (!response || !response.ok) {
      status.textContent = response?.error ?? '查询失败'
      status.className = 'err'
      return
    }
    const { character_count, character_limit } = response
    const pct = character_limit > 0 ? ((character_count / character_limit) * 100).toFixed(1) : '?'
    status.textContent = `已用 ${character_count.toLocaleString()} / ${character_limit.toLocaleString()} 字符（${pct}%）`
    status.className = ''
  })
})
