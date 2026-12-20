<template>
  <div class="language-settings">
    <div class="settings-header">
      <h2>{{ t.title }}</h2>
      <p class="settings-hint">{{ t.hint }}</p>
    </div>

    <div class="settings-group curated-languages-group">
      <h3 class="locale-group-title">{{ t.curatedLanguages }}</h3>
      <div class="locale-grid">
        <label
          v-for="locale in ALL_LOCALES"
          :key="locale"
          class="locale-item"
          :class="{
            'is-disabled': locale === currentLocale,
            'is-selected': selected.includes(locale),
            'unselected-item': !selected.includes(locale)
          }"
        >
          <input
            type="checkbox"
            :value="locale"
            v-model="selected"
            :disabled="locale === currentLocale"
            @change="save"
          />
          <span class="locale-name">
            {{ LOCALE_NAMES[locale] }}
          </span>
          <span class="locale-code">({{ locale }})</span>
          <span v-if="locale === currentLocale" class="locale-current">{{ t.currentBadge }}</span>
        </label>
      </div>
    </div>

    <div class="settings-group archived-languages-group" v-if="ARCHIVED_LOCALES.length > 0">
      <h3 class="locale-group-title">{{ t.archivedLanguages }}</h3>
      <div class="auto-translate-warning" role="note">
        <svg
          class="traffic-sign-icon"
          viewBox="0 0 36 32"
          width="36"
          height="32"
          aria-hidden="true"
        >
          <path
            d="M16.26 2.5a2 2 0 0 1 3.48 0l14 24.5A2 2 0 0 1 32 30H4a2 2 0 0 1-1.74-3Z"
            fill="#fffdf7"
            stroke="#c81e1e"
            stroke-width="3.2"
            stroke-linejoin="round"
          />
          <rect x="16.5" y="10" width="3" height="10" rx="1.2" fill="#111827" />
          <circle cx="18" cy="24" r="1.75" fill="#111827" />
        </svg>
        <div class="auto-warning-body">
          <div class="auto-warning-title">{{ t.archivedWarningTitle }}</div>
          <p class="auto-warning-text">{{ t.archivedWarningText }}</p>
          <p class="auto-warning-contact" lang="en">
            Are you a Sanskrit specialist with native proficiency in one of these languages and interested in curating an edition? Please contact
            <a href="mailto:webmaster@birchville.cc" class="contact-email-link">webmaster@birchville.cc</a>.
          </p>
        </div>
      </div>
      <details class="archived-locales-details">
        <summary class="archived-locales-summary">{{ t.archivedListToggle }}</summary>
        <div class="archived-locales-list">
          <span
            v-for="locale in ARCHIVED_LOCALES"
            :key="locale"
            class="archived-locale-pill"
          >
            {{ LOCALE_NAMES[locale] }} <span class="archived-locale-code">({{ locale }})</span>
          </span>
        </div>
      </details>
    </div>


    <!-- Per-locale prefetch indicators -->
    <div v-if="Object.keys(localeStatus).length > 0" class="locale-status-list">
      <div 
        v-for="(status, locale) in localeStatus" 
        :key="locale" 
        class="locale-status"
        :class="'status-' + status"
      >
        <span v-if="status === 'downloading'">⏳</span>
        <span v-else-if="status === 'done'">✓</span>
        <span v-else-if="status === 'skipped'">ℹ</span>
        <span v-else-if="status === 'error'">⚠</span>
        <span>{{ LOCALE_NAMES[locale] }} ({{ locale }})</span>
      </div>
    </div>

    <!-- Progress feedback -->
    <div v-if="progressMessage" class="progress-message">
      {{ progressMessage }}
    </div>

    <PayerDictionarySettings :locale="currentLocale" />

    <div class="settings-group install-section">
      <h3 class="locale-group-title">{{ t.installSectionTitle }}</h3>
      
      <div class="install-card">
        <!-- State 1: Installierbar -->
        <template v-if="installAvailable">
          <div class="install-card-header">
            <span class="install-card-icon">📱</span>
            <div>
              <div class="install-card-title">{{ t.installBtn }}</div>
              <p class="install-card-hint">{{ t.installHint }}</p>
            </div>
          </div>
          <button
            @click="installApp"
            :disabled="installing"
            class="install-btn"
          >
            {{ installing ? t.installing : t.installBtn }}
          </button>
        </template>

        <!-- State 2: Bereits installiert -->
        <template v-else-if="alreadyInstalled">
          <div class="install-card-header">
            <span class="install-card-icon">✓</span>
            <div>
              <div class="install-status installed">{{ t.installedStatus }}</div>
              <p class="install-card-hint">{{ t.installedHint }}</p>
            </div>
          </div>
        </template>

        <!-- State 3: Nicht installierbar / Web-Betrieb -->
        <template v-else>
          <div class="install-card-header">
            <span class="install-card-icon">ℹ</span>
            <div>
              <div class="install-status unavailable">{{ t.unavailableStatus }}</div>
              <p class="install-card-hint">{{ t.unavailableHint }}</p>
            </div>
          </div>
        </template>
      </div>
    </div>

    <!-- Install progress overlay (scoped to Settings page) -->
    <Teleport to="body">
      <div v-if="showInstallOverlay" class="pwa-progress-overlay">
        <div class="pwa-progress-container">
          <div class="pwa-progress-title">{{ t.preparingApp }}</div>
          <div class="pwa-progress-subtitle">{{ installOverlayLocale || '—' }}</div>
          <div class="pwa-progress-bar">
            <div
              class="pwa-progress-fill"
              :style="{ width: installProgressPct + '%' }"
            ></div>
          </div>
          <div class="pwa-progress-info">
            <span>{{ installProgressPct }}%</span>
            <span>{{ installProgressDetail }}</span>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { withBase } from 'vitepress'
