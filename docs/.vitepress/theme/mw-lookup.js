// Pure Sanskrit transliteration, query normalization, Cologne dictionary specs,
// and Alexis-compatible external dictionary link templates (SSR-safe, zero DOM APIs).

export const INLINE_DICTS_STORAGE_KEY = 'payer_inline_dicts_v1'
export const DICTIONARY_LINKS_STORAGE_KEY = 'payer_custom_dict_links_v1'

export const DEFAULT_INLINE_DICT_IDS = ['mw', 'pw']
export const DCS_HOME_URL = 'https://www.sanskrit-linguistics.org/dcs/'
export const SA_PLACEHOLDERS = ['{native}', '{translit}', '{hk}', '{slp1}', '{query}']

export const EXAMPLE_SA_TOKENS = {
  query: 'कृष्ण',
  native: 'कृष्ण',
  translit: 'kṛṣṇa',
  hk: 'kRSNa',
  slp1: 'kfzRa'
}

export const COLOGNE_DICTS = [
  {
    code: 'mw',
    shortLabel: 'MW',
    labelDe: 'Monier-Williams (1899, EN)',
    labelEn: 'Monier-Williams (1899, EN)',
    searchMaskUrl: 'https://www.sanskrit-lexicon.uni-koeln.de/scans/MWScan/2020/web/webtc/indexcaller.php'
  },
  {
    code: 'pw',
    shortLabel: 'PW',
    labelDe: 'Böhtlingk Petersburger Wörterbuch (DE)',
    labelEn: 'Böhtlingk St. Petersburg Dictionary (DE)',
    searchMaskUrl: 'https://www.sanskrit-lexicon.uni-koeln.de/scans/PWScan/2020/web/webtc/indexcaller.php'
  },
  {
    code: 'pwg',
    shortLabel: 'PWG',
    labelDe: 'Böhtlingk & Roth Grosses PW (DE)',
    labelEn: 'Böhtlingk & Roth Greater PW (DE)',
    searchMaskUrl: 'https://www.sanskrit-lexicon.uni-koeln.de/scans/PWGScan/2020/web/webtc/indexcaller.php'
  },
  {
    code: 'ccs',
    shortLabel: 'CCS',
    labelDe: 'Cappeller Sanskrit-Wörterbuch (DE)',
    labelEn: 'Cappeller Sanskrit Dictionary (DE)',
    searchMaskUrl: 'https://www.sanskrit-lexicon.uni-koeln.de/scans/CCSScan/2020/web/webtc/indexcaller.php'
  },
  {
    code: 'md',
    shortLabel: 'MD',
    labelDe: 'Macdonell Practical Sanskrit Dictionary (EN)',
    labelEn: 'Macdonell Practical Sanskrit Dictionary (EN)',
    searchMaskUrl: 'https://www.sanskrit-lexicon.uni-koeln.de/scans/MDScan/2020/web/webtc/indexcaller.php'
  },
  {
    code: 'ap90',
    shortLabel: 'AP90',
    labelDe: 'Apte Practical Sanskrit-English Dictionary (EN)',
    labelEn: 'Apte Practical Sanskrit-English Dictionary (EN)',
    searchMaskUrl: 'https://www.sanskrit-lexicon.uni-koeln.de/scans/AP90Scan/2020/web/webtc/indexcaller.php'
  }
]

const VALID_DICT_CODES = new Set(COLOGNE_DICTS.map((d) => d.code))

export function sanitizeInlineDictIds(input) {
  if (!Array.isArray(input)) return [...DEFAULT_INLINE_DICT_IDS]
  const seen = new Set()
  const out = []
  for (const item of input) {
    const code = typeof item === 'string' ? item.trim().toLowerCase() : ''
    if (!code || !VALID_DICT_CODES.has(code) || seen.has(code)) continue
    seen.add(code)
    out.push(code)
  }
  return out.length > 0 ? out : [...DEFAULT_INLINE_DICT_IDS]
}

export function getDefaultDictionaryLinks(locale = 'de') {
  const isEn = locale === 'en'
  return [
    {
      id: 'sa-dcs',
      label: 'DCS (Digital Corpus of Sanskrit)',
      urlTemplate: DCS_HOME_URL,
      enabled: true,
      isDefault: true
    },
    {
      id: 'sa-nws',
      label: isEn ? 'NWS Halle (Supplement Dictionary)' : 'NWS Halle (Nachtragswörterbuch)',
      urlTemplate: 'https://nws.uzi.uni-halle.de/search?q={hk}&lang=de',
      enabled: true,
      isDefault: true
    }
  ]
}

