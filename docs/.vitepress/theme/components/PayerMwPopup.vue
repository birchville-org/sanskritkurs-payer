<script setup>
import { ref, reactive, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useRoute, withBase } from 'vitepress'
import { ACTIVE_LOCALES } from '../../languages.mjs'
import {
  COLOGNE_DICTS,
  buildCologneApiUrl,
  isCologneNotFoundHtml,
  normalizeMwQuery,
  resolveDictionaryLinksFromTemplates,
  suggestMwStems,
  transformQueryScript
} from '../mw-lookup.js'
import {
  dictSettingsVersion,
  getDictionaryLinkTemplates,
  getEnabledInlineDicts,
  saveEnabledInlineDicts
} from '../dict-settings.js'

const MAX_CACHE_ENTRIES = 100
const ENTRY_CACHE = new Map()

const TEXTS = {
  de: {
    badge: 'Sanskrit-Wörterbücher',
    pillPrefix: 'Wörterbücher',
    pillTitle: 'In Sanskrit-Wörterbüchern nachschlagen (Alt+M)',
    closeLabel: 'Popup schliessen',
    closeTitle: 'Schliessen (Esc)',
    settingsTitle: 'Wörterbuch-Quellen konfigurieren',
    searchPlaceholder: 'Devanāgarī, IAST oder HK (z. B. धर्म, dharma, nArAyaNa)…',
    searchBtn: 'Nachschlagen',
    translitGroupAria: 'Schriftumwandlung für das Suchfeld',
    translitIastDevaTitle: 'IAST ⇄ Devanāgarī umwandeln (⌥⌘D / Ctrl+Alt+D)',
    translitHkDevaTitle: 'Harvard-Kyoto ⇄ Devanāgarī umwandeln (⌥⌘H / Ctrl+Alt+H)',
    translitToIastTitle: 'Eingabe nach IAST umwandeln',
    loading: 'Lade Wörterbucheintrag …',
    notFound: 'Kein direkter Treffer für dieses Stichwort.',
    rateLimit:
      'Abfrage-Limit bei sanskrit-lexicon.uni-koeln.de (HTTP 403). Bitte Direktlink nutzen oder kurz warten.',
    offline:
      'Offline — zwischengespeicherte Einträge bleiben sichtbar; neue Abfragen benötigen eine Internetverbindung.',
    networkError: 'Eintrag konnte nicht direkt geladen werden',
    openFullEntry: 'Volltext ↗',
    openSearchMask: 'Suchmaske ↗',
    stemsLabel: 'Mögliche Grundformen (anklicken):',
    portalsLabel: 'Weitere Portale:',
    copiedHint: (w) => `„${w}“ in Zwischenablage kopiert`,
    staticLinkTitle: (w) => `Öffnet Startseite und kopiert „${w}“ in die Zwischenablage`,
    statusHit: 'Treffer',
    statusMiss: 'Kein Treffer',
    statusError: 'Fehler',
    statusLoading: 'Lädt…',
    invalidInput: 'Bitte ein gültiges Sanskritwort (Devanāgarī, IAST oder HK) eingeben.'
  },
  en: {
    badge: 'Sanskrit Dictionaries',
    pillPrefix: 'Dictionaries',
    pillTitle: 'Look up in Sanskrit dictionaries (Alt+M)',
    closeLabel: 'Close popup',
    closeTitle: 'Close (Esc)',
    settingsTitle: 'Configure dictionary sources',
    searchPlaceholder: 'Devanāgarī, IAST, or HK (e.g. धर्म, dharma, nArAyaNa)…',
    searchBtn: 'Look up',
    translitGroupAria: 'Script conversion for search input',
    translitIastDevaTitle: 'Convert IAST ⇄ Devanāgarī (⌥⌘D / Ctrl+Alt+D)',
    translitHkDevaTitle: 'Convert Harvard-Kyoto ⇄ Devanāgarī (⌥⌘H / Ctrl+Alt+H)',
    translitToIastTitle: 'Convert input to IAST',
    loading: 'Loading dictionary entry …',
    notFound: 'No direct match found for this headword.',
    rateLimit:
      'Rate limit reached at sanskrit-lexicon.uni-koeln.de (HTTP 403). Open the direct link or wait a moment.',
    offline: 'Offline — cached entries remain visible; new lookups require an internet connection.',
    networkError: 'Could not load entry directly',
    openFullEntry: 'Full entry ↗',
    openSearchMask: 'Search form ↗',
    stemsLabel: 'Possible base stems (click to look up):',
    portalsLabel: 'Other portals:',
    copiedHint: (w) => `"${w}" copied to clipboard`,
    staticLinkTitle: (w) => `Opens home page and copies "${w}" to clipboard`,
    statusHit: 'Found',
    statusMiss: 'Not found',
    statusError: 'Error',
    statusLoading: 'Loading…',
    invalidInput: 'Please enter a valid Sanskrit word (Devanāgarī, IAST, or HK).'
  }
}

const ALLOWED_TAGS = new Set([
  'DIV', 'H1', 'H2', 'H3', 'P', 'TABLE', 'TBODY', 'THEAD', 'TR', 'TD', 'TH',
  'SPAN', 'I', 'B', 'STRONG', 'EM', 'BR', 'A', 'SUP', 'SUB', 'UL', 'OL', 'LI'
])

const route = useRoute()
const currentLocale = computed(() => {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  const rawPath = route.path || '/'
  const cleanPath = base && rawPath.startsWith(base) ? rawPath.slice(base.length) || '/' : rawPath
  const seg = cleanPath.split('/').filter(Boolean)[0] || ''
  return ACTIVE_LOCALES.includes(seg) ? seg : 'de'
})

const t = computed(() => (currentLocale.value === 'en' ? TEXTS.en : TEXTS.de))
const settingsUrl = computed(() =>
  withBase(currentLocale.value === 'en' ? '/en/settings#dictionaries' : '/settings#dictionaries')
)