import { ALL_LOCALES, getActiveLocales, setActiveLocales } from '../lang-settings.js'
import PayerDictionarySettings from './PayerDictionarySettings.vue'
import {
  subscribe as subscribeInstall,
  getDeferredPrompt,
  clearDeferredPrompt,
  isPromptAvailable
} from '../install-state.js'

const selected = ref([])
const currentLocale = ref('de')
const saving = ref(false)
const progressMessage = ref('')

// Install-button state (reactive subscription to install-state.js)
const installAvailable = ref(false)
const alreadyInstalled = ref(false)
const installing = ref(false)
const showInstallOverlay = ref(false)
const installProgressPct = ref(0)
const installProgressDetail = ref('')
const installOverlayLocale = ref('')
let unsubscribeInstall = null

import { ARCHIVED_LOCALES, LOCALE_NAMES } from '../../languages.mjs'

const archivedCount = ARCHIVED_LOCALES.length

// Localized UI strings for the 2 curated published locales (DE, EN).
const LOCALE_TEXTS = {
  de: {
    curatedLanguages: 'Kuratierte Sprachen (Original & geprüft)',
    archivedLanguages: `Weitere Sprachen (${archivedCount} Archiv-Übersetzungen — nicht publiziert)`,
    archivedWarningTitle: `Hinweis: ${archivedCount} automatisch übersetzte Sprachen ohne Fachbetreuung`,
    archivedWarningText: `Im Repository liegen ${archivedCount} weitere Sprachen als vollständige automatische Übersetzungen (lokale KI) vor. Diese Versionen werden derzeit nicht öffentlich publiziert, da sie noch nicht von Fachleuten mit entsprechender Muttersprache kuratiert werden.`,
    archivedListToggle: `Alle ${archivedCount} archivierten Sprachen anzeigen`,
    installSectionTitle: 'Offline-App & Installation',
    title: 'Einstellungen',
    hint: 'Wählen Sie die kuratierten Sprachen aus, die Sie für die Offline-Nutzung herunterladen möchten. Ihre Auswahl wird automatisch gespeichert.',
    currentBadge: 'aktuell',
    installing: 'App wird installiert…',
    installBtn: '📱 Web App installieren',
    installHint: 'Für vollständigen Offline-Betrieb auf Desktop oder Smartphone.',
    installedStatus: 'Web App ist installiert',
    installedHint: 'Die App läuft als eigenständige Anwendung.',
    unavailableStatus: 'Installation nicht verfügbar',
    unavailableHint: 'Für PWA-Installation: HTTPS-Verbindung und moderner Browser (Chrome, Edge, Safari 16.4+) erforderlich (oder App ist bereits installiert).',
    preparingApp: 'App wird vorbereitet…',
  },
  en: {
    curatedLanguages: 'Curated Languages (Original & Reviewed)',
    archivedLanguages: `Additional Languages (${archivedCount} Archived Translations — Not Published)`,
    archivedWarningTitle: `Notice: ${archivedCount} Automatically Translated Languages Awaiting Curation`,
    archivedWarningText: `An additional ${archivedCount} languages are stored in the repository as complete automatic translations (local AI). These versions are not currently published publicly because they are not yet maintained and reviewed by native-speaker Sanskrit specialists.`,
    archivedListToggle: `Show all ${archivedCount} archived languages`,
    installSectionTitle: 'Offline App & Installation',
    title: 'Settings',
    hint: 'Select the curated languages you want to download for offline use. Your selection is saved automatically.',
    currentBadge: 'current',
    installing: 'Installing app…',
    installBtn: '📱 Install Web App',
    installHint: 'For full offline use on desktop or mobile.',
    installedStatus: 'Web App is installed',
    installedHint: 'The app is running as a standalone application.',
    unavailableStatus: 'Installation not available',
    unavailableHint: 'For PWA installation: HTTPS connection and a modern browser (Chrome, Edge, Safari 16.4+) required (or app is already installed).',
    preparingApp: 'Preparing app…',
  },
}