const ALLOWED_PLACEHOLDER_SET = new Set(SA_PLACEHOLDERS)

export function isValidDictionaryUrlTemplate(urlTemplate) {
  if (typeof urlTemplate !== 'string') return false
  const trimmed = urlTemplate.trim()
  if (!trimmed || /\s/.test(trimmed)) return false
  const braceMatches = trimmed.match(/\{[^{}]*\}/g) || []
  for (const token of braceMatches) {
    if (!ALLOWED_PLACEHOLDER_SET.has(token)) return false
  }
  const probe = trimmed.replace(/\{[a-zA-Z0-9_]+\}/g, 'placeholder')
  try {
    const parsed = new URL(probe)
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname.length > 0
  } catch {
    return false
  }
}

export function sanitizeDictionaryLinkTemplates(input) {
  if (!Array.isArray(input)) return []
  const out = []
  const usedIds = new Set()
  for (let idx = 0; idx < input.length; idx++) {
    const item = input[idx]
    if (!item || typeof item !== 'object') continue
    const label = typeof item.label === 'string' ? item.label.trim() : ''
    const urlTemplate = typeof item.urlTemplate === 'string' ? item.urlTemplate.trim() : ''
    if (!label || !isValidDictionaryUrlTemplate(urlTemplate)) continue

    let id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `custom-${idx + 1}`
    while (usedIds.has(id)) {
      id = `${id}-${idx + 1}`
    }
    usedIds.add(id)

    const entry = {
      id,
      label,
      urlTemplate,
      enabled: typeof item.enabled === 'boolean' ? item.enabled : true
    }
    if (typeof item.isDefault === 'boolean') {
      entry.isDefault = item.isDefault
    }
    out.push(entry)
  }
  return out
}

const TOKEN_NAMES = ['query', 'native', 'translit', 'hk', 'slp1']

export function renderDictionaryUrl(urlTemplate, tokens = {}) {
  if (!isValidDictionaryUrlTemplate(urlTemplate)) return null
  const cleanQuery = String(tokens.query ?? tokens.native ?? tokens.translit ?? '').trim()
  const cleanNative = String(tokens.native ?? cleanQuery).trim() || cleanQuery
  const cleanTranslit = String(tokens.translit ?? cleanQuery).trim() || cleanQuery
  const cleanHk = String(tokens.hk ?? cleanTranslit).trim() || cleanTranslit || cleanQuery
  const cleanSlp1 = String(tokens.slp1 ?? cleanTranslit).trim() || cleanTranslit || cleanQuery

  const valueMap = {
    query: cleanQuery,
    native: cleanNative,
    translit: cleanTranslit,
    hk: cleanHk,
    slp1: cleanSlp1
  }

  let rendered = urlTemplate.trim()
  for (const name of TOKEN_NAMES) {
    const placeholder = `{${name}}`
    if (rendered.includes(placeholder)) {
      rendered = rendered.replaceAll(placeholder, encodeURIComponent(valueMap[name]))
    }
  }
  return rendered
}

export function resolveDictionaryLinksFromTemplates(templates, tokens = {}) {
  if (!Array.isArray(templates)) return []
  const resolved = []
  for (const tpl of templates) {
    if (!tpl || !tpl.enabled) continue
    const rawLabel = typeof tpl.label === 'string' ? tpl.label.trim() : ''
    if (!rawLabel) continue
    const url = renderDictionaryUrl(tpl.urlTemplate, tokens)
    if (!url) continue
    resolved.push({
      id: tpl.id || rawLabel,
      label: rawLabel.startsWith('↗') ? rawLabel : `↗ ${rawLabel}`,
      url,
      isStatic: !SA_PLACEHOLDERS.some((ph) => tpl.urlTemplate.includes(ph))
    })
  }
  return resolved
}

export function containsDevanagari(text) {
  return /[\u0900-\u097F]/.test(text || '')
}

const COMBINING_DIACRITIC_RE = /[\u0300-\u036f]/
const VEDIC_LATIN_ACCENT_RE = /[\u0300\u0301]/
const VEDIC_VOWEL_BASES = new Set(['a', 'e', 'i', 'o', 'u', 'r', 'l', 'A', 'E', 'I', 'O', 'U', 'R', 'L'])

