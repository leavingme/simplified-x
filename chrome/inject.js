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
  const TARGET_LANG = 'ZH'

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

  // --- Article DOM-clone translation (Plan B) ---

  function getArticleBlocks() {
    const readView = document.querySelector('[data-testid="twitterArticleReadView"]')
    if (!readView) return null
    const titleEl = readView.querySelector('[data-testid="twitter-article-title"] span')
    const bodyBlocks = [
      ...readView.querySelectorAll('[data-testid="twitterArticleRichTextView"] [data-block="true"]')
    ]
    return { titleEl, bodyBlocks }
  }

  async function translateArticleDOM(resultEl) {
    const { titleEl, bodyBlocks } = getArticleBlocks()

    // Collect one text string per block (title + body blocks)
    const segments = []
    if (titleEl) segments.push(titleEl.innerText.trim())
    bodyBlocks.forEach(block => {
      const leaves = [...block.querySelectorAll('span[data-text="true"]')]
      segments.push(leaves.map(s => s.innerText).join(''))
    })

    if (!segments.length) return false

    // Translate all segments in one request, each prefixed with index marker
    const joined = segments.map((s, i) => `[${i}]${s}`).join('\n')
    const translated = await translateTextDeepL(joined)
    // Split by index markers, result[0] is empty string before [0]
    const rawParts = translated.split(/\[(\d+)\]/)
    // rawParts = ['', '0', 'translation0', '', '1', 'translation1', ...]
    const parts = {}
    for (let i = 1; i < rawParts.length; i += 2) {
      parts[parseInt(rawParts[i])] = (rawParts[i + 1] ?? '').trim()
    }

    // Clone the readView and replace text in each leaf node
    const readView = document.querySelector('[data-testid="twitterArticleReadView"]')
    const cloned = readView.cloneNode(true)

    // Replace title
    if (titleEl) {
      const clonedTitle = cloned.querySelector('[data-testid="twitter-article-title"] span')
      if (clonedTitle) clonedTitle.textContent = parts[0] ?? ''
    }

    // Replace each block's leaf nodes
    const clonedBlocks = [
      ...cloned.querySelectorAll('[data-testid="twitterArticleRichTextView"] [data-block="true"]')
    ]
    clonedBlocks.forEach((block, i) => {
      const leaves = [...block.querySelectorAll('span[data-text="true"]')]
      if (!leaves.length) return
      const partIdx = titleEl ? i + 1 : i
      leaves[0].textContent = parts[partIdx] ?? ''
      for (let j = 1; j < leaves.length; j++) leaves[j].textContent = ''
    })

    resultEl.textContent = ''
    resultEl.appendChild(cloned)
    return true
  }

  async function translateText(text) {
    const url =
      'https://translate.googleapis.com/translate_a/single' +
      '?client=gtx&sl=auto&tl=zh-CN&dt=t'
    const body = new URLSearchParams({ q: text })
    const res = await fetch(url, { method: 'POST', body })
    if (!res.ok) throw new Error('Translation request failed')
    const data = await res.json()
    return data[0].map(seg => seg[0]).join('')
  }

  async function translateTextDeepL(text) {
    return new Promise((resolve, reject) => {
      b.runtime.sendMessage(
        { type: 'DEEPL_TRANSLATE', text, target_lang: TARGET_LANG },
        response => {
          if (!response || !response.ok) reject(new Error(response?.error ?? 'DeepL failed'))
          else resolve(response.text)
        }
      )
    })
  }

  function renderTranslation(resultEl, translated) {
    resultEl.textContent = ''
    const paragraphs = translated.split(/\n+/).filter(p => p.trim())
    if (paragraphs.length <= 1) {
      resultEl.textContent = translated
    } else {
      paragraphs.forEach(p => {
        const el = document.createElement('p')
        el.textContent = p
        resultEl.appendChild(el)
      })
    }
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

      let topEl = article.querySelector('[data-testid="twitterArticleReadView"]')
        || article.querySelector('[data-testid="tweetText"]')
      const topPos = topEl ? topEl.getBoundingClientRect().top : articleRect.top
      panel.style.top = (topPos - containerRect.top + container.scrollTop) + 'px'

      const textEl = article.querySelector('[data-testid="tweetText"]')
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

      loading = true
      btn.textContent = '…'
      btn.disabled = true

      try {
        if (isArticlePage()) {
          await translateArticleDOM(resultEl)
        } else {
          const text = getTextContent(article)
          if (!text) {
            loading = false
            btn.disabled = false
            btn.textContent = '译'
            return
          }
          const translated = await translateText(text)
          renderTranslation(resultEl, translated)
        }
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