const dialogRef = ref(null)
const pillRef = ref(null)
const searchInputRef = ref(null)
const supportsPopover = ref(false)
const pendingQuery = ref(null)
const pillCoords = ref({ left: 16, top: 16 })

const activeQuery = ref(null)
const searchInput = ref('')
const inputError = ref('')
const copiedNotice = ref('')
const enabledDictCodes = ref(['mw', 'pw'])
const dictResults = reactive({})

let selectionTimer = null
let copyTimer = null
let activeAbortController = null
let currentLookupSeq = 0

const activeDictSpecs = computed(() =>
  COLOGNE_DICTS.filter((spec) => enabledDictCodes.value.includes(spec.code))
)

const externalPortalLinks = computed(() => {
  void dictSettingsVersion.value
  if (!activeQuery.value) return []
  const templates = getDictionaryLinkTemplates(currentLocale.value)
  return resolveDictionaryLinksFromTemplates(templates, {
    query: activeQuery.value.key,
    native: activeQuery.value.deva,
    translit: activeQuery.value.iast,
    hk: activeQuery.value.hk,
    slp1: activeQuery.value.slp1
  })
})

const stemSuggestions = computed(() => {
  if (!activeQuery.value) return []
  const specs = activeDictSpecs.value
  const anyLoading = specs.some((spec) => dictResults[spec.code]?.status === 'loading')
  if (anyLoading) return []
  const anyNotFound = specs.some((spec) => dictResults[spec.code]?.status === 'not_found')
  if (!anyNotFound) return []
  return suggestMwStems(activeQuery.value.iast)
})

function setCacheEntry(cacheKey, value) {
  if (ENTRY_CACHE.has(cacheKey)) {
    ENTRY_CACHE.delete(cacheKey)
  } else if (ENTRY_CACHE.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ENTRY_CACHE.keys().next().value
    if (oldestKey !== undefined) {
      ENTRY_CACHE.delete(oldestKey)
    }
  }
  ENTRY_CACHE.set(cacheKey, value)
}

function sanitizeAndBuildDom(sourceNode, targetDoc) {
  if (sourceNode.nodeType === Node.TEXT_NODE) {
    return targetDoc.createTextNode(sourceNode.textContent)
  }
  if (sourceNode.nodeType !== Node.ELEMENT_NODE) {
    return null
  }

  const tag = sourceNode.tagName.toUpperCase()
  if (tag === 'LISTINFO' || tag === 'SCRIPT' || tag === 'STYLE') {
    return null
  }

  const el = ALLOWED_TAGS.has(tag)
    ? targetDoc.createElement(tag.toLowerCase())
    : targetDoc.createElement('span')

  if (sourceNode.className) {
    el.className = sourceNode.className
  }

  const titleAttr = sourceNode.getAttribute('title')
  if (titleAttr) {
    el.setAttribute('title', titleAttr)
    el.classList.add('mw-abbr-tooltip')
  }

  const styleAttr = (sourceNode.getAttribute('style') || '').toLowerCase()
  if (styleAttr.includes('#8080ff') || /color:\s*blue\b/.test(styleAttr)) {
    el.classList.add('mw-lit-ref')
  } else if (styleAttr.includes('brown')) {
    el.classList.add('mw-botanical')
  } else if (styleAttr.includes('rgb(160,160,160)')) {
    el.classList.add('mw-muted')
  } else if (/color:\s*red\b/.test(styleAttr)) {
    el.classList.add('mw-sup-note')
  }
  if (/font-weight:\s*bold\b/.test(styleAttr)) {
    el.classList.add('mw-bold')
  }
  if (tag === 'DIV' && styleAttr.includes('padding-left')) {
    el.classList.add('mw-sense')
  }
  if (styleAttr.includes('letter-spacing')) {
    el.classList.add('mw-proper-name')
  }

  if (tag === 'A') {
    let href = sourceNode.getAttribute('href') || ''
    if (href.startsWith('//')) {
      href = 'https:' + href
    } else if (href.startsWith('/')) {
      href = 'https://www.sanskrit-lexicon.uni-koeln.de' + href
    }
    if (href.startsWith('https://') || href.startsWith('http://')) {
      el.setAttribute('href', href)
      el.setAttribute('target', '_blank')
      el.setAttribute('rel', 'noopener noreferrer')
    }
  }

  for (const child of sourceNode.childNodes) {
    const safeChild = sanitizeAndBuildDom(child, targetDoc)
    if (safeChild) {
      el.appendChild(safeChild)
    }
  }

  return el
}

function mountSanitizedEntry(code, el, entry) {
  if (!el) return
  if (!entry || entry.status !== 'hit' || !entry.html) {
    if (el.childNodes.length > 0) {
      el.replaceChildren()
    }
    delete el.dataset.renderedKey
    return
  }
  if (el.dataset.renderedKey === entry.renderToken) return

  const parser = new DOMParser()
  const doc = parser.parseFromString(entry.html, 'text/html')
  const root = doc.getElementById('CologneBasic') || doc.body
  const firstH1 = root.querySelector('h1')
  if (firstH1) {
    firstH1.remove()
  }

  const fragment = document.createDocumentFragment()
  for (const child of root.childNodes) {
    const safeNode = sanitizeAndBuildDom(child, document)
    if (safeNode) {
      fragment.appendChild(safeNode)
    }
  }

  el.replaceChildren(fragment)
  el.dataset.renderedKey = entry.renderToken
}

