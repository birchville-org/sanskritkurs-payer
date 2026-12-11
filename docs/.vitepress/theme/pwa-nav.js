const STORAGE_KEY = 'payer_pwa_nav_stack'

const STANDALONE_QUERIES = [
  '(display-mode: standalone)',
  '(display-mode: fullscreen)',
  '(display-mode: window-controls-overlay)'
]

/**
 * Returns true when running inside an installed standalone PWA window
 * (iOS/iPadOS/macOS Safari Web App or Chromium display-mode standalone/fullscreen/WCO).
 */
export function isPwaStandalone(win = typeof window !== 'undefined' ? window : undefined) {
  if (!win) return false
  if (win.navigator?.standalone === true) return true
  if (typeof win.matchMedia !== 'function') return false
  return STANDALONE_QUERIES.some((q) => {
    try {
      return Boolean(win.matchMedia(q)?.matches)
    } catch {
      return false
    }
  })
}

export { STANDALONE_QUERIES }

function extractSameOriginPath(referrer, origin) {
  if (!referrer || !origin) return null
  try {
    const refUrl = new URL(referrer)
    if (refUrl.origin !== origin) return null
    return refUrl.pathname + refUrl.search + refUrl.hash
  } catch {
    return null
  }
}

/**
 * Tracks intra-app navigation history in sessionStorage as a fallback for browsers
 * without the Navigation API (window.navigation.canGoBack), since VitePress overwrites
 * history.state on route changes.
 */
export function createNavHistoryTracker({
  storage,
  getCurrentUrl,
  getHistoryLength = () => 1,
  getReferrer = () => '',
  origin = '',
  maxEntries = 50
}) {
  let stack = []
  let idx = 0

  function persist() {
    if (!storage) return
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({ stack, idx }))
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }

  function initFallback(cur) {
    const refPath = getHistoryLength() > 1 ? extractSameOriginPath(getReferrer(), origin) : null
    if (refPath && refPath !== cur) {
      stack = [refPath, cur]
      idx = 1
    } else {
      stack = [cur]
      idx = 0
    }
  }

  function init() {
    const cur = getCurrentUrl()
    let restored = false

    if (storage) {
      try {
        const raw = storage.getItem(STORAGE_KEY)
        if (raw) {
          const parsed = JSON.parse(raw)
          if (
            parsed &&
            Array.isArray(parsed.stack) &&
            parsed.stack.length > 0 &&
            Number.isInteger(parsed.idx) &&
            parsed.idx >= 0 &&
            parsed.idx < parsed.stack.length
          ) {
            if (parsed.stack[parsed.idx] === cur) {
              stack = parsed.stack.slice()
              idx = parsed.idx
              restored = true
            } else if (parsed.idx > 0 && parsed.stack[parsed.idx - 1] === cur) {
              stack = parsed.stack.slice()
              idx = parsed.idx - 1
              restored = true
            } else if (parsed.idx < parsed.stack.length - 1 && parsed.stack[parsed.idx + 1] === cur) {
              stack = parsed.stack.slice()
              idx = parsed.idx + 1
              restored = true
            }
          }
        }
      } catch {
        // Corrupted or blocked storage; fall back to fresh initialization
      }
    }

    if (!restored) {
      initFallback(cur)
    }

    persist()
  }

  init()

  function canGoBack() {
    return idx > 0
  }

  function canGoForward() {
    return idx < stack.length - 1
  }

  function recordNavigation(url = getCurrentUrl()) {
    if (url === stack[idx]) return
    stack = stack.slice(0, idx + 1)
    stack.push(url)
    if (stack.length > maxEntries) {
      const excess = stack.length - maxEntries
      stack = stack.slice(excess)
    }
    idx = stack.length - 1
    persist()
  }

  function handlePopState(url = getCurrentUrl()) {
    if (idx > 0 && stack[idx - 1] === url) {
      idx -= 1
    } else if (idx < stack.length - 1 && stack[idx + 1] === url) {
      idx += 1
    } else {
      const found = stack.lastIndexOf(url)
      if (found >= 0) {
        idx = found
      } else {
        idx = Math.max(0, idx - 1)
      }
    }
    persist()
  }

  return {
    canGoBack,
    canGoForward,
    recordNavigation,
    handlePopState
  }
}
