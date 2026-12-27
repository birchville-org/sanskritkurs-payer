import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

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
    assert.match(html, /openSubmitModal\(\);\s*\n\s*await submitViaDownloadAndEmail\(\);/)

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