export function stripVedicAccents(text) {
  if (!text) return ''
  const withoutDevaAccents = text.replace(/[\u0951-\u0954]/g, '')
  let out = ''
  let baseChar = ''
  for (const ch of withoutDevaAccents.normalize('NFD')) {
    if (!COMBINING_DIACRITIC_RE.test(ch)) {
      baseChar = ch
      out += ch
    } else if (VEDIC_LATIN_ACCENT_RE.test(ch) && VEDIC_VOWEL_BASES.has(baseChar)) {
      // Strip acute/grave on vowels while preserving s + \u0301 => ś
      continue
    } else {
      out += ch
    }
  }
  return out.normalize('NFC')
}

const DEVA_VOWELS = {
  'अ': 'a',
  'आ': 'ā',
  'इ': 'i',
  'ई': 'ī',
  'उ': 'u',
  'ऊ': 'ū',
  'ऋ': 'ṛ',
  'ॠ': 'ṝ',
  'ऌ': 'ḷ',
  'ॡ': 'ḹ',
  'ए': 'e',
  'ऐ': 'ai',
  'ओ': 'o',
  'औ': 'au'
}

const DEVA_MATRAS = {
  '\u093E': 'ā',
  '\u093F': 'i',
  '\u0940': 'ī',
  '\u0941': 'u',
  '\u0942': 'ū',
  '\u0943': 'ṛ',
  '\u0944': 'ṝ',
  '\u0962': 'ḷ',
  '\u0963': 'ḹ',
  '\u0947': 'e',
  '\u0948': 'ai',
  '\u094B': 'o',
  '\u094C': 'au'
}

const DEVA_CONSONANTS = {
  'क': 'k',
  'ख': 'kh',
  'ग': 'g',
  'घ': 'gh',
  'ङ': 'ṅ',
  'च': 'c',
  'छ': 'ch',
  'ज': 'j',
  'झ': 'jh',
  'ञ': 'ñ',
  'ट': 'ṭ',
  'ठ': 'ṭh',
  'ड': 'ḍ',
  'ढ': 'ḍh',
  'ण': 'ṇ',
  'त': 't',
  'थ': 'th',
  'द': 'd',
  'ध': 'dh',
  'न': 'n',
  'प': 'p',
  'फ': 'ph',
  'ब': 'b',
  'भ': 'bh',
  'म': 'm',
  'य': 'y',
  'र': 'r',
  'ल': 'l',
  'व': 'v',
  'श': 'ś',
  'ष': 'ṣ',
  'स': 's',
  'ह': 'h',
  'ळ': 'ḷ'
}

const DEVA_MODIFIERS = {
  '\u0902': 'ṃ',
  '\u0901': 'ṃ',
  '\u0903': 'ḥ'
}

const DEVA_VIRAMA = '\u094D'
const DEVA_NUKTA = '\u093C'

export function devanagariToIast(text) {
  if (!text) return ''
  const chars = Array.from(stripVedicAccents(text).replace(/[\u200C\u200D]/g, ''))
  let out = ''
  let i = 0
  while (i < chars.length) {
    const ch = chars[i]
    if (ch === 'ॐ') {
      out += 'oṃ'
      i++
      continue
    }
    if (ch === 'ऽ') {
      out += "'"
      i++
      continue
    }
    if (ch === '॥') {
      out += '||'
      i++
      continue
    }
    if (ch === '।') {
      out += '|'
      i++
      continue
    }
    if (DEVA_MODIFIERS[ch]) {
      out += DEVA_MODIFIERS[ch]
      i++
      continue
    }
    if (DEVA_VOWELS[ch]) {
      out += DEVA_VOWELS[ch]
      i++
      continue
    }
    if (DEVA_CONSONANTS[ch]) {
      out += DEVA_CONSONANTS[ch]
      i++
      if (chars[i] === DEVA_NUKTA) i++
      if (chars[i] === DEVA_VIRAMA) {
        i++
      } else if (DEVA_MATRAS[chars[i]]) {
        out += DEVA_MATRAS[chars[i]]
        i++
      } else {
        out += 'a'
      }
      continue
    }
    out += ch
    i++
  }
  return out
}