const t = computed(() => (currentLocale.value === 'en' ? LOCALE_TEXTS.en : LOCALE_TEXTS.de))

// Estimated size per language (~23 MB based on Phase 19 findings)
// Used ONLY for automatic quota monitoring — never shown to user.
const ESTIMATED_MB_PER_LOCALE = 23

// Per-locale prefetch status: { [locale]: 'idle' | 'downloading' | 'done' | 'error' }
const localeStatus = ref({})

/**
 * Trigger service-worker prefetch for a single locale by:
 * 1. Fetching /manifest-{locale}.json (URL list generated by build script)
 * 2. Sending PREFETCH_LOCALE message to SW with the URL list
 * 3. Waiting for PREFETCH_COMPLETE reply
 *
 * Returns { cached, failed, total } on success, null on error.
 */
async function prefetchLocale(locale) {
  try {
    const manifestUrl = withBase(`/manifest-${locale}.json`)
    const resp = await fetch(manifestUrl, { credentials: 'same-origin' })
    if (!resp.ok) {
      console.warn(`[Settings] manifest-${locale}.json not found: ${resp.status}`)
      return null
    }
    const manifest = await resp.json()
    const urls = manifest.urls || []
    
    if (!navigator.serviceWorker?.controller) {
      console.warn('[Settings] No active service worker controller')
      return null
    }
    
    return new Promise((resolve) => {
      const handler = (event) => {
        const data = event.data
        if (!data) return
        if (data.type === 'PREFETCH_COMPLETE' && data.locale === locale) {
          navigator.serviceWorker.removeEventListener('message', handler)
          resolve({ cached: data.cached, failed: data.failed, total: data.total })
        } else if (data.type === 'PREFETCH_ERROR' && data.locale === locale) {
          navigator.serviceWorker.removeEventListener('message', handler)
          resolve(null)
        }
      }
      navigator.serviceWorker.addEventListener('message', handler)
      
      navigator.serviceWorker.controller.postMessage({
        type: 'PREFETCH_LOCALE',
        locale,
        urls
      })
      
      setTimeout(() => {
        navigator.serviceWorker.removeEventListener('message', handler)
        resolve(null)
      }, 120000)
    })
  } catch (err) {
    console.error(`[Settings] prefetchLocale(${locale}) failed:`, err)
    return null
  }
}

