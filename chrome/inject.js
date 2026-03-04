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

  function isArticlePage() {
    const headings = document.querySelectorAll('main[role="main"] h2[role="heading"] span')
    for (const h of headings) {
      const text = h.textContent.trim()
      if (text === 'Article') return true
    }
    return false
  }

  function getTextContent(article) {
    if (isArticlePage()) {
      const readView = document.querySelector('[data-testid="twitterArticleReadView"]')
      if (readView) {
        const titleEl = readView.querySelector('[data-testid="twitter-article-title"] span')
        const bodySpans = readView.querySelectorAll('[data-testid="twitterArticleRichTextView"] span[data-text="true"]')
        const title = titleEl ? titleEl.innerText.trim() : ''
        const body = [...bodySpans].map(s => s.innerText).join('')
        return [title, body].filter(Boolean).join('\n\n')
      }
    }
    // Regular tweet
    const textEl = article.querySelector('[data-testid="tweetText"]')
    return textEl ? textEl.innerText.trim() : ''
  }

  async function translateText(text) {
    const url =
      'https://translate.googleapis.com/translate_a/single' +
      '?client=gtx&sl=auto&tl=' + TARGET_LANG + '&dt=t'
    const body = new URLSearchParams({ q: text })
    const res = await fetch(url, { method: 'POST', body })
    if (!res.ok) throw new Error('Translation request failed')
    const data = await res.json()
    return data[0].map(seg => seg[0]).join('')
  }

  function injectButton(article) {
    if (article.hasAttribute(TRANSLATE_ATTR)) return
    if (!article.isConnected) return

    const grokBtn = article.querySelector('[aria-label="Grok actions"]')
    if (!grokBtn) return

    article.setAttribute(TRANSLATE_ATTR, '1')

    // Clone the Grok button's parent wrapper to inherit native Twitter button styles
    const grokWrapper = grokBtn.parentElement
    const btnWrapper = grokWrapper.cloneNode(true)
    // Replace the cloned button with our translate button
    const clonedBtn = btnWrapper.querySelector('button')
    const btn = document.createElement('button')
    btn.textContent = '译'
    btn.className = 'stx-translate-btn'
    btn.setAttribute('title', 'Translate')
    btnWrapper.replaceChild(btn, clonedBtn)

    // Insert the cloned wrapper right after the Grok wrapper
    grokWrapper.parentElement.insertBefore(btnWrapper, grokWrapper.nextSibling)

    // Side panel floats to the right
    const panel = document.createElement('div')
    panel.className = 'stx-side-panel'

    const resultEl = document.createElement('div')
    resultEl.className = 'stx-translate-result'
    resultEl.style.display = 'none'

    panel.appendChild(resultEl)

    const container = document.querySelector('[data-testid="primaryColumn"]')
    container.appendChild(panel)

    function alignPanel() {
      const containerRect = container.getBoundingClientRect()
      const articleRect = article.getBoundingClientRect()

      const textEl = article.querySelector('[data-testid="tweetText"]')
      const textTop = textEl ? textEl.getBoundingClientRect().top : articleRect.top
      panel.style.top = (textTop - containerRect.top + container.scrollTop) + 'px'

      if (textEl) {
        const cs = window.getComputedStyle(textEl)
        resultEl.style.fontSize = cs.fontSize
        resultEl.style.lineHeight = cs.lineHeight
        resultEl.style.fontFamily = cs.fontFamily
      }

      const gap = 12
      const availableWidth = window.innerWidth - containerRect.right - gap
      const maxWidth = articleRect.width
      const panelWidth = Math.min(availableWidth, maxWidth)
      console.log('[STX] alignPanel', { windowWidth: window.innerWidth, containerRight: containerRect.right, availableWidth, panelWidth })
      if (panelWidth > 60) {
        panel.style.width = panelWidth + 'px'
        panel.style.display = ''
      } else {
        panel.style.display = 'none'
      }
    }
    alignPanel()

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

      const headings = [...document.querySelectorAll('main[role="main"] h2[role="heading"] span')].map(s => s.textContent.trim())
      console.log('[STX] headings', headings, 'isArticlePage', isArticlePage())

      const text = getTextContent(article)
      console.log('[STX] 获取到的内容，长度=' + text.length, text.substring(0, 200))
      if (!text) {
        const testids = [...article.querySelectorAll('[data-testid]')].map(el => el.getAttribute('data-testid'))
        console.log('[STX] 获取文本为空', {
          testids,
          articleInnerText: article.innerText.substring(0, 500)
        })
        return
      }

      loading = true
      btn.textContent = '…'
      btn.disabled = true

      try {
        const translated = await translateText(text)
        resultEl.textContent = translated
        resultEl.style.display = 'block'
        btn.textContent = '✖'
        alignPanel()
      } catch (err) {
        console.error('[STX] 翻译出错: ' + err.message)
        btn.textContent = '✖'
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

  function processTweets() {
    document.querySelectorAll('article[data-testid="tweet"]').forEach(injectButton)
  }

  function processAll() {
    processTweets()
  }

  applyLeftAlign()
  processAll()

  const observer = new MutationObserver(() => {
    applyLeftAlign()
    processAll()
  })
  observer.observe(document.body, { childList: true, subtree: true })
})()
