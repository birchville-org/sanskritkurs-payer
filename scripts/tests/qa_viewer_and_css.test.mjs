import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  encodeBase64Utf8,
  encodeMimeHeaderValue,
  sanitizeFilename,
  buildUnifiedDiff,
  buildEmailBodyWithDiff,
  buildMailtoUrl,
  buildEmlDraft
} = require('../../docs/public/qa_submit_helpers.js')

const ROOT = path.resolve(import.meta.dirname, '..', '..')
const THEME_DIR = path.join(ROOT, 'docs', '.vitepress', 'theme')
const CUSTOM_CSS_PATH = path.join(THEME_DIR, 'custom.css')
const QA_VIEWER_PATH = path.join(ROOT, 'docs', 'public', 'qa_viewer.html')
const QA_HTML_DIR = path.join(ROOT, 'docs', 'public', 'qa')
const SW_PATH = path.join(ROOT, 'docs', 'public', 'sw.js')

function collectVueFiles(dir) {
  const results = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) results.push(...collectVueFiles(full))
    else if (entry.name.endsWith('.vue')) results.push(full)
  }
  return results
}

function extractScopedStyles(vueSource) {
  const blocks = []
  const re = /<style\b[^>]*\bscoped\b[^>]*>([\s\S]*?)<\/style>/gi
  let match
  while ((match = re.exec(vueSource)) !== null) {
    blocks.push(match[1])
  }
  return blocks
}

describe('Vue SFC scoped :global() CSS safety', () => {
  it('never uses :global(...) followed by another selector token inside <style scoped>', () => {
    const vueFiles = collectVueFiles(THEME_DIR)
    assert.ok(vueFiles.length > 0, 'Expected Vue components under docs/.vitepress/theme')

    // @vue/compiler-sfc drops trailing selectors after :global(...) inside <style scoped>,
    // compiling e.g. `:global(html.is-embedded) .foo { display: none }` into bare `html.is-embedded { display: none }`.
    const brokenGlobalPattern = /:global\([^)]+\)\s+[^\s{,]/
    for (const file of vueFiles) {
      const src = fs.readFileSync(file, 'utf8')
      for (const scopedCss of extractScopedStyles(src)) {
        assert.equal(
          brokenGlobalPattern.test(scopedCss),
          false,
          `${path.relative(ROOT, file)} contains unsafe :global(...) + descendant selector in <style scoped>`
        )
      }
    }
  })

  it('hides .payer-pwa-nav in embedded mode via custom.css', () => {
    const css = fs.readFileSync(CUSTOM_CSS_PATH, 'utf8')
    assert.match(css, /html\.is-embedded\s+\.payer-pwa-nav\b/)
  })
})

