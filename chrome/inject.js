;(function () {
  if (window.__stxInjected) return
  window.__stxInjected = true

  const b = typeof browser !== 'undefined' ? browser : chrome

  // Inject the width-override script into page context
  const script = document.createElement('script')
  script.src = b.runtime.getURL('script.js')
  document.documentElement.appendChild(script)

  // --- Translate button feature ---

  const TRANSLATE_ATTR = 'data-translate-injected'
  const TARGET_LANG = 'zh-CN'

  function getTweetText(article) {
    const textEl = article.querySelector('[data-testid="tweetText"]')
    return textEl ? textEl.innerText.trim() : ''
  }

  async function translateText(text) {
    const url =
      'https://translate.googleapis.com/translate_a/single' +
      '?client=gtx&sl=auto&tl=' + TARGET_LANG +
      '&dt=t&q=' + encodeURIComponent(text)
    const res = await fetch(url)
    if (!res.ok) throw new Error('Translation request failed')
    const data = await res.json()
    return data[0].map(seg => seg[0]).join('')
  }

  // Find the nearest ancestor that acts as the tweet row container
  // (the element whose width spans the full feed column)
  function getTweetContainer(article) {
    // Walk up until we find an element wider than the article itself,
    // which is the cell/row wrapper Twitter uses
    let el = article.parentElement
    while (el && el !== document.body) {
      if (el.offsetWidth > article.offsetWidth) return el
      el = el.parentElement
    }
    return article.parentElement
  }

  function injectButton(article) {
    if (article.hasAttribute(TRANSLATE_ATTR)) return

    const grokBtn = article.querySelector('[aria-label="Grok actions"]')
    if (!grokBtn) return

    article.setAttribute(TRANSLATE_ATTR, '1')

    const btn = document.createElement('button')
    btn.textContent = '译'
    btn.className = 'stx-translate-btn'
    btn.setAttribute('title', 'Translate tweet')

    // Insert translate button right after the Grok button
    grokBtn.parentElement.insertBefore(btn, grokBtn.nextSibling)

    // Side panel (result only) floats to the right of the tweet
    const panel = document.createElement('div')
    panel.className = 'stx-side-panel'

    const resultEl = document.createElement('div')
    resultEl.className = 'stx-translate-result'
    resultEl.style.display = 'none'

    panel.appendChild(resultEl)

    // Attach panel to the tweet container so absolute positioning works
    const container = getTweetContainer(article)
    container.style.position = 'relative'
    container.appendChild(panel)

    // Align panel vertically with the tweet text and fill available right-side space
    function alignPanel() {
      const containerRect = container.getBoundingClientRect()
      const articleRect = article.getBoundingClientRect()

      // Panel top: align with the tweet text element so result text matches tweet text
      const textEl = article.querySelector('[data-testid="tweetText"]')
      const textTop = textEl ? textEl.getBoundingClientRect().top : articleRect.top
      panel.style.top = (textTop - containerRect.top) + 'px'

      // Sync font-size and line-height from tweet text
      if (textEl) {
        const cs = window.getComputedStyle(textEl)
        resultEl.style.fontSize = cs.fontSize
        resultEl.style.lineHeight = cs.lineHeight
        resultEl.style.fontFamily = cs.fontFamily
      }

      // Width: fill available space but cap at article width
      const gap = 12
      const availableWidth = window.innerWidth - articleRect.right - gap
      const maxWidth = articleRect.width
      const panelWidth = Math.min(availableWidth, maxWidth)
      if (panelWidth > 60) {
        panel.style.width = panelWidth + 'px'
        panel.style.display = ''
      } else {
        panel.style.display = 'none'
      }
    }
    alignPanel()

    // Re-align when tweet height changes (e.g. media loads)
    const ro = new ResizeObserver(alignPanel)
    ro.observe(article)

    let loading = false

    btn.addEventListener('click', async (e) => {
      e.stopPropagation()

      if (resultEl.style.display !== 'none') {
        resultEl.style.display = 'none'
        btn.textContent = '译'
        return
      }

      if (loading) return

      // Expand "Show more" if present, then wait for DOM to update
      const showMore = article.querySelector('[data-testid="tweet-text-show-more-link"]')
      if (showMore) {
        showMore.click()
        await new Promise(resolve => setTimeout(resolve, 300))
      }

      const text = getTweetText(article)
      if (!text) return

      loading = true
      btn.textContent = '…'
      btn.disabled = true

      try {
        const translated = await translateText(text)
        resultEl.textContent = translated
        resultEl.style.display = 'block'
        btn.textContent = '×'
        alignPanel()
      } catch {
        btn.textContent = '✕'
        setTimeout(() => { btn.textContent = '译' }, 2000)
      } finally {
        loading = false
        btn.disabled = false
      }
    })
  }

  // --- Left-align layout feature ---

  function applyLeftAlign() {
    // Force outermost flex container to left-align
    // Walk up from main to find the flex row wrapper that centers the layout
    const main = document.querySelector('main[role="main"]')
    const container = main?.parentElement?.parentElement
    if (container) {
      container.style.alignItems = 'flex-start'
      container.style.justifyContent = 'flex-start'
    }

    // Remove flex-grow on header so it doesn't push content to center
    const header = document.querySelector('header[role="banner"]')
    if (header) {
      header.style.flexGrow = '0'
      header.style.marginLeft = '0'
    }

    // Remove auto margins on main's parent
    if (main && main.parentElement) {
      main.parentElement.style.marginLeft = '0'
      main.parentElement.style.marginRight = '0'
    }
  }

  function processArticles() {
    document.querySelectorAll('article[data-testid="tweet"]').forEach(injectButton)
  }

  applyLeftAlign()
  processArticles()

  const observer = new MutationObserver(() => {
    applyLeftAlign()
    processArticles()
  })
  observer.observe(document.body, { childList: true, subtree: true })
})()