const IAST_VOWELS = [
  ['oṃ', 'ॐ'],
  ['ai', 'ऐ'],
  ['au', 'औ'],
  ['ā', 'आ'],
  ['ī', 'ई'],
  ['ū', 'ऊ'],
  ['ṝ', 'ॠ'],
  ['ḹ', 'ॡ'],
  ['ṛ', 'ऋ'],
  ['ḷ', 'ऌ'],
  ['e', 'ए'],
  ['o', 'ओ'],
  ['a', 'अ'],
  ['i', 'इ'],
  ['u', 'उ']
]

const IAST_MATRAS = [
  ['ai', 'ै'],
  ['au', 'ौ'],
  ['ā', 'ा'],
  ['ī', 'ी'],
  ['ū', 'ू'],
  ['ṝ', 'ॄ'],
  ['ḹ', 'ॣ'],
  ['ṛ', 'ृ'],
  ['ḷ', 'ॢ'],
  ['e', 'े'],
  ['o', 'ो'],
  ['i', 'ि'],
  ['u', 'ु']
]

const IAST_CONSONANTS = [
  ['kh', 'ख'],
  ['gh', 'घ'],
  ['ch', 'छ'],
  ['jh', 'झ'],
  ['ṭh', 'ठ'],
  ['ḍh', 'ढ'],
  ['th', 'थ'],
  ['dh', 'ध'],
  ['ph', 'फ'],
  ['bh', 'भ'],
  ['k', 'क'],
  ['g', 'ग'],
  ['ṅ', 'ङ'],
  ['c', 'च'],
  ['j', 'ज'],
  ['ñ', 'ञ'],
  ['ṭ', 'ट'],
  ['ḍ', 'ड'],
  ['ṇ', 'ण'],
  ['t', 'त'],
  ['d', 'द'],
  ['n', 'न'],
  ['p', 'प'],
  ['b', 'ब'],
  ['m', 'म'],
  ['y', 'य'],
  ['r', 'र'],
  ['l', 'ल'],
  ['v', 'व'],
  ['ś', 'श'],
  ['ṣ', 'ष'],
  ['s', 'स'],
  ['h', 'ह']
]

const IAST_MODIFIERS = [
  ['ṃ', 'ं'],
  ['ṁ', 'ं'],
  ['ḥ', 'ः'],
  ["'", 'ऽ'],
  ['||', '॥'],
  ['|', '।']
]

export function iastToDevanagari(text) {
  if (!text) return ''
  const norm = stripVedicAccents(text).normalize('NFC').toLowerCase()
  if (norm === 'om' || norm === 'aum') return 'ॐ'
  let result = ''
  let i = 0
  while (i < norm.length) {
    let matched = false
    for (const [rom, dev] of IAST_MODIFIERS) {
      if (norm.startsWith(rom, i)) {
        result += dev
        i += rom.length
        matched = true
        break
      }
    }
    if (matched) continue

    for (const [rom, dev] of IAST_CONSONANTS) {
      if (!norm.startsWith(rom, i)) continue
      i += rom.length
      matched = true
      if (norm.startsWith('ai', i) || norm.startsWith('au', i)) {
        result += dev + (norm[i + 1] === 'i' ? 'ै' : 'ौ')
        i += 2
      } else if (norm[i] === 'a') {
        result += dev
        i += 1
      } else {
        let hasMatra = false
        for (const [vRom, vMatra] of IAST_MATRAS) {
          if (norm.startsWith(vRom, i)) {
            result += dev + vMatra
            i += vRom.length
            hasMatra = true
            break
          }
        }
        if (!hasMatra) {
          result += `${dev}्`
        }
      }
      break
    }
    if (matched) continue

    for (const [rom, dev] of IAST_VOWELS) {
      if (norm.startsWith(rom, i)) {
        result += dev
        i += rom.length
        matched = true
        break
      }
    }
    if (matched) continue

    result += norm[i]
    i++
  }
  return result
}

const SLP1_DIGRAPHS = {
  kh: 'K',
  gh: 'G',
  ch: 'C',
  jh: 'J',
  ṭh: 'W',
  ḍh: 'Q',
  th: 'T',
  dh: 'D',
  ph: 'P',
  bh: 'B',
  ai: 'E',
  au: 'O'
}

