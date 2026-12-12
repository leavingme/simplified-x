;(function () {
  try {
    if (window.__stxInjected) return
    window.__stxInjected = true

    const b = typeof browser !== 'undefined' ? browser : chrome

    // Inject the width-override script into page context
    const script = document.createElement('script')
    script.src = b.runtime.getURL('script.js')
    if (document.documentElement) {
      document.documentElement.appendChild(script)
    }

    // --- Translate button feature ---

    const translationsByArticle = new Map()
    const TARGET_LANG = 'ZH'
    const TRANSLATE_BTN_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M12.87 15.07l-2.54-2.51.03-.03c1.74-1.94 2.98-4.17 3.71-6.53H17V4h-7V2H8v2H1v2h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z"/></svg>'

    const RESTORE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5 4 10l5 5M4 10h10a5 5 0 1 1 0 10h-3"/></svg>'
    const LEGACY_ARTICLE = '[data-testid="twitterArticleReadView"]'
    const ARTICLE_TITLE = '[data-article-part="title"]'
    const ARTICLE_BODY = '[data-article-part="body"]'
    const ARTICLE_BLOCKS = '[data-article-body-html] :is(p, h2, h3, h4, h5, h6, li:not(:has(p, li)), blockquote:not(:has(p)))'
    const TWEET_TEXT = '[data-testid="tweetText"], div[dir="auto"][lang]'
    const GROK_ACTION = '[aria-label="Grok actions"], [aria-label="Explain this post"], [aria-label="Summarize"]'
    const SHOW_MORE = '[data-testid="tweet-text-show-more-link"], div[dir="auto"][lang] > button.text-brand'
    const RATE_LIMIT_MESSAGE = '翻译服务限流，请稍后重试'

    function isRateLimited(error) {
      return /\b429\b/.test(error.message)
    }

    function getTextWithEmojis(root, omitSelector) {
      const clone = root.cloneNode(true)
      if (omitSelector) clone.querySelectorAll(omitSelector).forEach(node => node.remove())
      clone.querySelectorAll('img[alt]').forEach(img => {
        img.replaceWith(document.createTextNode(img.getAttribute('alt')))
      })
      return clone.innerText
    }

    function encodeText(text) {
      return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    }

    function decodeText(text) {
      return text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    }

    async function translateBlocks(blocks) {
      const segments = []
      const translations = blocks.map(() => [])
      blocks.forEach((block, blockIndex) => {
        const text = getTextWithEmojis(block).trim()
        // Split unusually long paragraphs before encoding so entities stay intact.
        for (const part of text.match(/.{1,500}(?:\s|$)|.{1,500}/gsu) || []) {
          const index = segments.length
          segments.push({ blockIndex, text: `[${index}]${encodeText(part)}` })
        }
      })

      // Keep requests small enough for the existing Google fallback on long articles.
      let start = 0
      while (start < segments.length) {
        let end = start
        let size = 0
        while (end < segments.length && size + segments[end].text.length + 1 <= 3000) {
          size += segments[end].text.length + 1
          end++
        }
        const batch = segments.slice(start, end)
        const text = await translateTextDeepL(batch.map(segment => segment.text).join('\n'))
        const parts = text.split(/\[\s*(\d+)\s*\]/)
        if (parts.length !== 2 * batch.length + 1) throw new Error('Incomplete article translation')
        batch.forEach((segment, index) => {
          if (Number(parts[2 * index + 1]) !== start + index || !parts[2 * index + 2].trim()) {
            throw new Error('Missing translated article segment')
          }
          translations[segment.blockIndex].push(decodeText(parts[2 * index + 2].trim()))
        })
        start = end
      }

      blocks.forEach((block, index) => {
        if (translations[index].length) block.textContent = translations[index].join(' ')
      })
      return segments.length > 0
    }

    async function translateArticleDOM(article, resultEl) {
      const legacy = article.querySelector(LEGACY_ARTICLE)
      if (legacy) {
        const clone = legacy.cloneNode(true)
        const blocks = [...clone.querySelectorAll(
          '[data-testid="twitter-article-title"] span, [data-testid="twitterArticleRichTextView"] [data-block="true"]'
        )]
        if (!await translateBlocks(blocks)) return false
        resultEl.replaceChildren(clone)
        return true
      }

      const title = article.querySelector(ARTICLE_TITLE)?.cloneNode(true)
      const body = article.querySelector(ARTICLE_BODY)?.cloneNode(true)
      if (!title || !body) return false
      const blocks = [title, ...body.querySelectorAll(ARTICLE_BLOCKS)]
      if (blocks.length === 1 || !await translateBlocks(blocks)) return false
      resultEl.replaceChildren(title, body)
      return true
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

    async function translateTweetDOM(article, resultEl) {
      const textEl = article.querySelector(TWEET_TEXT)
      if (!textEl) return false

      const raw = getTextWithEmojis(textEl, SHOW_MORE)
      if (!raw) return false

      const encoded = raw
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br/>')

      const translated = await translateTextDeepL(encoded)
      resultEl.textContent = translated
        .replace(/<br\/>/g, '\n')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
      return true
    }

    function injectButton(article) {
      try {
        if (!article.isConnected) return
        const existing = translationsByArticle.get(article)
        if (existing) {
          // Move the fallback button when X renders the article toolbar later.
          if (existing.isArticle && !existing.action?.isConnected) {
            const action = article.querySelector(GROK_ACTION)
            if (action) {
              action.insertAdjacentElement('beforebegin', existing.btn)
              existing.action = action
            }
          }
          return
        }

        const articleBody = article.querySelector(`${LEGACY_ARTICLE}, ${ARTICLE_BODY}`)
        const tweetText = article.querySelector(TWEET_TEXT)
        const content = articleBody || tweetText
        const container = article.closest('[data-testid="primaryColumn"], main')
        if (!content || !container) return

        const action = article.querySelector(GROK_ACTION)
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.innerHTML = TRANSLATE_BTN_SVG
        btn.className = 'stx-translate-btn'
        btn.setAttribute('aria-label', 'Translate')
        btn.title = 'Translate'
        const title = article.querySelector(ARTICLE_TITLE)
        if (action) {
          action.insertAdjacentElement('beforebegin', btn)
        } else if (title) {
          title.insertAdjacentElement('afterend', btn)
        } else {
          content.insertAdjacentElement('beforebegin', btn)
        }

        const panel = document.createElement('div')
        panel.className = 'stx-side-panel'

        const resultEl = document.createElement('div')
        resultEl.className = 'stx-translate-result'
        resultEl.style.display = 'none'

        panel.appendChild(resultEl)
        container.classList.add('stx-translation-column')
        container.appendChild(panel)

        function alignPanel() {
          try {
            const containerRect = container.getBoundingClientRect()
            const articleRect = article.getBoundingClientRect()

            const topPos = content.getBoundingClientRect().top
            panel.style.top = (topPos - containerRect.top + container.scrollTop) + 'px'

            const textEl = article.querySelector(TWEET_TEXT)
            if (textEl) {
              const cs = window.getComputedStyle(textEl)
              resultEl.style.fontSize = cs.fontSize
              resultEl.style.lineHeight = cs.lineHeight
              resultEl.style.fontFamily = cs.fontFamily + ', "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji", sans-serif'
            }

            const gap = 12
            const availableWidth = window.innerWidth - containerRect.right - gap
            const maxWidth = articleRect.width
            const panelWidth = Math.min(availableWidth, maxWidth)
            const useSidePanel = panelWidth >= 240
            const parent = useSidePanel ? container : article
            if (panel.parentElement !== parent) parent.appendChild(panel)
            panel.classList.toggle('stx-inline-panel', !useSidePanel)
            panel.style.width = useSidePanel ? panelWidth + 'px' : ''
          } catch (e) {
            console.error('[STX] Align panel error:', e)
          }
        }
        alignPanel()

        const ro = new ResizeObserver(alignPanel)
        ro.observe(article)

        let loading = false

        async function doTranslate() {
          if (loading) return
          loading = true
          btn.textContent = '…'
          btn.disabled = true

          try {
            const showMore = article.querySelector(SHOW_MORE)
            if (showMore && !articleBody) {
              showMore.click()
              await new Promise(resolve => setTimeout(resolve, 300))
            }

            const translated = articleBody
              ? await translateArticleDOM(article, resultEl)
              : await translateTweetDOM(article, resultEl)
            if (!translated) throw new Error('No translatable content found')
            resultEl.style.display = 'block'
            btn.title = 'Restore original'
            alignPanel()
          } catch (err) {
            btn.title = err.message
            console.error('[STX] 翻译出错: ' + err.message)
            throw err
          } finally {
            btn.innerHTML = TRANSLATE_BTN_SVG
            loading = false
            btn.disabled = false
            updateFloatPanelState()
          }
        }

        async function doRevert() {
          resultEl.style.display = 'none'
          btn.title = 'Translate'
          updateFloatPanelState()
        }

        btn.addEventListener('click', async (e) => {
          e.stopPropagation()
          if (resultEl.style.display !== 'none') {
            await doRevert()
            return
          }
          try {
            await doTranslate()
          } catch (err) {
            showTranslationStatus(isRateLimited(err) ? RATE_LIMIT_MESSAGE : `翻译失败：${err.message}`)
          }
        })

        translationsByArticle.set(article, {
          btn, panel, ro, alignPanel, doTranslate, doRevert, action, isArticle: !!articleBody,
          isTranslated: () => resultEl.style.display !== 'none',
        })
      } catch (e) {
        console.error('[STX] injectButton error:', e)
      }
    }

    // --- Left-align layout feature ---

    function applyLeftAlign() {
      try {
        const main = document.querySelector('main[role="main"]')
        const container = main?.parentElement?.parentElement
        if (container) {
          container.style.alignItems = 'flex-start'
          container.style.justifyContent = 'flex-start'
        }

        const header = document.querySelector('header[role="banner"]')
        if (header) {
          header.style.flexGrow = '0'
          header.style.marginLeft = '0'
        }

        if (main && main.parentElement) {
          main.parentElement.style.marginLeft = '0'
          main.parentElement.style.marginRight = '0'
        }
      } catch (e) {
        console.error('[STX] applyLeftAlign error:', e)
      }
    }

    // --- Translate All Floating Button feature ---

    let floatPanel
    let floatButton
    let floatStatus
    let statusTimer
    let isBatchTranslating = false

    function showTranslationStatus(message) {
      if (!floatStatus) return
      clearTimeout(statusTimer)
      floatStatus.textContent = message
      statusTimer = setTimeout(() => { floatStatus.textContent = '' }, 4500)
    }

    function updateFloatPanelState() {
      if (!document.body) return
      if (!floatPanel && translationsByArticle.size === 0) return
      if (!floatPanel) {
        floatPanel = document.createElement('div')
        floatPanel.className = 'stx-translate-dock'

        floatButton = document.createElement('button')
        floatButton.type = 'button'
        floatButton.addEventListener('click', handleFloatClick)

        floatStatus = document.createElement('span')
        floatStatus.className = 'stx-translate-dock-status'
        floatStatus.setAttribute('role', 'status')
        floatPanel.append(floatButton, floatStatus)
      }

      const siteDock = document.querySelector('[data-slot="xds-dock"]')
      const parent = siteDock || document.body
      if (floatPanel.parentElement !== parent) parent.prepend(floatPanel)
      floatPanel.hidden = translationsByArticle.size === 0
      if (isBatchTranslating) return

      const restore = [...translationsByArticle.values()].every(entry => entry.isTranslated())
      const label = restore ? '还原整页' : '翻译整页'
      if (floatButton.title === label) return
      floatButton.title = label
      floatButton.setAttribute('aria-label', label)
      floatButton.innerHTML = restore ? RESTORE_ICON : TRANSLATE_BTN_SVG
      floatButton.firstElementChild.setAttribute('aria-hidden', 'true')
    }

    async function handleFloatClick() {
      if (isBatchTranslating) return
      clearTimeout(statusTimer)
      const entries = [...translationsByArticle.values()]
      const untranslated = entries.filter(entry => !entry.isTranslated())
      if (untranslated.length === 0) {
        entries.forEach(entry => entry.doRevert())
        floatStatus.textContent = ''
        return
      }

      isBatchTranslating = true
      floatButton.disabled = true
      floatButton.setAttribute('aria-busy', 'true')
      floatStatus.textContent = '翻译中'
      let next = 0
      let failed = 0
      let rateLimited = false

      async function translateNext() {
        while (next < untranslated.length && !rateLimited) {
          const entry = untranslated[next++]
          try {
            await entry.doTranslate()
          } catch (err) {
            failed++
            rateLimited ||= isRateLimited(err)
          }
        }
      }

      try {
        await Promise.all([translateNext(), translateNext()])
        if (rateLimited) {
          showTranslationStatus(RATE_LIMIT_MESSAGE)
        } else if (failed) {
          showTranslationStatus(`${failed} 项翻译失败`)
        } else {
          floatStatus.textContent = ''
        }
      } finally {
        isBatchTranslating = false
        floatButton.disabled = false
        floatButton.removeAttribute('aria-busy')
        updateFloatPanelState()
      }
    }

    let mutationPending = false
    const initialPath = window.location.pathname
    let reloadingPost = false

    function reloadFailedPostNavigation() {
      const { pathname } = window.location
      if (reloadingPost || pathname === initialPath || !/^\/(?:[\w]+\/status|i\/web\/status)\/\d+\/?$/.test(pathname)) {
        return
      }

      const errorHeading = Array.from(document.querySelectorAll('main [role="alert"] h2')).find(heading =>
        heading.getClientRects().length &&
        heading.textContent.trim() === 'Something went wrong' &&
        heading.closest('[role="alert"]').innerText.includes('Try reloading. If the problem persists, please try again later.')
      )
      if (!errorHeading) return

      // A fresh document starts at this path, so a failed reload cannot loop.
      reloadingPost = true
      window.location.reload()
      errorHeading.closest('[role="alert"]').style.visibility = 'hidden'
    }

    function processAll() {
      for (const [article, { btn, panel, ro }] of translationsByArticle) {
        if (article.isConnected && btn.isConnected && panel.isConnected) continue
        btn.remove()
        panel.remove()
        ro.disconnect()
        translationsByArticle.delete(article)
      }
      document.querySelectorAll('article').forEach(injectButton)
      updateFloatPanelState()
    }

    function scheduleMutationHandler() {
      if (mutationPending) return
      mutationPending = true
      requestAnimationFrame(() => {
        mutationPending = false
        try {
          applyLeftAlign()
          processAll()
        } catch (e) {
          console.error('[STX] Observer callback error:', e)
        }
      })
    }

    // 初始化运行
    applyLeftAlign()
    processAll()

    window.addEventListener('resize', () => {
      for (const { alignPanel } of translationsByArticle.values()) alignPanel()
    })

    if (document.body) {
      const observer = new MutationObserver(() => {
        reloadFailedPostNavigation()
        if (!reloadingPost) scheduleMutationHandler()
      })
      observer.observe(document.body, { childList: true, subtree: true })
    }
  } catch (e) {
    console.error('[STX] Global IIFE error:', e)
  }
})()
