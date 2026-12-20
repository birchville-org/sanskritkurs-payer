import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  COLOGNE_DICTS,
  DCS_HOME_URL,
  EXAMPLE_SA_TOKENS,
  buildCologneApiUrl,
  devanagariToHk,
  devanagariToIast,
  getDefaultDictionaryLinks,
  hkToDevanagari,
  hkToIast,
  iastToDevanagari,
  iastToHk,
  iastToSlp1,
  isCologneNotFoundHtml,
  isHarvardKyotoInput,
  isValidDictionaryUrlTemplate,
  normalizeMwQuery,
  renderDictionaryUrl,
  resolveDictionaryLinksFromTemplates,
  sanitizeDictionaryLinkTemplates,
  sanitizeInlineDictIds,
  stripVedicAccents,
  suggestMwStems,
  transformQueryScript
} from '../../docs/.vitepress/theme/mw-lookup.js'

describe('normalizeMwQuery & Vedic accent stripping', () => {
  it('strips Vedic vowel accents while keeping ś intact', () => {
    assert.equal(stripVedicAccents('agní'), 'agni')
    assert.equal(stripVedicAccents('prathamā́'), 'prathamā')
    assert.equal(stripVedicAccents('śiva'), 'śiva')
    assert.equal(stripVedicAccents('śaṅkará'), 'śaṅkara')
    assert.equal(stripVedicAccents('अग्निः॑'), 'अग्निः')
  })

  it('normalizes capitalized and decorated IAST selections', () => {
    const dharma = normalizeMwQuery('Dharma')
    assert.equal(dharma.script, 'roman')
    assert.equal(dharma.iast, 'dharma')
    assert.equal(dharma.deva, 'धर्म')
    assert.equal(dharma.slp1, 'Darma')
    assert.equal(dharma.hk, 'dharma')

    const agni = normalizeMwQuery('agní,')
    assert.equal(agni.iast, 'agni')
    assert.equal(agni.slp1, 'agni')

    const siva = normalizeMwQuery('Śiva')
    assert.equal(siva.iast, 'śiva')
    assert.equal(siva.slp1, 'Siva')
    assert.equal(siva.hk, 'ziva')

    const bhu = normalizeMwQuery('√bhū')
    assert.equal(bhu.iast, 'bhū')
    assert.equal(bhu.slp1, 'BU')

    const devaHyphen = normalizeMwQuery('deva-')
    assert.equal(devaHyphen.iast, 'deva')

    const grammarPair = normalizeMwQuery('prathamā f.')
    assert.equal(grammarPair.iast, 'prathamā')
    assert.equal(grammarPair.deva, 'प्रथमा')
  })

  it('normalizes Devanagari course tokens including ⟪…⟫ and digits', () => {
    const dharma = normalizeMwQuery('⟪धर्म⟫')
    assert.equal(dharma.script, 'deva')
    assert.equal(dharma.deva, 'धर्म')
    assert.equal(dharma.iast, 'dharma')
    assert.equal(dharma.slp1, 'Darma')
    assert.equal(dharma.hk, 'dharma')

    const anu = normalizeMwQuery('⟪अणु ३⟫')
    assert.equal(anu.script, 'deva')
    assert.equal(anu.deva, 'अणु')
    assert.equal(anu.iast, 'aṇu')
    assert.equal(anu.slp1, 'aRu')

    const devas = normalizeMwQuery('देवः।')
    assert.equal(devas.deva, 'देवः')
    assert.equal(devas.iast, 'devaḥ')
    assert.equal(devas.slp1, 'devaH')

    const avagraha = normalizeMwQuery('⟪ऽग्निः⟫')
    assert.equal(avagraha.deva, 'ग्निः')
  })

  it('ignores prose, numbers, and empty selections unless allowMultiWord is set', () => {
    assert.equal(normalizeMwQuery(''), null)
    assert.equal(normalizeMwQuery('   '), null)
    assert.equal(normalizeMwQuery('2.1.'), null)
    assert.equal(normalizeMwQuery('Der Nominalsatz im Sanskrit'), null)
    assert.equal(normalizeMwQuery('prathamā vibhakti'), null)
    assert.equal(normalizeMwQuery('prathamā vibhakti', { allowMultiWord: true })?.iast, 'prathamā vibhakti')
  })
})

