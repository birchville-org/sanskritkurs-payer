<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import {
  COLOGNE_DICTS,
  EXAMPLE_SA_TOKENS,
  SA_PLACEHOLDERS,
  isValidDictionaryUrlTemplate,
  renderDictionaryUrl
} from '../mw-lookup.js'
import {
  dictSettingsVersion,
  getDictionaryLinkTemplates,
  getEnabledInlineDicts,
  hasCustomDictionaryLinks,
  resetDictionaryLinkTemplates,
  saveDictionaryLinkTemplates,
  saveEnabledInlineDicts
} from '../dict-settings.js'

const props = defineProps({
  locale: {
    type: String,
    default: 'de'
  }
})

const TEXTS = {
  de: {
    sectionTitle: 'Wörterbuch-Suche & Quellen',
    inlineTitle: 'Cologne Sanskrit Lexicon (parallel im Popup)',
    inlineHint:
      'Ausgewählte Wörterbücher werden beim Nachschlagen parallel abgefragt (Empfehlung: 2–3 Quellen wegen serverseitigem Rate-Limit). Die Auswahl lässt sich auch direkt im Popup anpassen.',
    linksTitle: 'Externe Wörterbuch-Links (konfigurierbar)',
    linksNote:
      'Inline-Quellen (MW, PW usw.) laufen direkt über die Cologne-API im Popup. Unten lassen sich zusätzliche externe Such-URLs verwalten.',
    placeholdersLabel: 'Platzhalter:',
    placeholdersExample: 'Beispiel: कृष्ण / kṛṣṇa / kRSNa / kfzRa',
    addLink: '+ Link hinzufügen',
    resetDefaults: 'Standard wiederherstellen',
    saveLinks: 'Links speichern',
    linksEmpty: 'Keine externen Links konfiguriert.',
    linkEnabledAria: 'Link aktivieren',
    labelPlaceholder: 'Anzeigename (z. B. DCS)',
    urlPlaceholder: 'https://... mit {translit}, {hk}, {slp1} oder {native}',
    testBtn: 'Testen ↗',
    testLinkTitle: 'Testsuche mit „kṛṣṇa“ in neuem Tab öffnen',
    deleteLinkTitle: 'Link entfernen',
    invalidRowsError: 'Bitte für alle Zeilen einen Namen und eine gültige http(s)-URL-Vorlage ohne Leerzeichen eingeben.',
    savedNotice: 'Wörterbuch-Links gespeichert.',
    resetNotice: 'Standard-Links wiederhergestellt.'
  },
  en: {
    sectionTitle: 'Dictionary Lookup & Sources',
    inlineTitle: 'Cologne Sanskrit Lexicon (parallel inline lookup)',
    inlineHint:
      'Selected dictionaries are queried in parallel when you look up a word (recommended: 2–3 sources due to Cologne server rate limits). You can also toggle sources inside the popup.',
    linksTitle: 'External Dictionary Links (configurable)',
    linksNote:
      'Inline sources (MW, PW, etc.) run directly via the Cologne API inside the popup. Manage additional external portal links below.',
    placeholdersLabel: 'Placeholders:',
    placeholdersExample: 'Example: कृष्ण / kṛṣṇa / kRSNa / kfzRa',
    addLink: '+ Add link',
    resetDefaults: 'Reset defaults',
    saveLinks: 'Save links',
    linksEmpty: 'No external links configured.',
    linkEnabledAria: 'Enable link',
    labelPlaceholder: 'Display name (e.g. DCS)',
    urlPlaceholder: 'https://... with {translit}, {hk}, {slp1} or {native}',
    testBtn: 'Test ↗',
    testLinkTitle: 'Open test search with "kṛṣṇa" in new tab',
    deleteLinkTitle: 'Remove link',
    invalidRowsError: 'Please provide a display name and a valid http(s) URL template without spaces for each row.',
    savedNotice: 'Dictionary links saved.',
    resetNotice: 'Default links restored.'
  }
}

const t = computed(() => (props.locale === 'en' ? TEXTS.en : TEXTS.de))

const enabledDicts = ref(['mw', 'pw'])
const linkDrafts = ref([])
const hasCustomLinks = ref(false)
const linkDraftsDirty = ref(false)
const errorMsg = ref('')
const noticeMsg = ref('')

let nextCustomRowSeq = 1

function syncLinksFromStorage() {
  linkDrafts.value = getDictionaryLinkTemplates(props.locale).map((item) => ({ ...item }))
  hasCustomLinks.value = hasCustomDictionaryLinks()
  linkDraftsDirty.value = false
}

