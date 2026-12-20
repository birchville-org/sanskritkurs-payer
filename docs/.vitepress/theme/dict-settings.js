import { ref } from 'vue'
import {
  DEFAULT_INLINE_DICT_IDS,
  DICTIONARY_LINKS_STORAGE_KEY,
  INLINE_DICTS_STORAGE_KEY,
  getDefaultDictionaryLinks,
  sanitizeDictionaryLinkTemplates,
  sanitizeInlineDictIds
} from './mw-lookup.js'

export const dictSettingsVersion = ref(0)

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === INLINE_DICTS_STORAGE_KEY || e.key === DICTIONARY_LINKS_STORAGE_KEY) {
      dictSettingsVersion.value++
    }
  })
}

export function getEnabledInlineDicts() {
  if (typeof localStorage === 'undefined') return [...DEFAULT_INLINE_DICT_IDS]
  try {
    const raw = localStorage.getItem(INLINE_DICTS_STORAGE_KEY)
    if (!raw) return [...DEFAULT_INLINE_DICT_IDS]
    return sanitizeInlineDictIds(JSON.parse(raw))
  } catch {
    return [...DEFAULT_INLINE_DICT_IDS]
  }
}

export function saveEnabledInlineDicts(ids) {
  const finalIds = sanitizeInlineDictIds(ids)
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(INLINE_DICTS_STORAGE_KEY, JSON.stringify(finalIds))
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }
  dictSettingsVersion.value++
  return finalIds
}

export function hasCustomDictionaryLinks() {
  if (typeof localStorage === 'undefined') return false
  try {
    return localStorage.getItem(DICTIONARY_LINKS_STORAGE_KEY) !== null
  } catch {
    return false
  }
}

export function getDictionaryLinkTemplates(locale = 'de') {
  if (typeof localStorage === 'undefined') return getDefaultDictionaryLinks(locale)
  try {
    const raw = localStorage.getItem(DICTIONARY_LINKS_STORAGE_KEY)
    if (raw === null) return getDefaultDictionaryLinks(locale)
    return sanitizeDictionaryLinkTemplates(JSON.parse(raw))
  } catch {
    return getDefaultDictionaryLinks(locale)
  }
}

export function saveDictionaryLinkTemplates(templates) {
  const clean = sanitizeDictionaryLinkTemplates(templates)
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(DICTIONARY_LINKS_STORAGE_KEY, JSON.stringify(clean))
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }
  dictSettingsVersion.value++
  return clean
}

export function resetDictionaryLinkTemplates() {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(DICTIONARY_LINKS_STORAGE_KEY)
    } catch {
      // Ignore storage errors
    }
  }
  dictSettingsVersion.value++
}