// Localized messages for save() flow — keyed by currentLocale
const SAVE_MSG = {
  de: {
    saving: '⏳ Speichere Einstellungen...',
    offlineUnavailable: ' — Offline-Caching nicht verfügbar (kein Service Worker).',
    downloading: (done, total) => `⏳ Neue Sprachen werden heruntergeladen (${done}/${total})...`,
    cached: (name, cached, total, done, tot) => `✓ ${name}: ${cached}/${total} Seiten gecacht (${done}/${tot})`,
    failed: (name, done, tot) => `⚠ ${name}: Download fehlgeschlagen (${done}/${tot})`,
    summaryAdded: (n) => `+${n} Sprache(n) hinzugefügt`,
    summaryRemoved: (n) => `-${n} Sprache(n) entfernt`,
    summaryUnchanged: 'keine Änderungen',
    summarySaved: (parts) => `✓ ${parts}`,
    summaryNoCache: (parts) => `ℹ ${parts} — offline-Caching benötigt production deployment`,
    error: (msg) => `⚠ Fehler beim Speichern: ${msg}`,
    timeout: '⚠ Speichern abgebrochen (Timeout). Bitte Seite neu laden.',
  },
  en: {
    saving: '⏳ Saving settings...',
    offlineUnavailable: ' — Offline caching unavailable (no Service Worker).',
    downloading: (done, total) => `⏳ Downloading new languages (${done}/${total})...`,
    cached: (name, cached, total, done, tot) => `✓ ${name}: ${cached}/${total} pages cached (${done}/${tot})`,
    failed: (name, done, tot) => `⚠ ${name}: Download failed (${done}/${tot})`,
    summaryAdded: (n) => `+${n} language(s) added`,
    summaryRemoved: (n) => `-${n} language(s) removed`,
    summaryUnchanged: 'no changes',
    summarySaved: (parts) => `✓ ${parts}`,
    summaryNoCache: (parts) => `ℹ ${parts} — offline caching requires production deployment`,
    error: (msg) => `⚠ Save error: ${msg}`,
    timeout: '⚠ Save aborted (timeout). Please reload the page.',
  },
  // For the remaining locales we keep English as fallback —
  // the save feedback is transient and settings UI labels are localized.
}

function msg(key, ...args) {
  const fallback = currentLocale.value === 'de' ? SAVE_MSG.de : SAVE_MSG.en
  const loc = SAVE_MSG[currentLocale.value] || fallback
  const fn = loc[key] ?? fallback[key]
  return typeof fn === 'function' ? fn(...args) : fn
}

async function save() {
  
  // Defensive: ensure UI always unlocks, even if something throws unexpectedly
  const hardUnlockTimeout = setTimeout(() => {
    console.warn('[Settings] save() unlock timeout — forcing UI unlock')
    saving.value = false
    if (progressMessage.value?.startsWith('⏳')) {
      progressMessage.value = msg('timeout')
    }
  }, 10000)
  
  try {
    saving.value = true
    
    const oldLocales = getActiveLocales()
    const newLocales = selected.value
    const addedLocales = newLocales.filter(l => !oldLocales.includes(l))
    const removedLocales = oldLocales.filter(l => !newLocales.includes(l))
    
    progressMessage.value = msg('saving')
    
    try {
      setActiveLocales(newLocales)
    } catch (err) {
      console.error('[Settings] setActiveLocales threw:', err)
    }
    
    const hasSW = !!navigator.serviceWorker?.controller
    
    if (addedLocales.length > 0) {
      if (!hasSW) {
        progressMessage.value = `ℹ ${msg('summarySaved', currentLocale.value === 'de' ? 'gespeichert' : 'saved')}${msg('offlineUnavailable')}`
        for (const locale of addedLocales) {
          localeStatus.value = { ...localeStatus.value, [locale]: 'skipped' }
        }
      } else {
        progressMessage.value = msg('downloading', 0, addedLocales.length)
        
        for (let i = 0; i < addedLocales.length; i++) {
          const locale = addedLocales[i]
          localeStatus.value = { ...localeStatus.value, [locale]: 'downloading' }
          
          const result = await prefetchLocale(locale)
          
          localeStatus.value = { ...localeStatus.value, [locale]: result ? 'done' : 'error' }
          
          const doneCount = i + 1
          progressMessage.value = result
            ? msg('cached', LOCALE_NAMES[locale], result.cached, result.total, doneCount, addedLocales.length)
            : msg('failed', LOCALE_NAMES[locale], doneCount, addedLocales.length)
        }
      }
    }
    
    if (removedLocales.length > 0) {
      console.log(`[Settings] Removed locales (SW auto-evicts):`, removedLocales)
    }
    
    const summaryParts = []
    if (addedLocales.length > 0) summaryParts.push(msg('summaryAdded', addedLocales.length))
    if (removedLocales.length > 0) summaryParts.push(msg('summaryRemoved', removedLocales.length))
    if (summaryParts.length === 0) summaryParts.push(msg('summaryUnchanged'))
    
    if (!hasSW) {
      progressMessage.value = msg('summaryNoCache', summaryParts.join(', '))
    } else {
      progressMessage.value = msg('summarySaved', summaryParts.join(', '))
    }
  } catch (err) {
    console.error('[Settings] save() failed:', err)
    progressMessage.value = msg('error', err.message || err)
  } finally {
    clearTimeout(hardUnlockTimeout)
    saving.value = false
    
    setTimeout(() => {
      localeStatus.value = {}
      progressMessage.value = ''
    }, 5000)
  }
}

