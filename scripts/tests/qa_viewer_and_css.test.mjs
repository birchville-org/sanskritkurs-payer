import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..', '..')
const THEME_DIR = path.join(ROOT, 'docs', '.vitepress', 'theme')
const CUSTOM_CSS_PATH = path.join(THEME_DIR, 'custom.css')
const QA_VIEWER_PATH = path.join(ROOT, 'docs', 'public', 'qa_viewer.html')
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

describe('QA Viewer cloud load and frame handling', () => {
  it('defines getTargetLessonPath and decodeBase64Utf8 and fixes openCloudFile', () => {
    const html = fs.readFileSync(QA_VIEWER_PATH, 'utf8')
    assert.match(html, /function\s+getTargetLessonPath\s*\(/)
    assert.match(html, /function\s+decodeBase64Utf8\s*\(/)
    assert.match(html, /function\s+loadFrameUrl\s*\(/)
    assert.match(html, /window\._qaBrokerReady\s*=\s*detectQaBroker\s*\(\s*\)/)

    const openCloudMatch = html.match(/async function openCloudFile\(\)\s*\{([\s\S]*?)\n\s{8}\}\n\s{8}const KNOWN_CONTAINER_TYPES/)
    assert.ok(openCloudMatch, 'Expected openCloudFile() function body in qa_viewer.html')
    const openCloudBody = openCloudMatch[1]

    assert.match(openCloudBody, /await\s+window\._qaBrokerReady/)
    assert.match(openCloudBody, /getTargetLessonPath\(\)/)
    assert.match(openCloudBody, /decodeBase64Utf8\(/)
    assert.match(openCloudBody, /setViewMode\('edit-3col',\s*'3-Col Edit',\s*true\)/)
    assert.equal(
      /getGitHubToken\s*\(/.test(openCloudBody),
      false,
      'openCloudFile() must not force a PAT prompt for public repository reads'
    )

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

describe('Service Worker API bypass', () => {
  it('skips intercepting and caching /api/ routes', () => {
    const sw = fs.readFileSync(SW_PATH, 'utf8')
    assert.match(sw, /url\.pathname\.startsWith\('\/api\/'\)/)
    assert.match(sw, /BASE_PATH\s*\+\s*'api\/'/)
  })
})