describe('QA Viewer Option A static workflow & frame handling', () => {
  it('uses zero-PAT static submission workflow with VIM off by default', () => {
    const html = fs.readFileSync(QA_VIEWER_PATH, 'utf8')

    // Defaults & primary UX
    assert.match(html, /let\s+vimModeActive\s*=\s*false\s*;/)
    assert.match(html, /QaEditor\.setVim\s*\(\s*cmEditor\s*,\s*vimModeActive\s*\)/)
    assert.match(html, /id="btn-vim"[^>]*>\s*VIM:\s*OFF\s*<\/button>/)
    assert.match(html, /id="btn-primary-action"[^>]*>\s*Edit Lesson\s*<\/button>/)

    // Removed broker/PAT/dead-code complexity
    assert.equal(/\/api\/qa\//.test(html), false, 'qa_viewer.html must not probe /api/qa/*')
    assert.equal(/getGitHubToken/.test(html), false, 'qa_viewer.html must not request a PAT')
    assert.equal(/github_pat/.test(html), false, 'qa_viewer.html must not store github_pat')
    assert.equal(/btn-cloud-load/.test(html), false, 'btn-cloud-load should be replaced by btn-primary-action')
    assert.equal(/decodeBase64Utf8/.test(html), false, 'decodeBase64Utf8 should be removed as unused dead code')
    assert.match(html, /openSubmitModal\(\);\s*\n\s*await submitViaDownloadAndEmail\(\{\s*mode:\s*'md'\s*\}\);/)
    assert.match(html, /<script src="qa_submit_helpers\.js\?v=330"><\/script>/)
    assert.match(html, /window\._baselineFullSourceText = cleanText;/)
    assert.match(html, /const baseline = window\._baselineFullSourceText;/)
    assert.match(html, /helpers\.buildUnifiedDiff\(/)
    assert.match(html, /helpers\.buildEmlDraft\(/)
    assert.match(html, /helpers\.buildMailtoUrl\(/)
    assert.match(html, /qa-diff-details/)

    // Ensure submit/save workflows never overwrite _baselineFullSourceText
    const submitStart = html.indexOf('async function submitViaDownloadAndEmail(')
    const afterSaveEnd = html.indexOf('// --- Header matching utilities ---')
    assert.ok(submitStart > -1 && afterSaveEnd > submitStart)
    const submitAndSaveRegion = html.slice(submitStart, afterSaveEnd)
    const baselineResetInSubmit = submitAndSaveRegion.replace(/async function (?:openFile|resetEditor)\([\s\S]*?(?=async function saveLocalFile)/, '')
    assert.equal(
      /_baselineFullSourceText\s*=/.test(baselineResetInSubmit),
      false,
      'submit/save paths must never overwrite window._baselineFullSourceText'
    )

    // Required static handlers
    assert.match(html, /function\s+handlePrimaryAction\s*\(/)
    assert.match(html, /function\s+openSubmitModal\s*\(/)
    assert.match(html, /async function\s+submitViaDownloadAndEmail\s*\(/)
    assert.match(html, /async function\s+submitViaGitHubWebEdit\s*\(/)
    assert.match(html, /async function\s+saveLocalFile\s*\(/)
    assert.match(html, /function\s+getTargetLessonPath\s*\(/)
    assert.match(html, /function\s+loadFrameUrl\s*\(/)
    assert.match(html, /function\s+autoRepairContainerSyntax\s*\(/)

    // Safe frame URL tracking & editable #right-lang
    assert.equal(
      /leftFrame\.src\.includes\(/.test(html) || /rightFrame\.src\.includes\(/.test(html),
      false,
      'Frame URL comparison must use loadFrameUrl() instead of .src.includes()'
    )
    assert.equal(
      /dataset\.loadedUrl/.test(html),
      false,
      'loadFrameUrl() must compare against location?.href rather than stale dataset.loadedUrl'
    )
    assert.match(html, /frame\.contentWindow\?\.location\?\.href/)
    assert.equal(
      /rightLang\.style\.pointerEvents\s*=/.test(html),
      false,
      '#right-lang must remain interactive in edit modes so target edit language can be changed'
    )
  })
})

describe('Original QA HTML subpath image paths', () => {
  it('uses relative ../images/ paths across all 61 qa lesson files', () => {
    const files = fs.readdirSync(QA_HTML_DIR).filter((f) => /^lektion.*\.html$/i.test(f)).sort()
    assert.equal(files.length, 61, `Expected 61 qa/lektion*.html files, found ${files.length}`)
    for (const file of files) {
      const content = fs.readFileSync(path.join(QA_HTML_DIR, file), 'latin1')
      assert.equal(
        /src="\/images\//i.test(content),
        false,
        `docs/public/qa/${file} still contains root-absolute src="/images/`
      )
    }
  })
})

describe('Service Worker API bypass', () => {
  it('skips intercepting and caching /api/ routes', () => {
    const sw = fs.readFileSync(SW_PATH, 'utf8')
    assert.match(sw, /url\.pathname\.startsWith\('\/api\/'\)/)
    assert.match(sw, /BASE_PATH\s*\+\s*'api\/'/)
  })
})

describe('QA Submit Helpers: Unified Diff, mailto:, and RFC 5322 EML draft', () => {
  it('detects unchanged text without generating a diff', () => {
    const res = buildUnifiedDiff('line 1\nline 2\n', 'line 1\r\nline 2\r\n', 'docs/lektionen/lektion01.md')
    assert.equal(res.changed, false)
    assert.equal(res.additions, 0)
    assert.equal(res.deletions, 0)
    assert.equal(res.hunks, 0)
    assert.equal(res.diffText, '')
  })

  it('produces accurate Unified Diff for single-line edits, additions, deletions, and multiple hunks', () => {
    const before = [
      '1', '2', '3', '4', '5',
      '6', '7', '8', '9', '10',
      '11', '12'
    ].join('\n') + '\n'
    const after = [
      '1', '2', '3-edited', '4', '5',
      '6', '7', '8', '9-added', '9', '10',
      '12'
    ].join('\n') + '\n'

    const res = buildUnifiedDiff(before, after, 'docs/en/lektionen/lektion01.md', { contextLines: 2 })
    assert.equal(res.changed, true)
    assert.equal(res.hunks, 2)
    assert.equal(res.additions, 2)
    assert.equal(res.deletions, 2)
    assert.match(res.diffText, /^--- a\/docs\/en\/lektionen\/lektion01\.md/m)
    assert.match(res.diffText, /^\+\+\+ b\/docs\/en\/lektionen\/lektion01\.md/m)
    assert.match(res.diffText, /^@@ -1,5 \+1,5 @@/m)
    assert.match(res.diffText, /^-3$/m)
    assert.match(res.diffText, /^\+3-edited$/m)
    assert.match(res.diffText, /^\+9-added$/m)
    assert.match(res.diffText, /^-11$/m)
  })

  it('handles pure additions from empty, pure deletions to empty, trailing newline differences, and huge-rewrite fallback', () => {
    const fromEmpty = buildUnifiedDiff('', 'alpha\nbeta\n', 'docs/a.md')
    assert.equal(fromEmpty.changed, true)
    assert.equal(fromEmpty.additions, 2)
    assert.equal(fromEmpty.deletions, 0)
    assert.match(fromEmpty.diffText, /^@@ -0,0 \+1,2 @@/m)

    const toEmpty = buildUnifiedDiff('only\n', '', 'docs/a.md')
    assert.equal(toEmpty.changed, true)
    assert.equal(toEmpty.additions, 0)
    assert.equal(toEmpty.deletions, 1)
    assert.match(toEmpty.diffText, /^@@ -1,1 \+0,0 @@/m)

    const nlOnly = buildUnifiedDiff('abc', 'abc\n', 'docs/a.md')
    assert.equal(nlOnly.changed, true)
    assert.match(nlOnly.diffText, /\\ No newline at end of file/)

    // Differing trailing newlines must distinguish direction unambiguously across non-trivial diffs
    const addEofNl = buildUnifiedDiff('x\nabc', 'y\nabc\n', 'docs/a.md')
    assert.equal(addEofNl.changed, true)
    assert.equal(addEofNl.deletions, 2)
    assert.equal(addEofNl.additions, 2)
    assert.match(addEofNl.diffText, /-abc\n\\ No newline at end of file\n\+y\n\+abc$/)

    const stripEofNl = buildUnifiedDiff('x\nabc\n', 'y\nabc', 'docs/a.md')
    assert.equal(stripEofNl.changed, true)
    assert.equal(stripEofNl.deletions, 2)
    assert.equal(stripEofNl.additions, 2)
    assert.match(stripEofNl.diffText, /-abc\n\+y\n\+abc\n\\ No newline at end of file$/)

    const huge = buildUnifiedDiff('a\nb\nc\n', 'x\ny\nz\n', 'docs/a.md', { maxMatrixCells: 1 })
    assert.equal(huge.changed, true)
    assert.equal(huge.deletions, 3)
    assert.equal(huge.additions, 3)
  })

  it('handles Devanagari and IAST UTF-8 diff lines accurately', () => {
    const before = '# Lesson 1\n\n| **nāma**:brनाम |\n'
    const after = '# Lesson 1\n\n| **nāma**:brनामः |\n'
    const res = buildUnifiedDiff(before, after, 'docs/en/lektionen/lektion01.md')
    assert.equal(res.changed, true)
    assert.match(res.diffText, /^\-\| \*\*nāma\*\*:brनाम \|$/m)
    assert.match(res.diffText, /^\+\| \*\*nāma\*\*:brनामः \|$/m)
  })

  it('keeps mailto: URLs within safe length caps while preserving full Devanagari diffs when small', () => {
    const smallDiff = buildUnifiedDiff('A\n', 'B\n', 'docs/lektionen/lektion01.md')
    const smallMailto = buildMailtoUrl({
      to: 'webmaster@birchville.cc',
      repoPath: 'docs/lektionen/lektion01.md',
      downloadName: 'de-lektion01.md',
      diffResult: smallDiff
    })
    assert.equal(smallMailto.truncated, false)
    assert.ok(smallMailto.url.startsWith('mailto:webmaster@birchville.cc?subject='))
    assert.ok(smallMailto.url.length <= 1900)
    assert.match(decodeURIComponent(smallMailto.url), /\+B/)

    const bigBefore = Array.from({ length: 80 }, (_, i) => `Zeile ${i} ⟪लम्बोदर⟫`).join('\n') + '\n'
    const bigAfter = Array.from({ length: 80 }, (_, i) => `Zeile ${i} ⟪नमस्⟫ geändert`).join('\n') + '\n'
    const bigDiff = buildUnifiedDiff(bigBefore, bigAfter, 'docs/lektionen/lektion01.md')
    const bigMailto = buildMailtoUrl({
      to: 'webmaster@birchville.cc',
      repoPath: 'docs/lektionen/lektion01.md',
      downloadName: 'de-lektion01.md',
      diffResult: bigDiff,
      maxUrlLength: 1900
    })
    assert.equal(bigMailto.truncated, true)
    assert.ok(bigMailto.url.length <= 1900)
    assert.match(bigMailto.bodyText, /Diff truncated for mailto: URL length limit/)

    const tightMailto = buildMailtoUrl({
      to: 'webmaster@birchville.cc',
      repoPath: 'docs/lektionen/lektion01.md',
      downloadName: 'de-lektion01.md',
      diffResult: bigDiff,
      maxUrlLength: 450
    })
    assert.equal(tightMailto.truncated, true)
    assert.match(tightMailto.bodyText, /Diff omitted for mailto: URL length limit/)
  })

  it('builds valid CRLF RFC 5322 multipart/mixed .eml draft with full UTF-8 diff body and Base64 .md attachment', () => {
    const before = '---\ntitle: Lektion 1\n---\nAlter Text ⟪अ⟫\n'
    const after = '---\ntitle: Lektion 1\n---\nNeuer Text ⟪आ⟫ — nāma\n' + 'Langzeile ⟪देवनागरी⟫ '.repeat(12) + '\n'
    const diffResult = buildUnifiedDiff(before, after, 'docs/lektionen/lektion01.md')
    const emailBody = buildEmailBodyWithDiff({
      repoPath: 'docs/lektionen/lektion01.md',
      downloadName: 'de-lektion01.md',
      diffResult
    })
    assert.equal(emailBody.truncated, false)

    const eml = buildEmlDraft({
      to: 'webmaster@birchville.cc\r\nBcc: evil@example.com',
      subject: 'QA Correction: Lektion 1 — nāma ⟪अ⟫\nInjected: bad',
      bodyText: emailBody.bodyText,
      attachmentFilename: '../de-"lektion"01\n.md',
      attachmentContent: after,
      date: new Date('2026-12-28T12:00:00Z'),
      boundary: '----TestBoundaryXYZ'
    })

    // Strict CRLF everywhere (zero lone LF)
    assert.equal(/[^\r]\n/.test(eml), false, 'EML must use CRLF line endings everywhere')
    assert.match(eml, /^MIME-Version: 1\.0\r\n/m)
    assert.match(eml, /^To: webmaster@birchville\.cc Bcc: evil@example\.com\r\n/m)
    assert.equal(/^Injected:/m.test(eml), false, 'Header injection via CR/LF must be stripped')
    assert.match(eml, /^X-Unsent: 1\r\n/m)
    assert.match(eml, /^X-Uniform-Type-Identifier: com\.apple\.mail-draft\r\n/m)
    assert.match(eml, /^Content-Type: multipart\/mixed; boundary="----TestBoundaryXYZ"\r\n/m)
    assert.match(eml, /Content-Disposition: attachment; filename="de-lektion01\.md"/)

    // Encoded Subject header must conform to RFC 2047 word length <= 75 chars
    const subjHeaderMatch = eml.match(/^Subject: ([\s\S]*?)\r\n(?=X-Unsent:)/m)
    assert.ok(subjHeaderMatch)
    for (const encodedWord of subjHeaderMatch[1].split('\r\n ')) {
      assert.ok(encodedWord.startsWith('=?UTF-8?B?'))
      assert.ok(encodedWord.endsWith('?='))
      assert.ok(encodedWord.length <= 75, `RFC 2047 word too long: ${encodedWord.length}`)
    }

    // Parse multipart sections and verify exact Base64 UTF-8 round-trip + <=76 char wrapping
    const parts = eml.split('\r\n------TestBoundaryXYZ')
    assert.equal(parts.length, 4) // header, body part, attachment part, trailing '--\r\n'

    const bodySplit = parts[1].split('\r\n\r\n')
    const attachSplit = parts[2].split('\r\n\r\n')
    const bodyB64Lines = bodySplit[1].split('\r\n')
    const attachB64Lines = attachSplit[1].split('\r\n')

    for (const line of [...bodyB64Lines, ...attachB64Lines]) {
      assert.ok(line.length <= 76, `Base64 line exceeds 76 chars: ${line.length}`)
    }

    const decodedBody = Buffer.from(bodyB64Lines.join(''), 'base64').toString('utf8')
    const decodedAttachment = Buffer.from(attachB64Lines.join(''), 'base64').toString('utf8')

    assert.equal(decodedBody, emailBody.bodyText)
    assert.equal(decodedAttachment, after)
    assert.equal(sanitizeFilename(''), 'lesson.md')
    assert.equal(encodeMimeHeaderValue('ASCII Subject'), 'ASCII Subject')
    assert.equal(typeof encodeBase64Utf8('', 76), 'string')
  })
})