onMounted(() => {
  selected.value = getActiveLocales()
  
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  const rawPath = window.location.pathname
  const path = (base && rawPath.startsWith(base)) ? rawPath.slice(base.length) : rawPath
  const firstSeg = path.split('/').filter(Boolean)[0] || ''
  currentLocale.value = ALL_LOCALES.includes(firstSeg) ? firstSeg : 'de'
  if (!selected.value.includes(currentLocale.value)) {
    selected.value = [currentLocale.value, ...selected.value]
  }

  unsubscribeInstall = subscribeInstall((state) => {
    installAvailable.value = state.available
    alreadyInstalled.value = state.installed
  })
})

onUnmounted(() => {
  if (unsubscribeInstall) unsubscribeInstall()
})

async function installApp() {
  const prompt = getDeferredPrompt()
  if (!prompt) return
  
  installing.value = true
  showInstallOverlay.value = true
  installProgressPct.value = 0
  installProgressDetail.value = t.value.preparingApp
  installOverlayLocale.value = ''
  
  const swHandler = (event) => {
    const d = event.data
    if (!d) return
    if (d.type === 'PREFETCH_BATCH_PROGRESS') {
      const ratio = d.cumulativeTotal > 0 ? d.cumulativeCached / d.cumulativeTotal : 0
      installProgressPct.value = Math.round(ratio * 100)
      installProgressDetail.value = `${d.cumulativeCached} / ${d.cumulativeTotal}`
      installOverlayLocale.value = d.locale ? d.locale.toUpperCase() : ''
    } else if (d.type === 'PREFETCH_BATCH_COMPLETE') {
      installProgressPct.value = 100
      installProgressDetail.value = `${d.totalCached} / ${d.total}`
      installOverlayLocale.value = '✓'
      navigator.serviceWorker?.removeEventListener('message', swHandler)
    } else if (d.type === 'PREFETCH_BATCH_ERROR') {
      installProgressDetail.value = `⚠ ${d.error}`
      navigator.serviceWorker?.removeEventListener('message', swHandler)
    }
  }
  
  if (navigator.serviceWorker?.controller) {
    navigator.serviceWorker.addEventListener('message', swHandler)
  }
  
  const activeLocales = getActiveLocales()
  const localePayload = []
  for (const locale of activeLocales) {
    try {
      const manifestUrl = withBase(`/manifest-${locale}.json`)
      const resp = await fetch(manifestUrl, { credentials: 'same-origin' })
      if (resp.ok) {
        const manifest = await resp.json()
        if (Array.isArray(manifest.urls) && manifest.urls.length > 0) {
          localePayload.push({ locale, urls: manifest.urls })
        }
      }
    } catch (err) {
      console.warn(`[Install] manifest-${locale}.json fetch failed:`, err.message)
    }
  }
  
  if (navigator.serviceWorker?.controller && localePayload.length > 0) {
    navigator.serviceWorker.controller.postMessage({
      type: 'PREFETCH_BATCH',
      locales: localePayload,
      parallel: 6
    })
  }
  
  try {
    prompt.prompt()
    await prompt.userChoice
  } catch (err) {
    console.warn('[Install] prompt failed:', err)
  }
  clearDeferredPrompt()
  
  setTimeout(() => {
    showInstallOverlay.value = false
    installing.value = false
    if (navigator.serviceWorker) {
      navigator.serviceWorker.removeEventListener('message', swHandler)
    }
  }, 2000)
}
</script>