const SLP1_CHARS = {
  ā: 'A',
  ī: 'I',
  ū: 'U',
  ṛ: 'f',
  ṝ: 'F',
  ḷ: 'x',
  ḹ: 'X',
  ṃ: 'M',
  ṁ: 'M',
  ḥ: 'H',
  ṅ: 'N',
  ñ: 'Y',
  ṭ: 'w',
  ḍ: 'q',
  ṇ: 'R',
  ś: 'S',
  ṣ: 'z'
}

export function iastToSlp1(iast) {
  if (!iast) return ''
  const norm = stripVedicAccents(iast).normalize('NFC').toLowerCase()
  let out = ''
  for (let i = 0; i < norm.length; i++) {
    const two = norm.slice(i, i + 2)
    if (SLP1_DIGRAPHS[two]) {
      out += SLP1_DIGRAPHS[two]
      i++
      continue
    }
    const ch = norm[i]
    out += SLP1_CHARS[ch] ?? ch
  }
  return out
}

const HK_CHARS = {
  ā: 'A',
  ī: 'I',
  ū: 'U',
  ṛ: 'R',
  ṝ: 'RR',
  ḷ: 'lR',
  ḹ: 'lRR',
  ṃ: 'M',
  ṁ: 'M',
  ḥ: 'H',
  ṅ: 'G',
  ñ: 'J',
  ṭ: 'T',
  ḍ: 'D',
  ṇ: 'N',
  ś: 'z',
  ṣ: 'S'
}

export function iastToHk(iast) {
  if (!iast) return ''
  const norm = stripVedicAccents(iast).normalize('NFC').toLowerCase()
  return Array.from(norm)
    .map((ch) => HK_CHARS[ch] ?? ch)
    .join('')
}

const IAST_DIACRITIC_RE = /[āīūṛṝḷḹṃṁḥṅñṭḍṇśṣ]/i
const HK_UPPER_RE = /[AIURLMHGJTDNS]/

export function isHarvardKyotoInput(text) {
  if (typeof text !== 'string') return false
  const clean = text.trim()
  if (!clean || IAST_DIACRITIC_RE.test(clean) || containsDevanagari(clean)) {
    return false
  }
  if (HK_UPPER_RE.test(clean.slice(1))) {
    return true
  }
  return clean.includes('z')
}

const HK_TO_IAST_MULTI = [
  ['lRR', 'ḹ'],
  ['lR', 'ḷ'],
  ['RR', 'ṝ']
]

const HK_TO_IAST_CHARS = {
  A: 'ā',
  I: 'ī',
  U: 'ū',
  R: 'ṛ',
  M: 'ṃ',
  H: 'ḥ',
  G: 'ṅ',
  J: 'ñ',
  T: 'ṭ',
  D: 'ḍ',
  N: 'ṇ',
  z: 'ś',
  S: 'ṣ'
}

export function hkToIast(text) {
  if (!text) return ''
  const stripped = stripVedicAccents(text).normalize('NFC')
  let out = ''
  let i = 0
  while (i < stripped.length) {
    let matched = false
    for (const [hkSeq, iastSeq] of HK_TO_IAST_MULTI) {
      if (stripped.startsWith(hkSeq, i)) {
        out += iastSeq
        i += hkSeq.length
        matched = true
        break
      }
    }
    if (matched) continue
    const ch = stripped[i]
    out += HK_TO_IAST_CHARS[ch] ?? ch.toLowerCase()
    i++
  }
  return out
}

export function hkToDevanagari(text) {
  return iastToDevanagari(hkToIast(text))
}

export function devanagariToHk(text) {
  return iastToHk(devanagariToIast(text))
}

export function transformQueryScript(text, mode) {
  if (!text || typeof text !== 'string') return ''
  if (mode === 'iast-deva') {
    if (containsDevanagari(text)) return devanagariToIast(text)
    const iastSource = isHarvardKyotoInput(text) ? hkToIast(text) : text
    return iastToDevanagari(iastSource)
  }
  if (mode === 'hk-deva') {
    return containsDevanagari(text) ? devanagariToHk(text) : hkToDevanagari(text)
  }
  if (mode === 'to-iast') {
    if (containsDevanagari(text)) return devanagariToIast(text)
    if (isHarvardKyotoInput(text)) return hkToIast(text)
    return stripVedicAccents(text).normalize('NFC').toLowerCase()
  }
  return text
}