describe('Sanskrit transliteration accuracy (IAST <-> Devanagari -> SLP1 / HK)', () => {
  const cases = [
    { iast: 'kṛṣṇa', deva: 'कृष्ण', slp1: 'kfzRa', hk: 'kRSNa' },
    { iast: 'jñāna', deva: 'ज्ञान', slp1: 'jYAna', hk: 'jJAna' },
    { iast: 'śaṅkara', deva: 'शङ्कर', slp1: 'SaNkara', hk: 'zaGkara' },
    { iast: 'puṃs', deva: 'पुंस्', slp1: 'puMs', hk: 'puMs' },
    { iast: 'kṣatriya', deva: 'क्षत्रिय', slp1: 'kzatriya', hk: 'kSatriya' },
    { iast: 'devānām', deva: 'देवानाम्', slp1: 'devAnAm', hk: 'devAnAm' }
  ]

  for (const c of cases) {
    it(`roundtrips ${c.iast} <-> ${c.deva}`, () => {
      assert.equal(iastToDevanagari(c.iast), c.deva)
      assert.equal(devanagariToIast(c.deva), c.iast)
      assert.equal(iastToSlp1(c.iast), c.slp1)
      assert.equal(iastToHk(c.iast), c.hk)
    })
  }

  it('detects Harvard-Kyoto safely and converts HK <-> Devanagari <-> IAST', () => {
    assert.equal(isHarvardKyotoInput('kRSNa'), true)
    assert.equal(isHarvardKyotoInput('nArAyaNa'), true)
    assert.equal(isHarvardKyotoInput('zaGkara'), true)
    assert.equal(isHarvardKyotoInput('bhASA'), true)
    assert.equal(isHarvardKyotoInput('Dharma'), false)
    assert.equal(isHarvardKyotoInput('Agni'), false)
    assert.equal(isHarvardKyotoInput('kṛṣṇa'), false)
    assert.equal(isHarvardKyotoInput('धर्म'), false)

    assert.equal(hkToIast('kRSNa'), 'kṛṣṇa')
    assert.equal(hkToDevanagari('kRSNa'), 'कृष्ण')
    assert.equal(devanagariToHk('कृष्ण'), 'kRSNa')
    assert.equal(hkToIast('nArAyaNa'), 'nārāyaṇa')
    assert.equal(hkToDevanagari('nArAyaNa'), 'नारायण')
    assert.equal(hkToIast('klRpta'), 'kḷpta')
    assert.equal(hkToIast('pitRRN'), 'pitṝṇ')
    assert.equal(hkToIast('Thakkura'), 'ṭhakkura')
  })

  it('transforms scripts across modes in search input and handles detectHk option', () => {
    assert.equal(transformQueryScript('nārāyaṇa', 'iast-deva'), 'नारायण')
    assert.equal(transformQueryScript('नारायण', 'iast-deva'), 'nārāyaṇa')
    assert.equal(transformQueryScript('nArAyaNa', 'iast-deva'), 'नारायण')
    assert.equal(transformQueryScript('nArAyaNa', 'hk-deva'), 'नारायण')
    assert.equal(transformQueryScript('नारायण', 'hk-deva'), 'nArAyaNa')
    assert.equal(transformQueryScript('Atman', 'hk-deva'), 'आत्मन्')
    assert.equal(transformQueryScript('nArAyaNa', 'to-iast'), 'nārāyaṇa')
    assert.equal(transformQueryScript('नारायण', 'to-iast'), 'nārāyaṇa')

    const fromHk = normalizeMwQuery('kRSNa', { detectHk: true })
    assert.equal(fromHk.iast, 'kṛṣṇa')
    assert.equal(fromHk.deva, 'कृष्ण')
    assert.equal(fromHk.slp1, 'kfzRa')
    assert.equal(fromHk.hk, 'kRSNa')

    const titleIast = normalizeMwQuery('Dharma', { detectHk: true })
    assert.equal(titleIast.iast, 'dharma')
    assert.equal(titleIast.slp1, 'Darma')
  })
})