<style scoped>
.language-settings {
  max-width: 640px;
  margin: 2rem auto;
  padding: 2rem;
  background: var(--vp-c-bg-soft);
  border-radius: 8px;
  font-family: var(--vp-font-family-base);
}

.settings-header h2 {
  margin-top: 0;
  color: var(--vp-c-text-1);
  font-weight: 600;
}

.settings-hint {
  color: var(--vp-c-text-2);
  line-height: 1.6;
  margin-bottom: 1.5rem;
}

.locale-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 0.5rem;
  margin: 1.5rem 0;
}

.locale-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  cursor: pointer;
  border-radius: 4px;
  transition: background 200ms;
  user-select: none;
}

.locale-item.is-selected {
  background: var(--vp-c-bg);
}

.locale-item:hover:not(.is-disabled) {
  background: var(--vp-c-bg);
}

.locale-item.is-disabled {
  cursor: not-allowed;
  opacity: 0.7;
}

.locale-item input[type="checkbox"] {
  width: 18px;
  height: 18px;
  cursor: pointer;
  accent-color: var(--vp-c-brand);
}

.locale-item.is-disabled input[type="checkbox"] {
  cursor: not-allowed;
}

.locale-name {
  font-weight: 500;
  color: var(--vp-c-text-1);
  flex: 1;
}

.locale-code {
  color: var(--vp-c-text-2);
  font-size: 0.875em;
  font-family: var(--vp-font-family-mono);
}

.locale-current {
  margin-left: auto;
  font-size: 0.75em;
  padding: 2px 6px;
  background: var(--vp-c-brand);
  color: white;
  border-radius: 2px;
  font-weight: 600;
  text-transform: uppercase;
}

.settings-actions {
  margin: 1.5rem 0;
  display: flex;
  align-items: center;
  gap: 1rem;
}

.save-btn {
  background: var(--vp-c-brand);
  color: white;
  border: none;
  padding: 10px 24px;
  border-radius: 4px;
  cursor: pointer;
  font-family: 'Inter', sans-serif;
  font-weight: 500;
  font-size: 0.9375rem;
  transition: opacity 200ms, transform 200ms;
}

.save-btn:hover:not(:disabled) {
  opacity: 0.9;
  transform: translateY(-1px);
}

.save-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.validation-error {
  color: var(--vp-c-danger-1);
  font-size: 0.875rem;
}

.progress-message {
  margin-top: 1rem;
  padding: 0.75rem 1rem;
  background: var(--vp-c-bg);
  border-radius: 4px;
  font-size: 0.9375rem;
  border-left: 3px solid var(--vp-c-brand);
}