async function fetchDictionaries(codes, parsed, resetBatch = true) {
  const seq = resetBatch ? ++currentLookupSeq : currentLookupSeq
  if (resetBatch && activeAbortController) {
    activeAbortController.abort()
    activeAbortController = null
  }
  if (!activeAbortController || activeAbortController.signal.aborted) {
    activeAbortController = new AbortController()
  }
  const controller = activeAbortController

  const uncachedCodes = []
  for (const code of codes) {
    const cacheKey = `${code}:${parsed.slp1}`
    const cached = ENTRY_CACHE.get(cacheKey)
    if (cached) {
      dictResults[code] = {
        status: cached.status,
        html: cached.html || '',
        errorMsg: '',
        url: cached.url,
        renderToken: cached.status === 'hit' ? cacheKey : ''
      }
    } else {
      const apiUrl = buildCologneApiUrl(code, parsed.slp1, 'roman')
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        dictResults[code] = {
          status: 'offline',
          html: '',
          errorMsg: '',
          url: apiUrl,
          renderToken: ''
        }
      } else {
        dictResults[code] = {
          status: 'loading',
          html: '',
          errorMsg: '',
          url: apiUrl,
          renderToken: ''
        }
        uncachedCodes.push(code)
      }
    }
  }

  if (uncachedCodes.length === 0) return

  await Promise.allSettled(
    uncachedCodes.map(async (code) => {
      const cacheKey = `${code}:${parsed.slp1}`
      const apiUrl = buildCologneApiUrl(code, parsed.slp1, 'roman')
      try {
        const resp = await fetch(apiUrl, { signal: controller.signal })
        if (seq !== currentLookupSeq || activeQuery.value?.slp1 !== parsed.slp1) return

        if (!resp.ok) {
          dictResults[code] = {
            status: resp.status === 403 ? 'rate_limit' : 'error',
            html: '',
            errorMsg: `HTTP ${resp.status}`,
            url: apiUrl,
            renderToken: ''
          }
          return
        }

        const htmlText = await resp.text()
        if (seq !== currentLookupSeq || activeQuery.value?.slp1 !== parsed.slp1) return

        if (isCologneNotFoundHtml(htmlText)) {
          setCacheEntry(cacheKey, { status: 'not_found', url: apiUrl })
          dictResults[code] = {
            status: 'not_found',
            html: '',
            errorMsg: '',
            url: apiUrl,
            renderToken: ''
          }
        } else {
          setCacheEntry(cacheKey, { status: 'hit', html: htmlText, url: apiUrl })
          dictResults[code] = {
            status: 'hit',
            html: htmlText,
            errorMsg: '',
            url: apiUrl,
            renderToken: cacheKey
          }
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return
        if (seq !== currentLookupSeq || activeQuery.value?.slp1 !== parsed.slp1) return
        dictResults[code] = {
          status: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error',
          html: '',
          errorMsg: err?.message || 'Error',
          url: apiUrl,
          renderToken: ''
        }
      }
    })
  )
}

function openLookup(parsed) {
  if (!parsed) return
  hidePill()
  inputError.value = ''
  activeQuery.value = parsed
  searchInput.value = parsed.display
  for (const key of Object.keys(dictResults)) {
    delete dictResults[key]
  }

  const dialog = dialogRef.value
  if (dialog && !dialog.open) {
    dialog.showModal()
  }

  fetchDictionaries(enabledDictCodes.value, parsed, true)
}

function submitSearch() {
  const parsed = normalizeMwQuery(searchInput.value, { allowMultiWord: false, detectHk: true })
  if (!parsed) {
    inputError.value = t.value.invalidInput
    return
  }
  openLookup(parsed)
}

async function applySearchTransform(mode) {
  inputError.value = ''
  const full = searchInput.value
  if (!full.trim()) {
    searchInputRef.value?.focus()
    return
  }

  const inputEl = searchInputRef.value
  const selStart = inputEl?.selectionStart ?? null
  const selEnd = inputEl?.selectionEnd ?? null
  const hasSelection = selStart !== null && selEnd !== null && selStart !== selEnd
  const slice = hasSelection ? full.slice(selStart, selEnd) : full
  const converted = transformQueryScript(slice, mode)

  if (hasSelection) {
    searchInput.value = full.slice(0, selStart) + converted + full.slice(selEnd)
    const nextEnd = selStart + converted.length
    await nextTick()
    if (searchInputRef.value) {
      searchInputRef.value.focus()
      try {
        searchInputRef.value.setSelectionRange(selStart, nextEnd)
      } catch {
        // Ignore selection errors on unsupported inputs
      }
    }
  } else {
    searchInput.value = converted
    await nextTick()
    if (searchInputRef.value) {
      searchInputRef.value.focus()
      const endPos = converted.length
      try {
        searchInputRef.value.setSelectionRange(endPos, endPos)
      } catch {
        // Ignore selection errors on unsupported inputs
      }
    }
  }
}

function onSearchInputKeydown(e) {
  if (!e.altKey || !(e.metaKey || e.ctrlKey)) return
  if (e.code === 'KeyD') {
    e.preventDefault()
    applySearchTransform('iast-deva')
  } else if (e.code === 'KeyH') {
    e.preventDefault()
    applySearchTransform('hk-deva')
  }
}

function lookupStem(stem) {
  const nextRaw = activeQuery.value?.script === 'deva' ? stem.deva : stem.iast
  const parsed = normalizeMwQuery(nextRaw, { allowMultiWord: false })
  if (parsed) {
    openLookup(parsed)
  }
}

function toggleDialogDict(code) {
  const current = new Set(enabledDictCodes.value)
  if (current.has(code)) {
    if (current.size <= 1) return
    current.delete(code)
    enabledDictCodes.value = saveEnabledInlineDicts(
      COLOGNE_DICTS.map((d) => d.code).filter((c) => current.has(c))
    )
    return
  }

  current.add(code)
  enabledDictCodes.value = saveEnabledInlineDicts(
    COLOGNE_DICTS.map((d) => d.code).filter((c) => current.has(c))
  )
  if (activeQuery.value) {
    fetchDictionaries([code], activeQuery.value, false)
  }
}

function clearCopiedNotice() {
  if (copyTimer) {
    clearTimeout(copyTimer)
    copyTimer = null
  }
  copiedNotice.value = ''
}

