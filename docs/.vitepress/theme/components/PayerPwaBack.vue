<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vitepress'
import { ACTIVE_LOCALES } from '../../languages.mjs'
import { isPwaStandalone, STANDALONE_QUERIES, createNavHistoryTracker } from '../pwa-nav.js'

const LABELS = {
  de: 'Zurück zur letzten Seite',
  en: 'Back to previous page',
  fr: 'Retour à la page précédente',
  it: 'Torna alla pagina precedente',
  rm: 'Enavos a la pagina precedenta',
  es: 'Volver a la página anterior',
  el: 'Επιστροφή στην προηγούμενη σελίδα',
  hi: 'पिछले पृष्ठ पर वापस जाएँ',
  ta: 'முந்தைய பக்கத்திற்குத் திரும்பு',
  te: 'మునుపటి పేజీకి తిరిగి వెళ్ళండి',
  ar: 'العودة إلى الصفحة السابقة',
  he: 'חזרה לעמוד הקודם',
  ru: 'Назад на предыдущую страницу',
  uk: 'Назад на попередню сторінку',
  cs: 'Zpět na předchozí stránku',
  'zh-CN': '返回上一页',
  zh: '返回上一頁',
  id: 'Kembali ke halaman sebelumnya'
}

const RTL_LOCALES = new Set(['ar', 'he'])

const route = useRoute()
const isPwa = ref(false)
const canGoBack = ref(false)

const currentLocale = computed(() => {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  const rawPath = route.path || '/'
  const cleanPath = base && rawPath.startsWith(base) ? (rawPath.slice(base.length) || '/') : rawPath
  const seg = cleanPath.split('/').filter(Boolean)[0] || ''
  return ACTIVE_LOCALES.includes(seg) ? seg : 'de'
})

const label = computed(() => LABELS[currentLocale.value] || LABELS.de)
const isRtl = computed(() => RTL_LOCALES.has(currentLocale.value))

let tracker = null
let cleanups = []

function getCurrentUrl() {
  return window.location.pathname + window.location.search + window.location.hash
}

function syncFromNavigationApi() {
  if (window.navigation && typeof window.navigation.canGoBack === 'boolean') {
    canGoBack.value = window.navigation.canGoBack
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
}

function updateDisplayMode() {
  isPwa.value = isPwaStandalone(window)
}

function goBack() {
  if (!canGoBack.value || typeof window === 'undefined') return
  window.history.back()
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
  <button
    v-if="isPwa"
    type="button"
    class="payer-pwa-back"
    :class="{ 'is-rtl': isRtl }"
    :disabled="!canGoBack"
    :aria-label="label"
    :title="label"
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
</template>

<style scoped>
.payer-pwa-back {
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

.payer-pwa-back:hover:not(:disabled) {
  color: var(--vp-c-text-1);
  background-color: var(--vp-c-bg-soft);
}

.payer-pwa-back:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}

.payer-pwa-back:disabled {
  opacity: 0.35;
  cursor: default;
  pointer-events: none;
}

.payer-pwa-back.is-rtl svg {
  transform: scaleX(-1);
}

@media (min-width: 768px) {
  .payer-pwa-back {
    margin-left: 12px;
  }
}

@media (min-width: 960px) {
  .payer-pwa-back {
    margin-left: 16px;
  }
}

@media (max-width: 767px) {
  .payer-pwa-back {
    width: 40px;
    height: 40px;
  }
}

@media print {
  .payer-pwa-back {
    display: none;
  }
}

:global(html.is-embedded) .payer-pwa-back {
  display: none;
}
</style>