.locale-status-list {
  margin-top: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.locale-status {
  font-size: 0.9375rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.locale-status.status-downloading {
  color: var(--vp-c-warning-1, #b48300);
}

.locale-status.status-done {
  color: var(--vp-c-success-1, #0f8a3a);
}

.locale-status.status-skipped {
  color: var(--vp-c-text-2, #6b7280);
}

.locale-status.status-error {
  color: var(--vp-c-danger-1, #b40000);
}

.contact-email-link {
  color: var(--vp-c-brand, #b45309);
  font-weight: 500;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.archived-languages-group {
  border-top: 1px solid var(--vp-c-divider, #d8d2c6);
  margin-top: 1.75rem;
  padding-top: 1.25rem;
}

.archived-languages-group .locale-group-title {
  margin-top: 0;
}

.auto-warning-contact {
  margin: 0.5rem 0 0;
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--vp-c-text-1);
}

.archived-locales-details {
  margin-top: 0.75rem;
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  border-radius: 6px;
  padding: 0.625rem 0.875rem;
  background: var(--vp-c-bg);
}

.archived-locales-summary {
  cursor: pointer;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--vp-c-text-2);
  user-select: none;
}

.archived-locales-summary:hover {
  color: var(--vp-c-text-1);
}

.archived-locales-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  margin-top: 0.75rem;
}

.archived-locale-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.2rem 0.5rem;
  font-size: 0.8125rem;
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  border-radius: 4px;
}

.archived-locale-code {
  font-family: var(--vp-font-family-mono);
  font-size: 0.75rem;
  opacity: 0.8;
}

/* Install section styling */
.install-section {
  margin-top: 2rem;
}

.install-card {
  padding: 1.25rem 1.5rem;
  background: var(--vp-c-bg-soft, #f6f6f7);
  border: 1px solid var(--vp-c-divider, #e2e8f0);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  transition: border-color 200ms, background 200ms;
}

.dark .install-card {
  background: var(--vp-c-bg-soft, #1e1e20);
  border-color: var(--vp-c-divider, #2e2e32);
}

.install-card-header {
  display: flex;
  align-items: flex-start;
  gap: 0.875rem;
}

.install-card-icon {
  font-size: 1.35rem;
  line-height: 1.2;
}

.install-card-title {
  font-weight: 600;
  font-size: 1rem;
  color: var(--vp-c-text-1);
}

.install-card-hint {
  margin: 0.25rem 0 0 0;
  color: var(--vp-c-text-2);
  font-size: 0.8438rem;
  line-height: 1.5;
}

.install-status {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
}

.install-status.installed {
  color: #10b981;
}

.dark .install-status.installed {
  color: #34d399;
}

.install-status.unavailable {
  color: var(--vp-c-text-2, #6b7280);
}

.install-btn {
  align-self: flex-start;
  margin-top: 0.25rem;
  padding: 0.5rem 1.25rem;
  font-size: 0.9063rem;
  font-weight: 500;
  color: #fff;
  background: var(--vp-c-brand, #03192e);
  border: none;
  border-radius: 6px;
  cursor: pointer;
  transition: opacity 200ms, transform 200ms;
}

.install-btn:hover:not(:disabled) {
  opacity: 0.9;
  transform: translateY(-1px);
}

.install-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.dark .install-btn {
  background: #1e3a5c;
}

.dark .install-btn:hover:not(:disabled) {
  background: #2a4a6c;
}

.locale-group-title {
  font-size: 1.1rem;
  font-weight: 600;
  margin-top: 1.5rem;
  margin-bottom: 0.5rem;
  color: var(--vp-c-text-1);
}

.curated-languages-group .locale-group-title {
  margin-top: 0.75rem;
}

.auto-translate-warning {
  display: flex;
  align-items: flex-start;
  gap: 0.875rem;
  padding: 0.875rem 1rem;
  margin: 0.75rem 0 1rem;
  border-radius: 6px;
  background: rgba(180, 83, 9, 0.08);
  border: 1px solid rgba(180, 83, 9, 0.35);
  border-left: 4px solid #c81e1e;
}

.dark .auto-translate-warning {
  background: rgba(234, 179, 8, 0.1);
  border-color: rgba(234, 179, 8, 0.35);
  border-left-color: #ef4444;
}

.traffic-sign-icon {
  flex-shrink: 0;
  margin-top: 2px;
}

.auto-warning-body {
  flex: 1;
  min-width: 0;
}

.auto-warning-title {
  font-weight: 600;
  font-size: 0.9375rem;
  color: var(--vp-c-text-1);
  margin-bottom: 0.25rem;
}

.auto-warning-text {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}

.quality-warning {
  color: #eab308;
  font-size: 0.9em;
  margin-right: 4px;
  cursor: help;
}
</style>