function handlePortalClick(portal) {
  if (!portal?.isStatic || !activeQuery.value?.iast) return
  const word = activeQuery.value.iast
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(word).catch(() => {})
  }
  clearCopiedNotice()
  copiedNotice.value = t.value.copiedHint(word)
  copyTimer = setTimeout(() => {
    copiedNotice.value = ''
    copyTimer = null
  }, 2500)
}

function handleDialogClose() {
  activeAbortController?.abort()
  clearCopiedNotice()
}

function closeDialog() {
  const dialog = dialogRef.value
  if (dialog && dialog.open) {
    dialog.close()
  }
}

function getCardActionHref(spec, entry) {
  if (entry && entry.status === 'hit' && entry.url) {
    return entry.url
  }
  return spec.searchMaskUrl
}

function getCardActionLabel(entry) {
  return entry && entry.status === 'hit' ? t.value.openFullEntry : t.value.openSearchMask
}

function getCardStatusText(entry) {
  if (!entry || entry.status === 'loading') return t.value.statusLoading
  if (entry.status === 'hit') return t.value.statusHit
  if (entry.status === 'not_found') return t.value.statusMiss
  return t.value.statusError
}

function hidePill() {
  if (selectionTimer) {
    clearTimeout(selectionTimer)
    selectionTimer = null
  }
  pendingQuery.value = null
  const el = pillRef.value
  if (el && supportsPopover.value) {
    try {
      if (el.matches(':popover-open')) {
        el.hidePopover()
      }
    } catch {
      // Ignore disconnected popover state
    }
  }
}

async function showAndPositionPill(parsed, selectionRect) {
  pendingQuery.value = parsed
  await nextTick()
  const el = pillRef.value
  if (!el || !pendingQuery.value) return

  if (supportsPopover.value) {
    try {
      if (!el.matches(':popover-open')) {
        el.showPopover()
      }
    } catch {
      // Fallback safely without crashing if browser rejects popover state
    }
  }

  const pillWidth = el.offsetWidth || 180
  const pillHeight = el.offsetHeight || 36
  const vw = window.innerWidth
  const vh = window.innerHeight
  const margin = 12

  let left = selectionRect.left + selectionRect.width / 2 - pillWidth / 2
  left = Math.max(margin, Math.min(left, vw - pillWidth - margin))

  // Place below the selection by default so browser/extension toolbars above the text do not overlap
  const belowTop = selectionRect.bottom + 10
  let top = belowTop
  if (belowTop + pillHeight > vh - margin) {
    top = Math.max(58, selectionRect.top - pillHeight - 56)
  }

  pillCoords.value = { left: Math.round(left), top: Math.round(top) }
}

function evaluateSelection() {
  if (typeof window === 'undefined') return
  if (dialogRef.value?.open) {
    hidePill()
    return
  }

  const sel = window.getSelection()
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
    hidePill()
    return
  }

  const rawText = sel.toString()
  if (!rawText || !rawText.trim()) {
    hidePill()
    return
  }

  const range = sel.getRangeAt(0)
  const container = range.commonAncestorContainer
  const targetEl = container.nodeType === Node.TEXT_NODE ? container.parentElement : container
  if (!targetEl || typeof targetEl.closest !== 'function') {
    hidePill()
    return
  }

  if (!targetEl.closest('.vp-doc')) {
    hidePill()
    return
  }

  if (targetEl.closest('.payer-mw-dialog, pre, input, textarea, select, button, .payer-mw-pill-wrap')) {
    hidePill()
    return
  }

  const parsed = normalizeMwQuery(rawText, { allowMultiWord: false })
  if (!parsed) {
    hidePill()
    return
  }

  const rect = range.getBoundingClientRect()
  if (!rect || (rect.width === 0 && rect.height === 0)) {
    hidePill()
    return
  }

  showAndPositionPill(parsed, rect)
}

function scheduleSelectionEvaluation() {
  if (selectionTimer) {
    clearTimeout(selectionTimer)
  }
  selectionTimer = setTimeout(() => {
    selectionTimer = null
    evaluateSelection()
  }, 140)
}

function lookupFromSelection() {
  if (!pendingQuery.value) return
  openLookup(pendingQuery.value)
}

function handleDocumentClick(e) {
  if (!e.isTrusted) return
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return

  const link = e.target.closest('a[href*="sanskrit-lexicon.uni-koeln.de"]')
  if (link && !link.closest('.payer-mw-dialog')) {
    e.preventDefault()
    e.stopPropagation()

    let candidate = link.textContent ? link.textContent.trim() : ''
    try {
      const u = new URL(link.href)
      const k = u.searchParams.get('key')
      if (k) candidate = k
    } catch {
      // Fall back to anchor text
    }

    const parsed = normalizeMwQuery(candidate, { allowMultiWord: true })
    if (parsed) {
      openLookup(parsed)
    } else {
      window.open(link.href, '_blank', 'noopener,noreferrer')
    }
    return
  }

  if (pendingQuery.value && !e.target.closest('.payer-mw-pill-wrap')) {
    const sel = window.getSelection()
    if (!sel || sel.isCollapsed) {
      hidePill()
    }
  }
}

function handleDocumentScroll(e) {
  if (dialogRef.value?.open) return
  if (e.target === document || e.target === document.documentElement || e.target === document.body) {
    hidePill()
  }
}

function handleKeydown(e) {
  if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyM') {
    if (pendingQuery.value && !dialogRef.value?.open) {
      e.preventDefault()
      lookupFromSelection()
    }
    return
  }

  if (e.key === 'Escape' && pendingQuery.value && !dialogRef.value?.open) {
    hidePill()
  }
}

watch(dictSettingsVersion, () => {
  const prev = new Set(enabledDictCodes.value)
  const next = getEnabledInlineDicts()
  enabledDictCodes.value = next
  const added = next.filter((code) => !prev.has(code))
  if (added.length > 0 && dialogRef.value?.open && activeQuery.value) {
    fetchDictionaries(added, activeQuery.value, false)
  }
})