describe('Cologne API specs, stem suggestions & Alexis-compatible URL templates', () => {
  it('exposes the 6 verified Cologne dictionaries with MW & PW as defaults', () => {
    assert.equal(COLOGNE_DICTS.length, 6)
    assert.deepEqual(sanitizeInlineDictIds(null), ['mw', 'pw'])
    assert.deepEqual(sanitizeInlineDictIds(['pwg', 'unknown', 'pw', 'pw']), ['pwg', 'pw'])
  })

  it('suggests likely stems for common Sanskrit inflections', () => {
    assert.ok(suggestMwStems('devaḥ').some((s) => s.iast === 'deva' && s.deva === 'देव'))
    assert.ok(suggestMwStems('agniḥ').some((s) => s.iast === 'agni'))
    assert.ok(suggestMwStems('devo').some((s) => s.iast === 'deva'))
    assert.ok(suggestMwStems('dharmasya').some((s) => s.iast === 'dharma'))
    assert.ok(suggestMwStems('ekavacanam').some((s) => s.iast === 'ekavacana'))
    assert.ok(suggestMwStems('devānām').some((s) => s.iast === 'deva'))
  })

  it('builds valid Cologne URLs and detects not-found responses', () => {
    const url = buildCologneApiUrl('pw', 'Darma')
    assert.equal(
      url,
      'https://www.sanskrit-lexicon.uni-koeln.de/scans/csl-apidev/getword.php?dict=pw&key=Darma&input=slp1&output=roman'
    )
    assert.equal(isCologneNotFoundHtml("<h2>not found: 'Darmasya' (slp1 = Darmasya)</h2>"), true)
    assert.equal(isCologneNotFoundHtml("<div id='CologneBasic'><h1>dharma</h1></div>"), false)
  })

  it('validates, sanitizes, and renders external portal templates identically to Alexis', () => {
    assert.equal(
      isValidDictionaryUrlTemplate('https://nws.uzi.uni-halle.de/search?q={hk}&lang=de'),
      true
    )
    assert.equal(
      isValidDictionaryUrlTemplate('https://example.org/?q={native}&t={translit}&s={slp1}&raw={query}'),
      true
    )
    assert.equal(isValidDictionaryUrlTemplate('https://x.org/?q={iast}'), false)
    assert.equal(isValidDictionaryUrlTemplate('https://x.org/?q={unknown}'), false)
    assert.equal(isValidDictionaryUrlTemplate('javascript:alert(1)'), false)
    assert.equal(isValidDictionaryUrlTemplate('https://example.org/foo bar'), false)
    assert.equal(isValidDictionaryUrlTemplate(''), false)

    const sanitized = sanitizeDictionaryLinkTemplates([
      { id: 'x', label: 'Good', urlTemplate: 'https://example.org/?q={translit}', enabled: true },
      { id: 'x', label: 'Good Dup', urlTemplate: 'https://example.org/?q={hk}' },
      { id: 'bad', label: 'Bad JS', urlTemplate: 'javascript:alert(1)' }
    ])
    assert.equal(sanitized.length, 2)
    assert.notEqual(sanitized[0].id, sanitized[1].id)
    assert.equal(sanitized[1].enabled, true)

    const defaultsDe = getDefaultDictionaryLinks('de')
    const links = resolveDictionaryLinksFromTemplates(defaultsDe, EXAMPLE_SA_TOKENS)
    assert.equal(links.length, 2)
    assert.ok(links[0].label.startsWith('↗ DCS'))
    assert.equal(links[0].url, DCS_HOME_URL)
    assert.equal(links[0].isStatic, true)
    assert.ok(links[1].label.startsWith('↗ NWS Halle'))
    assert.ok(links[1].url.includes('q=kRSNa'))
    assert.equal(links[1].isStatic, false)
    assert.equal(
      renderDictionaryUrl('https://example.org/{translit}/{hk}', EXAMPLE_SA_TOKENS),
      `https://example.org/${encodeURIComponent('kṛṣṇa')}/kRSNa`
    )
    assert.equal(
      renderDictionaryUrl('https://example.org/{slp1}/{native}', EXAMPLE_SA_TOKENS),
      `https://example.org/kfzRa/${encodeURIComponent('कृष्ण')}`
    )
  })
})
