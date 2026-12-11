<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vitepress'
import { ACTIVE_LOCALES } from '../../languages.mjs'
import { isPwaStandalone, STANDALONE_QUERIES, createNavHistoryTracker } from '../pwa-nav.js'

const BACK_LABELS = {
  de: 'Zurück zur letzten Seite',
  en: 'Back to previous page'
}

const FORWARD_LABELS = {
  de: 'Vorwärts zur nächsten Seite',
  en: 'Forward to next page'
}

const route = useRoute()
const isPwa = ref(false)
const canGoBack = ref(false)
const canGoForward = ref(false)

const currentLocale = computed(() => {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  const rawPath = route.path || '/'
  const cleanPath = base && rawPath.startsWith(base) ? (rawPath.slice(base.length) || '/') : rawPath
  const seg = cleanPath.split('/').filter(Boolean)[0] || ''
  return ACTIVE_LOCALES.includes(seg) ? seg : 'de'
})

const backLabel = computed(() => BACK_LABELS[currentLocale.value] || BACK_LABELS.de)
const forwardLabel = computed(() => FORWARD_LABELS[currentLocale.value] || FORWARD_LABELS.de)

let tracker = null
let cleanups = []

function getCurrentUrl() {
  return window.location.pathname + window.location.search + window.location.hash
}

function syncFromNavigationApi() {
  if (window.navigation && typeof window.navigation.canGoBack === 'boolean') {
    canGoBack.value = window.navigation.canGoBack
    canGoForward.value = Boolean(window.navigation.canGoForward)
  }
}

function syncFromTracker(isPop = false) {
  if (!tracker) return
  if (isPop) {
    tracker.handlePopState(getCurrentUrl())
  } else {
    tracker.recordNavigation(getCurrentUrl())
  }
  canGoBack.value = tracker.canGoBack()
  canGoForward.value = tracker.canGoForward()
}

function updateDisplayMode() {
  isPwa.value = isPwaStandalone(window)
}

function goBack() {
  if (!canGoBack.value || typeof window === 'undefined') return
  window.history.back()
}

function goForward() {
  if (!canGoForward.value || typeof window === 'undefined') return
  window.history.forward()
}

onMounted(() => {
  updateDisplayMode()

  if (typeof window.matchMedia === 'function') {
    for (const query of STANDALONE_QUERIES) {
      const mq = window.matchMedia(query)
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', updateDisplayMode)
        cleanups.push(() => mq.removeEventListener('change', updateDisplayMode))
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(updateDisplayMode)
        cleanups.push(() => mq.removeListener(updateDisplayMode))
      }
    }
  }

  if (window.navigation && typeof window.navigation.canGoBack === 'boolean') {
    syncFromNavigationApi()
    window.navigation.addEventListener('currententrychange', syncFromNavigationApi)
    cleanups.push(() => {
      window.navigation.removeEventListener('currententrychange', syncFromNavigationApi)
    })
  } else {
    tracker = createNavHistoryTracker({
      storage: window.sessionStorage,
      getCurrentUrl,
      getHistoryLength: () => window.history.length,
      getReferrer: () => document.referrer,
      origin: window.location.origin
    })
    canGoBack.value = tracker.canGoBack()
    canGoForward.value = tracker.canGoForward()

    const onPopState = () => syncFromTracker(true)
    const onHashChange = () => syncFromTracker(false)

    window.addEventListener('popstate', onPopState)
    window.addEventListener('hashchange', onHashChange)
    cleanups.push(() => {
      window.removeEventListener('popstate', onPopState)
      window.removeEventListener('hashchange', onHashChange)
    })
  }
})

watch(
  () => route.path,
  () => {
    if (typeof window === 'undefined') return
    if (window.navigation && typeof window.navigation.canGoBack === 'boolean') {
      syncFromNavigationApi()
    } else if (tracker) {
      syncFromTracker(false)
    }
  }
)

onUnmounted(() => {
  for (const cleanup of cleanups) {
    try {
      cleanup()
    } catch {
      // Ignore cleanup errors
    }
  }
  cleanups = []
})
</script>

<template>
  <div v-if="isPwa" class="payer-pwa-nav">
    <button
      type="button"
      class="payer-pwa-btn"
      :disabled="!canGoBack"
      :aria-label="backLabel"
      :title="backLabel"
      @click="goBack"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M19 12H5" />
        <path d="m12 19-7-7 7-7" />
      </svg>
    </button>
    <button
      type="button"
      class="payer-pwa-btn"
      :disabled="!canGoForward"
      :aria-label="forwardLabel"
      :title="forwardLabel"
      @click="goForward"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M5 12h14" />
        <path d="m12 5 7 7-7 7" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.payer-pwa-nav {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.payer-pwa-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--vp-c-text-2);
  cursor: pointer;
  flex-shrink: 0;
  transition: color 0.25s, background-color 0.25s, opacity 0.2s;
}

.payer-pwa-btn:hover:not(:disabled) {
  color: var(--vp-c-text-1);
  background-color: var(--vp-c-bg-soft);
}

.payer-pwa-btn:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}

.payer-pwa-btn:disabled {
  opacity: 0.35;
  cursor: default;
  pointer-events: none;
}

@media (min-width: 768px) {
  .payer-pwa-nav {
    margin-left: 12px;
  }
}

@media (min-width: 960px) {
  .payer-pwa-nav {
    margin-left: 16px;
  }
}

@media print {
  .payer-pwa-nav {
    display: none;
  }
}

:global(html.is-embedded) .payer-pwa-nav {
  display: none;
}
</style>