watch(
  () => route.path,
  () => {
    hidePill()
    closeDialog()
  }
)

onMounted(() => {
  supportsPopover.value = typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype
  enabledDictCodes.value = getEnabledInlineDicts()

  window.addEventListener('click', handleDocumentClick, true)
  window.addEventListener('mouseup', scheduleSelectionEvaluation, { passive: true })
  window.addEventListener('keyup', scheduleSelectionEvaluation, { passive: true })
  document.addEventListener('selectionchange', scheduleSelectionEvaluation)
  window.addEventListener('scroll', handleDocumentScroll, { passive: true, capture: true })
  window.addEventListener('keydown', handleKeydown)

  const dialog = dialogRef.value
  // Fallback for browsers without native <dialog closedby="any"> support (e.g. Safari)
  if (dialog && !('closedBy' in HTMLDialogElement.prototype)) {
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return
      const rect = dialog.getBoundingClientRect()
      const isDialogContent =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width
      if (isDialogContent) return
      dialog.close()
    })
  }
})

onUnmounted(() => {
  hidePill()
  clearCopiedNotice()
  activeAbortController?.abort()
  window.removeEventListener('click', handleDocumentClick, true)
  window.removeEventListener('mouseup', scheduleSelectionEvaluation)
  window.removeEventListener('keyup', scheduleSelectionEvaluation)
  document.removeEventListener('selectionchange', scheduleSelectionEvaluation)
  window.removeEventListener('scroll', handleDocumentScroll, { capture: true })
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div
    ref="pillRef"
    class="payer-mw-pill-wrap"
    :class="{ 'is-visible': Boolean(pendingQuery) }"
    :popover="supportsPopover ? 'manual' : undefined"
    :style="{ left: `${pillCoords.left}px`, top: `${pillCoords.top}px` }"
  >
    <button
      v-if="pendingQuery"
      type="button"
      class="payer-mw-pill"
      :title="t.pillTitle"
      @pointerdown.prevent
      @mousedown.prevent
      @click="lookupFromSelection"
    >
      <span class="payer-mw-pill-badge">{{ t.pillPrefix }}</span>
      <span class="payer-mw-pill-word">{{ pendingQuery.display }}</span>
    </button>
  </div>

  <dialog
    ref="dialogRef"
    class="payer-mw-dialog"
    closedby="any"
    aria-labelledby="payer-mw-dialog-title"
    @close="handleDialogClose"
  >
    <div class="payer-mw-frame-header">
      <div class="payer-mw-title-row">
        <div class="payer-mw-title-group">
          <span class="payer-mw-badge">{{ t.badge }}</span>
          <h2 id="payer-mw-dialog-title" class="payer-mw-title">
            {{ activeQuery ? activeQuery.display : 'Monier-Williams' }}
          </h2>
          <span v-if="activeQuery" class="payer-mw-translit-strip">
            <span class="payer-mw-deva-tag">{{ activeQuery.deva }}</span>
            <span>·</span>
            <span>{{ activeQuery.iast }}</span>
            <span>·</span>
            <code>SLP1: {{ activeQuery.slp1 }}</code>
          </span>
        </div>

        <div class="payer-mw-head-actions">
          <a
            :href="settingsUrl"
            class="payer-mw-icon-btn"
            :title="t.settingsTitle"
            :aria-label="t.settingsTitle"
            @click="closeDialog"
          >
            ⚙
          </a>
          <form method="dialog" class="payer-mw-close-form">
            <button
              type="submit"
              class="payer-mw-close-btn"
              :aria-label="t.closeLabel"
              :title="t.closeTitle"
              autofocus
            >
              ✕
            </button>
          </form>
        </div>
      </div>

      <form class="payer-mw-search-form" @submit.prevent="submitSearch">
        <input
          ref="searchInputRef"
          v-model="searchInput"
          type="search"
          class="payer-mw-search-input"
          :placeholder="t.searchPlaceholder"
          :aria-label="t.searchPlaceholder"
          @keydown="onSearchInputKeydown"
        />
        <button type="submit" class="payer-mw-search-btn">
          {{ t.searchBtn }}
        </button>
      </form>
      <div class="payer-mw-translit-bar" role="group" :aria-label="t.translitGroupAria">
        <button
          type="button"
          class="payer-mw-translit-btn"
          :title="t.translitIastDevaTitle"
          @mousedown.prevent
          @click="applySearchTransform('iast-deva')"
        >
          <span>IAST ⇄ देव</span>
          <span class="payer-mw-translit-kbd">⌥⌘D</span>
        </button>
        <button
          type="button"
          class="payer-mw-translit-btn"
          :title="t.translitHkDevaTitle"
          @mousedown.prevent
          @click="applySearchTransform('hk-deva')"
        >
          <span>HK ⇄ देव</span>
          <span class="payer-mw-translit-kbd">⌥⌘H</span>
        </button>
        <button
          type="button"
          class="payer-mw-translit-btn"
          :title="t.translitToIastTitle"
          @mousedown.prevent
          @click="applySearchTransform('to-iast')"
        >
          <span>HK → IAST</span>
        </button>
      </div>
      <div v-if="inputError" class="payer-mw-input-error">{{ inputError }}</div>

      <div class="payer-mw-dict-chips">
        <button
          v-for="spec in COLOGNE_DICTS"
          :key="spec.code"
          type="button"
          class="payer-mw-dict-chip"
          :class="{
            'is-active': enabledDictCodes.includes(spec.code),
            'is-hit': enabledDictCodes.includes(spec.code) && dictResults[spec.code]?.status === 'hit',
            'is-miss': enabledDictCodes.includes(spec.code) && dictResults[spec.code]?.status === 'not_found'
          }"
          :title="currentLocale === 'en' ? spec.labelEn : spec.labelDe"
          :aria-pressed="enabledDictCodes.includes(spec.code)"
          @click="toggleDialogDict(spec.code)"
        >
          <span>{{ spec.shortLabel }}</span>
        </button>
      </div>
    </div>

    <div class="payer-mw-body">
      <div class="payer-mw-cards">
        <section v-for="spec in activeDictSpecs" :key="spec.code" class="payer-mw-card">
          <div class="payer-mw-card-head">
            <div class="payer-mw-card-title">
              <span class="payer-mw-card-badge">{{ spec.shortLabel }}</span>
              <span class="payer-mw-card-name">
                {{ currentLocale === 'en' ? spec.labelEn : spec.labelDe }}
              </span>
            </div>
            <div class="payer-mw-card-meta">
              <span
                class="payer-mw-card-status"
                :class="`status-${dictResults[spec.code]?.status || 'idle'}`"
              >
                {{ getCardStatusText(dictResults[spec.code]) }}
              </span>
              <a
                :href="getCardActionHref(spec, dictResults[spec.code])"
                target="_blank"
                rel="noopener noreferrer"
                class="payer-mw-card-ext"
              >
                {{ getCardActionLabel(dictResults[spec.code]) }}
              </a>
            </div>
          </div>

          <div
            v-if="!dictResults[spec.code] || dictResults[spec.code].status === 'loading'"
            class="payer-mw-status"
          >
            {{ t.loading }}
          </div>
          <div
            v-else-if="dictResults[spec.code].status === 'not_found'"
            class="payer-mw-miss"
          >
            {{ t.notFound }}
          </div>
          <div
            v-else-if="dictResults[spec.code].status === 'rate_limit'"
            class="payer-mw-error"
          >
            {{ t.rateLimit }}
          </div>
          <div
            v-else-if="dictResults[spec.code].status === 'offline'"
            class="payer-mw-error"
          >
            {{ t.offline }}
          </div>
          <div
            v-else-if="dictResults[spec.code].status === 'error'"
            class="payer-mw-error"
          >
            {{ t.networkError }} ({{ dictResults[spec.code].errorMsg }}).
          </div>

          <div
            v-show="dictResults[spec.code]?.status === 'hit'"
            :ref="(el) => mountSanitizedEntry(spec.code, el, dictResults[spec.code])"
            class="payer-mw-content"
          ></div>
        </section>
      </div>

      <div v-if="stemSuggestions.length > 0" class="payer-mw-stems">
        <span class="payer-mw-stems-label">{{ t.stemsLabel }}</span>
        <div class="payer-mw-stems-list">
          <button
            v-for="stem in stemSuggestions"
            :key="stem.iast"
            type="button"
            class="payer-mw-stem-chip"
            @click="lookupStem(stem)"
          >
            <span class="payer-mw-stem-deva">{{ stem.deva }}</span>
            <span>·</span>
            <span>{{ stem.iast }}</span>
          </button>
        </div>
      </div>
    </div>

    <div v-if="externalPortalLinks.length > 0" class="payer-mw-footer">
      <span class="payer-mw-portals-label">{{ t.portalsLabel }}</span>
      <div class="payer-mw-portals-list">
        <a
          v-for="portal in externalPortalLinks"
          :key="portal.id"
          :href="portal.url"
          target="_blank"
          rel="noopener"
          referrerpolicy="origin"
          :title="portal.isStatic && activeQuery ? t.staticLinkTitle(activeQuery.iast) : undefined"
          class="payer-mw-portal-link"
          @click="handlePortalClick(portal)"
        >
          {{ portal.label }}
        </a>
      </div>
      <span v-if="copiedNotice" class="payer-mw-copied-badge" role="status">{{ copiedNotice }}</span>
    </div>
  </dialog>
</template>

<style>
.payer-mw-pill-wrap {
  position: fixed;
  inset: auto;
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
  overflow: visible;
  z-index: 60;
}

.payer-mw-pill-wrap:not([popover]) {
  display: none;
}

.payer-mw-pill-wrap:not([popover]).is-visible {
  display: block;
}

.payer-mw-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.38rem 0.72rem;
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  border-radius: 999px;
  background-color: var(--vp-c-bg-soft, #f1eee7);
  color: var(--vp-c-text-1, #03192e);
  box-shadow: 0 10px 26px rgba(3, 25, 46, 0.24);
  cursor: pointer;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  font-size: 0.8125rem;
  line-height: 1.2;
  transition: transform 0.12s, border-color 0.15s;
}

.payer-mw-pill:hover {
  transform: translateY(-1px);
  border-color: var(--vp-c-brand-1, #b45309);
}

.payer-mw-pill-badge {
  font-weight: 700;
  font-size: 0.7rem;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  padding: 0.1rem 0.38rem;
  border-radius: 999px;
  background: rgba(180, 83, 9, 0.14);
  color: #b45309;
}

.dark .payer-mw-pill-badge {
  background: rgba(234, 179, 8, 0.16);
  color: #eab308;
}

.payer-mw-pill-word {
  font-family: var(--vp-font-family-base, 'Newsreader', 'STIX Two Text', serif);
  font-weight: 600;
  max-width: 14rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (pointer: coarse) {
  .payer-mw-pill-wrap {
    left: 50% !important;
    top: auto !important;
    bottom: calc(1rem + env(safe-area-inset-bottom, 0px)) !important;
    transform: translateX(-50%);
  }

  .payer-mw-pill {
    padding: 0.5rem 0.95rem;
    font-size: 0.875rem;
  }
}

dialog.payer-mw-dialog {
  width: min(880px, 94vw);
  min-width: min(560px, 94vw);
  max-width: min(920px, 94vw);
  height: fit-content;
  max-height: 86vh;
  margin: auto;
  padding: 0;
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  border-radius: 10px;
  background-color: var(--vp-c-bg, #fcf9f2);
  color: var(--vp-c-text-1, #03192e);
  box-shadow: 0 22px 54px rgba(3, 25, 46, 0.38);
  font-family: var(--vp-font-family-base, 'Newsreader', 'STIX Two Text', Georgia, serif);
}

dialog.payer-mw-dialog[open] {
  display: flex;
  flex-direction: column;
}

dialog.payer-mw-dialog:modal {
  overscroll-behavior: contain;
}

dialog.payer-mw-dialog::backdrop {
  overflow: hidden;
  overscroll-behavior: contain;
  background-color: rgba(3, 25, 46, 0.52);
  backdrop-filter: blur(3px);
}

.payer-mw-frame-header {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  padding: 0.8rem 1rem;
  background-color: var(--vp-c-bg-soft, #f1eee7);
  border-bottom: 1px solid var(--vp-c-divider, #d8d2c6);
  border-radius: 10px 10px 0 0;
  flex-shrink: 0;
}

.payer-mw-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.payer-mw-title-group {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0.5rem;
  min-width: 0;
}

.payer-mw-badge {
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  padding: 0.14rem 0.45rem;
  border-radius: 4px;
  background-color: rgba(180, 83, 9, 0.14);
  color: #b45309;
  align-self: center;
}

.dark .payer-mw-badge {
  background-color: rgba(234, 179, 8, 0.16);
  color: #eab308;
}

.payer-mw-title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.25;
  color: var(--vp-c-text-1, #03192e);
}

.payer-mw-translit-strip {
  display: inline-flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0.35rem;
  font-size: 0.84rem;
  color: var(--vp-c-text-2, #1e2d37);
}

.payer-mw-translit-strip code {
  font-family: var(--vp-font-family-mono, ui-monospace, monospace);
  font-size: 0.75rem;
  padding: 0.05rem 0.3rem;
  border-radius: 4px;
  background: var(--vp-c-bg, #fcf9f2);
  border: 1px solid var(--vp-c-divider, #d8d2c6);
}

.payer-mw-head-actions {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex-shrink: 0;
}

.payer-mw-close-form {
  margin: 0;
}

.payer-mw-icon-btn,
.payer-mw-close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.9rem;
  height: 1.9rem;
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  border-radius: 6px;
  background-color: var(--vp-c-bg, #fcf9f2);
  color: var(--vp-c-text-2, #1e2d37);
  font-size: 0.95rem;
  line-height: 1;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s, border-color 0.15s;
}

.payer-mw-icon-btn:hover,
.payer-mw-close-btn:hover {
  background-color: #b45309;
  border-color: #b45309;
  color: #ffffff;
}

.dark .payer-mw-icon-btn:hover,
.dark .payer-mw-close-btn:hover {
  background-color: #eab308;
  border-color: #eab308;
  color: #0a1628;
}

.payer-mw-search-form {
  display: flex;
  gap: 0.45rem;
}

.payer-mw-search-input {
  flex: 1;
  min-width: 0;
  padding: 0.38rem 0.65rem;
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  border-radius: 6px;
  background-color: var(--vp-c-bg, #fcf9f2);
  color: var(--vp-c-text-1, #03192e);
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  font-size: 0.875rem;
}

.payer-mw-search-input:focus {
  outline: 2px solid rgba(180, 83, 9, 0.35);
  outline-offset: 1px;
}

.payer-mw-search-btn {
  padding: 0.38rem 0.85rem;
  border: none;
  border-radius: 6px;
  background-color: var(--vp-c-brand-1, #03192e);
  color: #ffffff;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  flex-shrink: 0;
}

.dark .payer-mw-search-btn {
  background-color: #eab308;
  color: #0a1628;
}

.payer-mw-translit-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
}

.payer-mw-translit-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.18rem 0.5rem;
  border-radius: 5px;
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  background: var(--vp-c-bg, #fcf9f2);
  color: var(--vp-c-text-2, #1e2d37);
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  font-size: 0.74rem;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s;
}

.payer-mw-translit-btn:hover {
  border-color: #b45309;
  color: #b45309;
}

.dark .payer-mw-translit-btn:hover {
  border-color: #eab308;
  color: #eab308;
}

.payer-mw-translit-kbd {
  font-family: var(--vp-font-family-mono, ui-monospace, monospace);
  font-size: 0.68rem;
  opacity: 0.72;
}

.payer-mw-input-error {
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  color: #e11d48;
}

.payer-mw-dict-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.payer-mw-dict-chip {
  font-family: var(--vp-font-family-mono, ui-monospace, monospace);
  font-size: 0.72rem;
  font-weight: 600;
  padding: 0.16rem 0.5rem;
  border-radius: 999px;
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  background: var(--vp-c-bg, #fcf9f2);
  color: var(--vp-c-text-2, #1e2d37);
  cursor: pointer;
  transition: all 0.15s;
}

.payer-mw-dict-chip.is-active {
  border-color: #b45309;
  background: rgba(180, 83, 9, 0.12);
  color: #b45309;
}

.dark .payer-mw-dict-chip.is-active {
  border-color: #eab308;
  background: rgba(234, 179, 8, 0.16);
  color: #eab308;
}

.payer-mw-dict-chip.is-miss {
  opacity: 0.72;
}

.payer-mw-body {
  padding: 0.9rem 1.05rem;
  overflow-y: auto;
  flex: 1;
  min-height: 0;
  font-size: 0.98rem;
  line-height: 1.62;
}

.payer-mw-cards {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.payer-mw-card {
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  border-radius: 8px;
  background-color: var(--vp-c-bg, #fcf9f2);
  overflow: hidden;
}

.payer-mw-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  background-color: var(--vp-c-bg-soft, #f1eee7);
  border-bottom: 1px solid var(--vp-c-divider, #d8d2c6);
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
}

.payer-mw-card-title {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}

.payer-mw-card-badge {
  font-family: var(--vp-font-family-mono, ui-monospace, monospace);
  font-size: 0.7rem;
  font-weight: 700;
  padding: 0.08rem 0.36rem;
  border-radius: 4px;
  background: rgba(180, 83, 9, 0.14);
  color: #b45309;
}

.dark .payer-mw-card-badge {
  background: rgba(234, 179, 8, 0.16);
  color: #eab308;
}

.payer-mw-card-name {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--vp-c-text-1, #03192e);
}

.payer-mw-card-meta {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  font-size: 0.75rem;
}

.payer-mw-card-status {
  padding: 0.08rem 0.4rem;
  border-radius: 999px;
  font-weight: 500;
  background: var(--vp-c-bg, #fcf9f2);
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  color: var(--vp-c-text-2, #1e2d37);
}

.payer-mw-card-status.status-hit {
  color: #047857;
  border-color: rgba(16, 185, 129, 0.4);
}

.dark .payer-mw-card-status.status-hit {
  color: #6ee7b7;
}

.payer-mw-card-status.status-rate_limit,
.payer-mw-card-status.status-offline,
.payer-mw-card-status.status-error {
  color: #be123c;
  border-color: rgba(225, 29, 72, 0.4);
}

.dark .payer-mw-card-status.status-rate_limit,
.dark .payer-mw-card-status.status-offline,
.dark .payer-mw-card-status.status-error {
  color: #fda4af;
}

.payer-mw-card-ext {
  color: #b45309;
  font-weight: 600;
  text-decoration: none;
}

.dark .payer-mw-card-ext {
  color: #eab308;
}

.payer-mw-card-ext:hover {
  text-decoration: underline;
}

.payer-mw-status,
.payer-mw-miss {
  padding: 0.7rem 0.85rem;
  color: var(--vp-c-text-2, #6b6257);
  font-style: italic;
  font-size: 0.9rem;
}

.payer-mw-error {
  margin: 0.65rem 0.85rem;
  padding: 0.6rem 0.8rem;
  border-radius: 6px;
  background-color: rgba(244, 63, 94, 0.1);
  color: #e11d48;
  font-size: 0.875rem;
}

.payer-mw-content {
  padding: 0.35rem 0.75rem 0.6rem;
}

.payer-mw-content table.display {
  width: 100%;
  border-collapse: collapse;
  margin: 0;
}

.payer-mw-content td.display {
  padding: 0.5rem 0.35rem;
  border-bottom: 1px solid var(--vp-c-divider, #d8d2c6);
  vertical-align: top;
}

.payer-mw-content tr:last-child td.display {
  border-bottom: none;
}

.payer-mw-content td.cssshade {
  background-color: var(--vp-c-bg-soft, rgba(241, 238, 231, 0.55));
}

.payer-mw-content .sdata,
.payer-mw-content .sdata_italic_iast {
  font-weight: 600;
  color: #b45309;
}

.dark .payer-mw-content .sdata,
.dark .payer-mw-content .sdata_italic_iast {
  color: #eab308;
}

.payer-mw-content .mw-abbr-tooltip {
  border-bottom: 1px dotted var(--vp-c-text-2, #6b6257);
  cursor: help;
}

.payer-mw-content .mw-lit-ref {
  color: #b45309;
}

.dark .payer-mw-content .mw-lit-ref {
  color: #eab308;
}

.payer-mw-content .mw-botanical {
  font-style: italic;
}

.payer-mw-content .mw-muted,
.payer-mw-content .lnum,
.payer-mw-content .hrefdata {
  font-size: 0.82rem;
  color: var(--vp-c-text-3, #6b6257);
}

.payer-mw-content .mw-bold {
  font-weight: 600;
}

.payer-mw-content .mw-sense {
  padding-left: 1.25rem;
  margin-top: 0.2rem;
}

.payer-mw-content .mw-proper-name {
  font-variant: small-caps;
  letter-spacing: 0.04em;
}

.payer-mw-content .mw-sup-note {
  font-size: 0.8rem;
  color: #b45309;
}

.payer-mw-content a {
  color: #b45309;
  text-decoration: underline;
}

.dark .payer-mw-content a {
  color: #eab308;
}

.payer-mw-stems {
  margin-top: 0.85rem;
  padding: 0.65rem 0.8rem;
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  border-radius: 8px;
  background-color: var(--vp-c-bg-soft, #f1eee7);
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.payer-mw-stems-label {
  font-family: 'Inter', sans-serif;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--vp-c-text-2, #1e2d37);
}

.payer-mw-stems-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.payer-mw-stem-chip {
  display: inline-flex;
  align-items: baseline;
  gap: 0.3rem;
  padding: 0.25rem 0.55rem;
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  border-radius: 6px;
  background: var(--vp-c-bg, #fcf9f2);
  color: var(--vp-c-text-1, #03192e);
  font-size: 0.875rem;
  cursor: pointer;
}

.payer-mw-stem-chip:hover {
  border-color: #b45309;
  color: #b45309;
}

.dark .payer-mw-stem-chip:hover {
  border-color: #eab308;
  color: #eab308;
}

.payer-mw-footer {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem 0.75rem;
  padding: 0.6rem 1rem;
  background-color: var(--vp-c-bg-soft, #f1eee7);
  border-top: 1px solid var(--vp-c-divider, #d8d2c6);
  border-radius: 0 0 10px 10px;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  font-size: 0.8rem;
  flex-shrink: 0;
}

.payer-mw-portals-label {
  font-weight: 600;
  color: var(--vp-c-text-2, #1e2d37);
}

.payer-mw-portals-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem 0.85rem;
}

.payer-mw-portal-link {
  color: #b45309;
  font-weight: 500;
  text-decoration: none;
}

.dark .payer-mw-portal-link {
  color: #eab308;
}

.payer-mw-portal-link:hover {
  text-decoration: underline;
}

.payer-mw-copied-badge {
  margin-left: auto;
  padding: 0.14rem 0.5rem;
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 500;
  background: rgba(16, 185, 129, 0.12);
  color: #047857;
  border: 1px solid rgba(16, 185, 129, 0.35);
}

.dark .payer-mw-copied-badge {
  color: #6ee7b7;
}
</style>