function syncFromStorage() {
  enabledDicts.value = getEnabledInlineDicts()
  syncLinksFromStorage()
}

onMounted(() => {
  syncFromStorage()
})

watch(dictSettingsVersion, () => {
  enabledDicts.value = getEnabledInlineDicts()
  hasCustomLinks.value = hasCustomDictionaryLinks()
  if (!linkDraftsDirty.value) {
    syncLinksFromStorage()
  }
})

watch(
  () => props.locale,
  () => {
    syncLinksFromStorage()
  }
)

function toggleInlineDict(code) {
  const current = new Set(enabledDicts.value)
  if (current.has(code)) {
    if (current.size <= 1) return
    current.delete(code)
  } else {
    current.add(code)
  }
  const ordered = COLOGNE_DICTS.map((d) => d.code).filter((c) => current.has(c))
  enabledDicts.value = saveEnabledInlineDicts(ordered)
}

function getTestUrl(urlTemplate) {
  return renderDictionaryUrl(urlTemplate, EXAMPLE_SA_TOKENS)
}

function addLinkRow() {
  errorMsg.value = ''
  noticeMsg.value = ''
  linkDraftsDirty.value = true
  linkDrafts.value.push({
    id: `custom-${Date.now()}-${nextCustomRowSeq++}`,
    label: '',
    urlTemplate: '',
    enabled: true
  })
}

function removeLinkRow(idx) {
  errorMsg.value = ''
  noticeMsg.value = ''
  linkDraftsDirty.value = true
  linkDrafts.value.splice(idx, 1)
}

function saveLinks() {
  errorMsg.value = ''
  noticeMsg.value = ''

  const cleaned = []
  for (const row of linkDrafts.value) {
    const label = (row.label || '').trim()
    const urlTemplate = (row.urlTemplate || '').trim()
    if (!label && !urlTemplate) continue
    if (!label || !isValidDictionaryUrlTemplate(urlTemplate)) {
      errorMsg.value = t.value.invalidRowsError
      return
    }
    cleaned.push({
      id: row.id,
      label,
      urlTemplate,
      enabled: Boolean(row.enabled),
      ...(typeof row.isDefault === 'boolean' ? { isDefault: row.isDefault } : {})
    })
  }

  linkDraftsDirty.value = false
  saveDictionaryLinkTemplates(cleaned)
  noticeMsg.value = t.value.savedNotice
}

function resetLinks() {
  errorMsg.value = ''
  linkDraftsDirty.value = false
  resetDictionaryLinkTemplates()
  syncLinksFromStorage()
  noticeMsg.value = t.value.resetNotice
}
</script>