const EDGE_TRIM_RE =
  /^[\s\u200B-\u200D\uFEFF⟪⟫"“”„'’‘«»()[\]{}<>√।॥.,;:?!–—-]+|[\s\u200B-\u200D\uFEFF⟪⟫"“”„'’‘«»()[\]{}<>√।॥.,;:?!–—-]+$/g
const GRAMMAR_MARKER_RE =
  /^(?:m\.?|f\.?|n\.?|mfn\.?|adj\.?|adv\.?|ind\.?|[0-9]{1,2}[pPuUaA]?|[०-९]+)$/
const LETTER_RE = /[a-zA-Z\u00C0-\u024F\u1E00-\u1EFF\u0900-\u097F]/

function trimEdgeWrappers(str) {
  let prev
  let cur = str
  do {
    prev = cur
    cur = cur.replace(EDGE_TRIM_RE, '')
  } while (cur !== prev)
  return cur
}

export function normalizeMwQuery(rawText, options = {}) {
  if (typeof rawText !== 'string') return null
  const cleaned = trimEdgeWrappers(rawText)
  if (!cleaned) return null

  let tokens = cleaned.split(/\s+/).filter(Boolean)
  if (tokens.length === 2 && GRAMMAR_MARKER_RE.test(tokens[1])) {
    const coreFirst = trimEdgeWrappers(tokens[0])
    tokens = coreFirst ? [coreFirst] : []
  }

  if (tokens.length === 0) return null
  if (!options.allowMultiWord && tokens.length > 1) return null

  let core = trimEdgeWrappers(tokens.join(' '))
  if (!core || core.length > 48 || !LETTER_RE.test(core)) return null

  let deva = ''
  let iast = ''
  let script = 'roman'

  if (containsDevanagari(core)) {
    core = stripVedicAccents(core).replace(/^ऽ+/, '').trim()
    if (!core) return null
    script = 'deva'
    deva = core
    iast = devanagariToIast(deva).toLowerCase()
  } else {
    const iastRaw = options.detectHk && isHarvardKyotoInput(core) ? hkToIast(core) : core
    iast = stripVedicAccents(iastRaw).normalize('NFC').toLowerCase()
    if (!iast || !/[a-z\u00C0-\u024F\u1E00-\u1EFF]/.test(iast)) return null
    script = 'roman'
    deva = iastToDevanagari(iast)
  }

  const slp1 = iastToSlp1(iast)
  const hk = iastToHk(iast)

  return {
    raw: rawText.trim(),
    key: script === 'deva' ? deva : iast,
    script,
    deva,
    iast,
    hk,
    slp1,
    display: script === 'deva' ? deva : iast
  }
}

export function buildCologneApiUrl(dictCode, slp1Key, output = 'roman') {
  return (
    `https://www.sanskrit-lexicon.uni-koeln.de/scans/csl-apidev/getword.php` +
    `?dict=${encodeURIComponent(dictCode)}&key=${encodeURIComponent(slp1Key)}&input=slp1&output=${encodeURIComponent(output)}`
  )
}

export function isCologneNotFoundHtml(html) {
  return /<h2>\s*not found:/i.test(html || '')
}

const INFLECTION_STEM_RULES = [
  ['ḥ', ''],
  ['s', ''],
  ['m', ''],
  ['ṃ', ''],
  ['o', 'a'],
  ['asya', 'a'],
  ['eṇa', 'a'],
  ['ena', 'a'],
  ['āya', 'a'],
  ['āt', 'a'],
  ['eṣu', 'a'],
  ['iṣu', 'i'],
  ['uṣu', 'u'],
  ['ānām', 'a'],
  ['āṇām', 'a'],
  ['āḥ', 'a'],
  ['āḥ', 'ā'],
  ['ān', 'a'],
  ['aiḥ', 'a']
]

export function suggestMwStems(iastKey) {
  if (!iastKey || typeof iastKey !== 'string') return []
  const norm = iastKey.normalize('NFC').toLowerCase().trim()
  const seen = new Set([norm])
  const out = []

  for (const [ending, replacement] of INFLECTION_STEM_RULES) {
    if (!norm.endsWith(ending)) continue
    const candidate = norm.slice(0, norm.length - ending.length) + replacement
    if (candidate.length < 2 || seen.has(candidate)) continue
    seen.add(candidate)
    out.push({
      iast: candidate,
      deva: iastToDevanagari(candidate),
      slp1: iastToSlp1(candidate)
    })
    if (out.length >= 4) break
  }

  return out
}