<template>
  <div id="dictionaries" class="settings-group dict-settings-group">
    <h3 class="locale-group-title">{{ t.sectionTitle }}</h3>

    <div class="dict-subsection">
      <div class="dict-subhead">{{ t.inlineTitle }}</div>
      <p class="dict-subhint">{{ t.inlineHint }}</p>
      <div class="dict-checkbox-grid">
        <label
          v-for="dict in COLOGNE_DICTS"
          :key="dict.code"
          class="dict-check-item"
          :class="{
            'is-selected': enabledDicts.includes(dict.code),
            'is-locked': enabledDicts.includes(dict.code) && enabledDicts.length === 1
          }"
        >
          <input
            type="checkbox"
            :checked="enabledDicts.includes(dict.code)"
            :disabled="enabledDicts.includes(dict.code) && enabledDicts.length === 1"
            @change="toggleInlineDict(dict.code)"
          />
          <span class="dict-check-badge">{{ dict.shortLabel }}</span>
          <span class="dict-check-name">{{ props.locale === 'en' ? dict.labelEn : dict.labelDe }}</span>
        </label>
      </div>
    </div>

    <div class="dict-subsection dict-links-subsection">
      <div class="dict-links-header">
        <div>
          <div class="dict-subhead">{{ t.linksTitle }}</div>
          <p class="dict-subhint">{{ t.linksNote }}</p>
        </div>
        <div class="dict-links-toolbar">
          <button type="button" class="dict-btn-outline" @click="addLinkRow">
            {{ t.addLink }}
          </button>
          <button
            v-if="hasCustomLinks"
            type="button"
            class="dict-btn-outline"
            @click="resetLinks"
          >
            {{ t.resetDefaults }}
          </button>
        </div>
      </div>

      <div class="dict-placeholders-bar">
        <span class="dict-ph-label">{{ t.placeholdersLabel }}</span>
        <code v-for="ph in SA_PLACEHOLDERS" :key="ph" class="dict-ph-chip">{{ ph }}</code>
        <span class="dict-ph-example">{{ t.placeholdersExample }}</span>
      </div>

      <div v-if="errorMsg" class="dict-feedback is-error" role="alert">
        ⚠ {{ errorMsg }}
      </div>
      <div v-else-if="noticeMsg" class="dict-feedback is-success" role="status">
        ✓ {{ noticeMsg }}
      </div>

      <div v-if="linkDrafts.length === 0" class="dict-links-empty">
        {{ t.linksEmpty }}
      </div>

      <div v-else class="dict-links-rows">
        <div v-for="(draft, idx) in linkDrafts" :key="draft.id" class="dict-link-row">
          <input
            v-model="draft.enabled"
            type="checkbox"
            class="dict-row-check"
            :aria-label="t.linkEnabledAria"
            @change="linkDraftsDirty = true"
          />
          <input
            v-model="draft.label"
            type="text"
            class="dict-row-input dict-row-label"
            :placeholder="t.labelPlaceholder"
            @input="linkDraftsDirty = true"
          />
          <input
            v-model="draft.urlTemplate"
            type="text"
            :class="[
              'dict-row-input',
              'dict-row-url',
              { 'is-invalid': Boolean(draft.urlTemplate.trim()) && !isValidDictionaryUrlTemplate(draft.urlTemplate) }
            ]"
            :placeholder="t.urlPlaceholder"
            @input="linkDraftsDirty = true"
          />
          <a
            v-if="getTestUrl(draft.urlTemplate)"
            :href="getTestUrl(draft.urlTemplate)"
            target="_blank"
            rel="noopener"
            referrerpolicy="origin"
            class="dict-test-btn"
            :title="t.testLinkTitle"
          >
            {{ t.testBtn }}
          </a>
          <span
            v-else
            class="dict-test-btn is-disabled"
            :title="t.testLinkTitle"
            aria-disabled="true"
          >
            {{ t.testBtn }}
          </span>
          <button
            type="button"
            class="dict-icon-btn"
            :title="t.deleteLinkTitle"
            @click="removeLinkRow(idx)"
          >
            🗑
          </button>
        </div>
      </div>

      <div class="dict-links-foot">
        <button type="button" class="dict-save-btn" @click="saveLinks">
          {{ t.saveLinks }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dict-settings-group {
  border-top: 1px solid var(--vp-c-divider, #d8d2c6);
  margin-top: 1.75rem;
  padding-top: 1.25rem;
}

.dict-settings-group .locale-group-title {
  margin-top: 0;
}

.dict-subsection {
  margin-top: 1rem;
  padding: 1rem 1.15rem;
  background: var(--vp-c-bg-soft, #f1eee7);
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  border-radius: 8px;
}

.dict-links-subsection {
  margin-top: 1rem;
}

.dict-subhead {
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--vp-c-text-1, #03192e);
}

.dict-subhint {
  margin: 0.25rem 0 0.75rem;
  font-size: 0.8438rem;
  line-height: 1.5;
  color: var(--vp-c-text-2, #1e2d37);
}

.dict-checkbox-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 0.5rem;
}

.dict-check-item {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  padding: 0.5rem 0.65rem;
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  border-radius: 6px;
  background: var(--vp-c-bg, #fcf9f2);
  cursor: pointer;
  font-size: 0.875rem;
  transition: border-color 0.15s;
}

.dict-check-item.is-selected {
  border-color: var(--vp-c-brand-1, #b45309);
}

.dict-check-item.is-locked input {
  cursor: not-allowed;
}

.dict-check-badge {
  font-family: var(--vp-font-family-mono, ui-monospace, monospace);
  font-size: 0.72rem;
  font-weight: 700;
  padding: 0.1rem 0.35rem;
  border-radius: 4px;
  background: var(--vp-c-brand-soft, rgba(180, 83, 9, 0.14));
  color: var(--vp-c-brand-1, #b45309);
  flex-shrink: 0;
}

.dict-check-name {
  color: var(--vp-c-text-1, #03192e);
  line-height: 1.3;
}

.dict-links-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.dict-links-toolbar {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.dict-btn-outline {
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  font-size: 0.8125rem;
  font-weight: 500;
  padding: 0.38rem 0.7rem;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  background: var(--vp-c-bg, #fcf9f2);
  color: var(--vp-c-text-1, #03192e);
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s;
}

.dict-btn-outline:hover {
  border-color: var(--vp-c-brand-1, #b45309);
  color: var(--vp-c-brand-1, #b45309);
}

.dict-placeholders-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-bottom: 0.75rem;
  font-size: 0.8rem;
  color: var(--vp-c-text-2, #1e2d37);
}

.dict-ph-label {
  font-weight: 600;
}

.dict-ph-chip {
  font-family: var(--vp-font-family-mono, ui-monospace, monospace);
  font-size: 0.75rem;
  padding: 0.1rem 0.35rem;
  border-radius: 4px;
  background: var(--vp-c-bg, #fcf9f2);
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  color: var(--vp-c-brand-1, #b45309);
}

.dict-ph-example {
  opacity: 0.85;
}

.dict-feedback {
  margin-bottom: 0.75rem;
  padding: 0.5rem 0.75rem;
  border-radius: 6px;
  font-size: 0.8438rem;
}

.dict-feedback.is-error {
  background: rgba(225, 29, 72, 0.1);
  color: #be123c;
  border: 1px solid rgba(225, 29, 72, 0.35);
}

.dict-feedback.is-success {
  background: rgba(16, 185, 129, 0.1);
  color: #047857;
  border: 1px solid rgba(16, 185, 129, 0.35);
}

.dict-links-empty {
  padding: 0.75rem 0;
  font-size: 0.875rem;
  color: var(--vp-c-text-2, #6b6257);
  font-style: italic;
}

.dict-links-rows {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.dict-link-row {
  display: grid;
  grid-template-columns: auto minmax(120px, 1fr) minmax(180px, 1.7fr) auto auto;
  align-items: center;
  gap: 0.45rem;
}

.dict-check-item input[type='checkbox'],
.dict-row-check {
  width: 17px;
  height: 17px;
  cursor: pointer;
  accent-color: var(--vp-c-brand-1, #b45309);
  flex-shrink: 0;
}

.dict-row-input {
  width: 100%;
  min-width: 0;
  padding: 0.4rem 0.6rem;
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  border-radius: 6px;
  background: var(--vp-c-bg, #fcf9f2);
  color: var(--vp-c-text-1, #03192e);
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  font-size: 0.8438rem;
}

.dict-row-url {
  font-family: var(--vp-font-family-mono, ui-monospace, monospace);
  font-size: 0.78rem;
}

.dict-row-input.is-invalid {
  border-color: #e11d48;
  background: rgba(225, 29, 72, 0.06);
}

.dict-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  background: var(--vp-c-bg, #fcf9f2);
  color: var(--vp-c-text-1, #03192e);
  text-decoration: none;
  cursor: pointer;
  font-size: 0.875rem;
}

.dict-icon-btn:hover:not(.is-disabled),
.dict-test-btn:hover:not(.is-disabled) {
  border-color: var(--vp-c-brand-1, #b45309);
  color: var(--vp-c-brand-1, #b45309);
}

.dict-icon-btn.is-disabled,
.dict-test-btn.is-disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.dict-test-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  height: 2rem;
  padding: 0.36rem 0.65rem;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  background: var(--vp-c-bg, #fcf9f2);
  color: var(--vp-c-text-1, #03192e);
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  font-size: 0.8125rem;
  font-weight: 500;
  white-space: nowrap;
  text-decoration: none;
  cursor: pointer;
}

.dict-links-foot {
  margin-top: 0.85rem;
  display: flex;
  justify-content: flex-start;
}

.dict-save-btn {
  padding: 0.5rem 1.2rem;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  font-size: 0.875rem;
  font-weight: 500;
  color: #ffffff;
  background: var(--vp-c-brand-1, #03192e);
  border: none;
  border-radius: 6px;
  cursor: pointer;
  transition: opacity 0.15s, transform 0.15s;
}

.dict-save-btn:hover {
  opacity: 0.9;
  transform: translateY(-1px);
}

@media (max-width: 640px) {
  .dict-link-row {
    grid-template-columns: auto 1fr auto auto;
  }

  .dict-row-label {
    grid-column: 2 / 5;
  }

  .dict-row-url {
    grid-column: 1 / 3;
  }
}
</style>

<style>
.dark .dict-settings-group .dict-feedback.is-error {
  color: #fda4af;
}

.dark .dict-settings-group .dict-feedback.is-success {
  color: #6ee7b7;
}

.dark .dict-settings-group .dict-save-btn {
  color: #0a1628;
  background: var(--vp-c-brand-1, #eab308);
}
</style>
