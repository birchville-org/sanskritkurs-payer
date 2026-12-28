---
layout: doc
title: Release Notes & Version History
description: Overview of updates, new features, and technical enhancements in the Sanskrit Course.
---

# Release Notes & Version History

Overview of releases, new features, and technical optimizations in the Sanskrit Course platform.

## 🚀 Version 3.3.0 (December 2026)

**Focus:** *QA Viewer "Submit Changes": `.eml` Mail Draft Attachment & Unified Diff in Email Body*

### ✨ Features & Fixes
- **`.eml` Mail Draft with `.md` Attachment (`docs/public/qa_submit_helpers.js`, `docs/public/qa_viewer.html`)**: Option 1 in the "Submit Changes" modal now generates an RFC 5322 `multipart/mixed` draft (`<lang>-lektionXX.eml` with `X-Unsent: 1` and `X-Uniform-Type-Identifier: com.apple.mail-draft`) embedding the edited `<lang>-lektionXX.md` file as a Base64 attachment and the full Unified Diff in the plain-text body.
- **Unified Diff in Email Body & Webmail Controls (`qa_viewer.html`, `qa_submit_helpers.js`)**: Computes a zero-dependency line diff (supporting UTF-8/Devanāgarī and frontmatter-aligned line numbers) against a persistent load-time baseline (`_baselineFullSourceText`), caps `mailto:` URLs safely at `1900` encoded chars, and adds `Open Mail App (with Diff)`, `Download .md Only`, `Copy Diff`, a collapsible preview (`details.qa-diff-details`), and `Share to Mail (with Attachment)` where Web Share Level 2 file sharing is supported.
- **Changed Images Notice (`qa_viewer.html`, `qa_help.md`)**: Documented in the submit modal and QA Help Section 1 that replaced or new binary images must be attached separately to the email along with target path, source, and license details.
- **Service Worker & Tests (`docs/public/sw.js`, `scripts/tests/qa_viewer_and_css.test.mjs`)**: Bumped `CACHE_VERSION` to `payer-v33-r1` and added unit tests covering Unified Diff edge cases, `mailto:` URL caps, RFC 2047/RFC 5322 `.eml` round-trips, and baseline preservation.

---

## 🚀 Version 3.2.0 (December 2026)

**Focus:** *Simplified Static Zero-PAT QA Viewer for External Authors & Subpath Image Fix*

### ✨ Features & Fixes
- **Static Zero-PAT QA Viewer (`docs/public/qa_viewer.html`, `qa_help.md`, `docs/en/index.md`, `README.md`)**: Replaced `Load from Cloud`, GitHub PAT prompts, and Authelia broker probing with a streamlined `Edit Lesson` -> `Submit Changes` workflow (`Cmd/Ctrl+S` and `Escape` shortcuts). External contributors can download `<lang>-lektionXX.md` with a pre-filled `mailto:webmaster@birchville.cc` link (no account required) or copy the Markdown automatically and propose a Pull Request directly via GitHub web edit (no PAT required), while retaining optional direct disk read/write (`Local ▾`) via the File System Access API.
- **Plain Typing Default (`VIM: OFF`)**: Changed the CodeMirror editor default from Vim Normal Mode to standard typing mode while preserving the optional `VIM` toggle.
- **Relative Image Paths in Legacy QA Originals (`docs/public/qa/lektion01.html` – `lektion61.html`)**: Converted all `458` root-absolute image sources (`src="/images/...`) across all 61 legacy Original HTML pages to relative paths (`src="../images/..."`) without altering Windows-1252 encoding, fixing missing images under the GitHub Pages subpath (`/sanskritkurs-payer/`).
- **Cleanup & Tests (`Dockerfile`, `nginx.conf`, `sw.js`, `scripts/tests/qa_viewer_and_css.test.mjs`)**: Removed unused `scripts/qa_auth_broker.py` and `scripts/docker-entrypoint.sh`, simplified `Dockerfile` to pure `nginx:alpine` and `nginx.conf` without `/api/qa/`, bumped Service Worker `CACHE_VERSION` to `payer-v32-r1`, and expanded automated tests for Option A and legacy image paths.

---

## 🚀 Version 3.1.1 (December 2026)

**Focus:** *QA Viewer `View (Rendered)` & `Load from Cloud` Fixes, Vue Scoped-CSS Safety & Translation Pipeline Maintenance*

### ✨ Features & Fixes
- **QA Viewer `View (Rendered)` Fix (`PayerPwaBack.vue`, `custom.css`, `PayerDictionarySettings.vue`)**: Removed unsafe `:global(...)` compound rules inside Vue `<style scoped>` blocks by moving `html.is-embedded .payer-pwa-nav` to `custom.css` and scoping dictionary dark-mode overrides under `.dark .dict-settings-group`, preventing embedded VitePress frames from collapsing (`html.is-embedded{display:none}`) and `.dark` rules from leaking globally.
- **QA Viewer `Load from Cloud` Fix (`qa_viewer.html`)**: Automatically opens `3-Col Edit` after loading a lesson, reads public GitHub repository files without forcing a PAT prompt when no broker is active (with `TextDecoder` UTF-8 decoding and `401`/rate-limit handling), aligns target path resolution via `getTargetLessonPath()`, awaits `window._qaBrokerReady`, and tracks iframe loads cleanly via `loadFrameUrl()`.
- **Service Worker (`sw.js`)**: Bumped `CACHE_VERSION` to `payer-v31-r2` and bypassed caching for `/api/` routes.
- **Translation Pipeline & CI/CD Split (`scripts/`, `.github/workflows/ci.yml`)**: Migrated CI/staging to `gh-runner.local` + `payer-staging.local`; enabled keyless LAN inference on `nyx.local:8000` (`Qwen4-35B-A3B-oQ4e-mtp`); re-enabled the 4-stage fallback cascade (Gemini Direct `gemini-4-hydrogen` -> `gemini-3.8-flash` -> `gemini-flash-latest` replacing OpenRouter, DeepL with Devanāgarī guard, Claude Sonnet 5); set `max_ph_retries` to `2` with cloud escalation on local QC failure (or fail-fast `ERROR:` when no cloud keys are configured instead of accepting degraded local output); scoped `generate_report.py` and `run_all_translations.sh` to `ACTIVE_LOCALES` (`de`, `en`) by default (`--all`/`--include-archived` opt-in), plus automated regression and pipeline unit tests (`qa_viewer_and_css.test.mjs`, `test_translation_pipeline.py`).

---

## 🚀 Version 3.1.0 (December 2026)

**Focus:** *Multi-Dictionary Selection Lookup, Script Transformation & Configurable External Portals*

### ✨ Features & Updates
- **Text Selection Dictionary Popup**: Highlighting a Sanskrit word (Devanāgarī including `⟪…⟫` or IAST across all `.vp-doc` pages) displays a compact pill below the selection (`Alt+M` / bottom bar on touch devices) that opens the dictionary popup; existing glossary links share the same view.
- **Parallel Cologne Lookups**: `PayerMwPopup.vue` and `mw-lookup.js` query **Monier-Williams (`mw`, EN)** and **Böhtlingk St. Petersburg Dictionary (`pw`, DE)** in parallel by default, with `PWG`, `CCS`, `MD`, and `AP90` toggle chips in the header, an in-memory session cache, request cancellation, and clickable base-stem chips for inflected forms (`not found`).
- **HK / Devanāgarī / IAST Conversion in Search Input**: Interactive input conversion via `IAST ⇄ देव` (`⌥⌘D`), `HK ⇄ देव` (`⌥⌘H`), and `HK → IAST`, plus automatic Harvard-Kyoto detection on search submit (`kRSNa`, `nArAyaNa`).
- **Configurable External Portal Links (`PayerDictionarySettings.vue`)**: Manage active Cologne dictionaries and custom portal templates under `/en/settings#dictionaries` with Alexis-compatible placeholders (`{native}`, `{translit}`, `{hk}`, `{slp1}`, `{query}`), explicit `Test ↗` button, `NWS Halle`, and referer-safe `DCS` link with automatic clipboard copy.
- **Service Worker**: Bumped `CACHE_VERSION` to `payer-v31-r1`.

---

## 🚀 Version 3.0.1 (December 2026)

**Focus:** *English Release Notes (`/en/release-notes`) & Option-A Release-Notes Safeguard*

### ✨ Features & Updates
- **English Release Notes (`docs/en/release-notes.md`)**: Added the complete English release history (`v3.0.0` down to `v1.6.0`), including the call for native-speaker curators (`webmaster@birchville.cc`).
- **English Navigation & Settings**: Updated the top navigation menu (`Credits`), sidebar (`Legal`) in `docs/.vitepress/locales/en.mjs`, and `docs/en/settings.md` to link directly to `/en/release-notes`.
- **Option-A Safeguard for Future Languages**: Updated `pre_push_check.py`, `bump_version.py`, and `languages.mjs` to require canonical release notes for `DE` and `EN` and enforce valid menu/settings links to `/en/release-notes` (or dedicated `docs/<lang>/release-notes.md`) whenever additional languages are enabled.

---

## 🚀 Version 3.0.0 (December 2026)

**Focus:** *Curated Bilingual Publishing (`DE` & `EN`), Archived 45 Auto-Translated Editions & PWA Forward Navigation*

### ⚠️ Breaking Change — Curated Bilingual Publication (`DE` & `EN`)
- **Curated Editions Published Exclusively**: Starting with Version 3.0.0, only the curated **German (`DE`, original)** and **English (`EN`, reviewed)** editions are built and delivered publicly (`ACTIVE_LOCALES = ['de', 'en']`).
- **45 Additional Languages Archived**: The remaining 45 automatically translated language editions remain preserved in full inside the repository under `docs/<lang>/`, but are intentionally not published publicly while they are not yet maintained and curated by native-speaker specialists in Sanskrit studies.
- **Call for Native-Speaker Curators:** *45 additional languages are available in the repository as automatic translations, but are not published publicly until they are reviewed and maintained by native-speaker Sanskrit specialists. If you are a qualified specialist interested in curating one of these language editions, please contact [webmaster@birchville.cc](mailto:webmaster@birchville.cc).*

### ✨ Features & Updates
- **PWA Forward & Back Navigation**: `PayerPwaBack.vue` and `pwa-nav.js` add a Forward button alongside the Back button in standalone PWA mode (`window.navigation` with a `sessionStorage` fallback for Safari/WebKit).
- **Settings & Archive Notice**: `PayerLanguageSettings.vue` separates curated offline languages (`DE`, `EN`) from the warning banner (with traffic warning sign icon) for the 45 archived languages, including a collapsible language overview and the English call for curators (`webmaster@birchville.cc`).
- **404 Migration Redirect**: `PayerNotFound.vue` detects requests to archived language prefixes (e.g. `/fr/...`, `/it/...`), explains the archive status, and links directly to the corresponding German and English pages.
- **Release Notes Menu Integration**: Linked `Release Notes` (`/release-notes`) in `de.mjs` and `en.mjs` from the top navigation menu (`Impressum` / `Credits`) and the sidebar (`Rechtliches` / `Legal`).
- **Service Worker & Tooling**: Bumped `CACHE_VERSION` to `payer-v30-r1` (purging stale v2.x language caches); aligned `config.mjs`, the QA Viewer, `bump_version.py`, and `pre_push_check.py` with `ACTIVE_LOCALES`.

---

## 🚀 Version 2.1.0 (December 2026)

**Focus:** *PWA Back Navigation, Curated vs. Auto-Translated Language Settings & Save Feedback Fix*

### ✨ Features & Highlights
- **PWA Navigation & UI**:
  - **Back Button in Standalone Mode**: `PayerPwaBack.vue`, `pwa-nav.js`, and slot integration via `nav-bar-content-before` in `index.mjs` enable navigating to the previous page in installed PWA mode (Navigation API with `sessionStorage` history-stack fallback for Safari/WebKit and RTL arrow mirroring).
  - **Two-Section Language Settings (`PayerLanguageSettings.vue`)**: Separates curated languages (`DE`, `EN`) from non-curated, automatically translated languages with a traffic warning sign banner and complete localization across all 18 active languages (with English fallback for non-German locales).
- **Stability & Offline Caching**:
  - **Prefetch Progress Messages Fixed**: Fixed double invocation of formatter functions in `save()` (`PayerLanguageSettings.vue`).
  - **Unified Standalone Detection & Service Worker**: `install-state.js` uses `isPwaStandalone()`; `CACHE_VERSION` in `docs/public/sw.js` bumped to `payer-v20-r3`.

---

## 🚀 Version 2.0.2 (December 2026)

**Focus:** *Landing Page Tagline & Local AI Model Notice Parity (47 Locales)*

### ✨ Updates
- **Data Integrity & Core Features**:
  - **Hero Tagline Cleanup**: Removed the parenthetical attribution `(Tüpfli's Global Village Library)` and its localized variants from `tagline` across all 47 `docs/**/index.md` landing pages (18 active + 29 archived languages).
  - **Local AI Notice**: Standardized the translation notice across all 47 landing pages on the locally operated AI model (`Qwen3.6-35B-A3B-4bit`).

---

## 🚀 Version 2.0.1 (November 2026)

**Focus:** *`:br` / `：br` Rendering Fix, Dual-Pane Dark Mode & YAGNI Cleanup*

### ✨ Features & Highlights
- **Data Integrity & Core Features**:
  - **`:br` & `：br` Line Breaks**: Added the `payer_br_fix` rule in `config.mjs` (and fallback in `qa_viewer.html`) so previously unrendered `:br` markers immediately before letters (e.g. `:brjuhu`, `:brMaskulinum`), inside lists, and full-width `：br` markers render cleanly as `<br>`.
  - **QA Viewer Day/Night Mode**: `applyThemeToFrame()` applies Light/Dark themes consistently across both panes, including original HTML (`/qa/*.html`) and the raw viewer.
- **Platform & Backend Stability**:
  - **Author Help & Service Worker**: Updated `qa_help.md` to the Dual-Target architecture (Authelia Zero-PAT Broker, LLDAP groups); bumped Service Worker `CACHE_VERSION` to `payer-v20-r2`.
  - **YAGNI Cleanup**: Removed unused semantic AI search (`search-worker.js`, `build_vector_index.py`, and 18 `vector_index*.json` files, saving 69 MB in `docs/public/`).

---

## 🚀 Version 2.0.0 (November 2026)

**Focus:** *Dual-Target GitHub Pages Migration (`/sanskritkurs-payer/`) & Authelia Zero-PAT QA Broker*

### ✨ Features & Highlights
- **Data Integrity & Core Features**:
  - **Dual-Target GitHub Pages Hosting**: Release workflow builds and deploys the static platform to `docs.birchville.org/sanskritkurs-payer/` (`github.io`) including MkDocs developer docs under `/dev-docs/`, alongside a multi-arch container image pushed to GHCR.
  - **Subpath Routing (`/sanskritkurs-payer/`)**: End-to-end `BASE_URL` and subpath support in VitePress configuration, Service Worker (`sw.js`), locale manifests, search, and 404 routing while keeping root `/` behavior intact in Docker.
- **Security & Sandbox**:
  - **Authelia Zero-PAT Broker (`scripts/qa_auth_broker.py`)**: Replaces client-side GitHub PATs in the QA Viewer. Validates Authelia `Remote-Groups`/`Remote-User`/`Remote-Email` headers, enforces `TOTALBREMSE` on `docs/lektionen/*.md` for non-admins, and sanitizes paths and headers against injection.
- **Platform & Backend Stability**:
  - **Docker & Nginx Integration**: `docker-entrypoint.sh` starts the internal broker on `127.0.0.1:8081` when `GITHUB_TOKEN` is set; Nginx proxies `/api/qa/` with `Remote-*` headers.
  - **Lockfile Parity**: Synchronized `package-lock.json` for deterministic CI builds (`npm ci`).

---

## 🚀 Version 1.10.4 (November 2026)

**Focus:** *Architecture & Ghost-Dependency Cleanup, Event-Listener & Memory-Leak Hardening, Scroll-Sync Type Safety*

### ✨ Features & Highlights
- **Platform & Backend Stability**:
  - **Dependency & Scope Cleanup**: Removed non-existent entry point (`main: index.js`); removed unused root `markdown-it` and outdated `optionalDependencies`; declared build plugins cleanly in `devDependencies`.
  - **Zombie & Legacy File Cleanup**: Deleted orphaned theme scripts (`debug.mjs`, `theme/data/topics.js`), unused locales (`zh-TW.mjs`), tracked multithread backups (`lan_translate.py.multithread`), and redundant version files (`RELEASE-NOTES-v1.6.md`).
  - **Python Pipeline Requirements**: Added a minimal, explicit `requirements.txt` for the translation and QA pipeline.
- **Performance & Rendering**:
  - **Event-Listener & Memory-Leak Hardening**: Added idempotency guard for `setupInstallCapture()` in `install-state.js` and removed redundant invocations in `PayerLanguageSettings.vue`. Properly deregistered the SW message listener in `PayerOfflineIndicator.vue` (`onUnmounted`).
  - **QA Viewer Renderer Singleton**: Cached the `markdown-it` instance for `window.render()` in the QA Viewer to avoid expensive parser re-instantiations on every keystroke.
- **Data Integrity & Core Features**:
  - **Scroll-Sync Type Safety**: Null-safe checks (`e.data?.type`) and numeric type validation on `pct` / `top` in `index.mjs` and `qa_viewer.html` prevent unintended jumps to the top of the page.
  - **Architecture Boundaries**: Excluded internal Markdown documents (`ARCHITECTURE.md`, `METHODIK_BOXENSYSTEM.md`, `public/**`) from compiled VitePress routes.
  - **Localization**: Corrected the French 404 back link from German text to `Retour à l'accueil`.

---

## 🚀 Version 1.10.3 (November 2026)

**Focus:** *Architecture & Performance Optimization: 98% CSS Bundle Reduction, 60% Smaller Build Footprint, Dependency & Zombie Cleanup*

### ✨ Features & Highlights
- **Performance & Rendering**:
  - **98% CSS Bundle Reduction**: Disabled redundant per-page style injection (`injectStyles: false`) in `markdown-it-extensible`. The global CSS bundle shrank from 9.56 MB to 176 KB.
  - **Site Metadata Chunking (`metaChunk: true`)**: Extracting hash maps and site metadata into a shared chunk and excluding internal QA logs reduced the `dist/` volume by ~770 MB (from 1.3 GB to 529 MB).
  - **Scroll-Sync Throttling**: Throttled the iframe scroll listener in the QA Viewer via `requestAnimationFrame` and passive event listeners to prevent layout thrashing.
- **Platform & Backend Stability**:
  - **Dependency Cleanup**: Removed 9 unused libraries (`chrome-remote-interface`, `iconv-lite`, `turndown`, `turndown-plugin-gfm`, `markdown-it-container`, `jsdom`, `pdf-lib`, `playwright`, `puppeteer`) and pruned obsolete scripts in `package.json`.
  - **Zombie Code Removal**: Deleted unused components (`PayerNavButton.vue`, `PayerWidthSelector.vue`), orphaned directories (`docs/de/pwa-guide.md`), and dead search routines (`dotProduct`).
  - **Optimized `buildEnd` Hook**: Limited copying Markdown files into `dist/` to active locales, eliminating thousands of redundant I/O operations.
  - **Manifest Cleanup**: Excluded internal QA files from `manifest-de.json`.
- **Data Integrity & Core Features**:
  - **QA Viewer Typography & Sync**: Aligned font stack with the Birchville Scholarly Synthesis standard (`STIX Two Text`, `Murty Sanskrit`, `Noto Serif Devanagari`), updated to `markdown-it-extensible@1.4.2`, and normalized line spacing in verse and center blocks.
  - **Locale-Aware Routing in Semantic Search**: Clean language-prefix and clean-URL navigation.

---

## 🚀 Version 1.10.2 (October 2026)

**Focus:** *Tauri Deprecation, Web/PWA Hosting Migration & Table Line Break Fixes (`:br`)*

### ✨ Features & Highlights
- **Platform & Backend Stability**:
  - **Tauri Desktop Wrapper Removed**: Completely removed the deprecated `src-tauri/` desktop wrapper and cleaned up configurations and build scripts (`config.mjs`, `locale-filter.js`, `package.json`, `.gitignore`). The platform now focuses exclusively on Web and PWA.
- **Data Integrity & Core Features**:
  - **Table Line Breaks (`:br`)**: Upgraded to `markdown-it-extensible@1.4.2`. Resolved regex edge cases inside table cells so `:br` renders reliably as `<br>` immediately before digits (e.g. verb classes `:br5 P`) and immediately after word characters (e.g. `root:br`).

---

## 🚀 Version 1.10.1 (October 2026)

**Focus:** *Removal of Course PDFs & EPUBs across Repo, Releases & Pipeline + 18th Active Language (Telugu / te-IN)*

### ✨ Features & Highlights
- **Platform & Backend Stability**:
  - **Complete Exclusion of Course PDFs & EPUBs**: Removed all generated course PDFs and EPUBs (`dist_exports/`, GitHub Releases, test PDFs) and deleted export scripts (`export_pdf_epub.py`, `export_vitepress_pdf.js`, `generate_pdf.js`, `export_typst_*`). Strictly excluded `**/*.pdf` and `**/*.epub` in VitePress (`srcExclude`), Docker (`.dockerignore`), and Git (`.gitignore`).
- **Data Integrity & Core Features**:
  - **18th Active Language (Telugu / te-IN)**: Full translation and activation of the Sanskrit course in Telugu (61 lessons, 57 exercise files, 11 script lessons, table of contents, and vocabulary list).
  - **Telugu Glossary (`docs/te/lektionen/glossar.md`)**: Automated generation of 778 glossary entries in dual script (IAST and Telugu script via `indic_transliteration`).
  - **Telugu Topic Index (`docs/te/themen.md`)**: Full localization of the grammar index page in Telugu (`వ్యాకరణ పట్టిక`).
  - **VitePress Locale Integration**: Complete configuration of `docs/.vitepress/locales/te.mjs`, inclusion in `ACTIVE_LOCALES`, and integration into the QA Viewer (`qa_viewer.html`).
- **Performance & Rendering**:
  - **`PayerDocFooter.vue` Refactoring**: Replaced a 170-line `if / else if` chain with a compact declarative `TITLE_TERMS` lookup map using `.replaceAll()`. Added Telugu (`te`) and Czech (`cs`); removed excluded ancient languages (`arc`, `cop`).
  - **Single Source of Truth for Topic Indexes**: Replaced stale hardcoded locale lists in `topics.data.js`, `PayerTopicIndex.vue`, and `PayerRelatedLessons.vue` with direct imports of `ACTIVE_LOCALES` from `languages.mjs`.
- **Security & Sandbox**:
  - **Language Settings Cleanup**: Full localization for Telugu and Czech in `PayerLanguageSettings.vue`. Removed dead feedback code and unused fallbacks.
  - **Link Consistency**: Fixed internal documentation links in `settings.md` to canonical paths.
- **Platform & Backend Stability**:
  - **SSG Manifest Generation**: Clean integration of `manifest-te.json` with 142 generated URLs in the VitePress post-build.
  - **Pre-Push Verification**: Validated all 18 active language editions against strict QA and Translation Memory criteria.

---

## 🚀 Version 1.9.1 (October 2026)

**Focus:** *82% Asset & Build Footprint Reduction, 17 Published Core Locales with Contact Dispatch, Open Graph Mail Capsules & Local Storage Sanitization*

### ✨ Features & Highlights
- **Performance & Rendering**:
  - **82.4% SSG Build Footprint Reduction**: Reduced `dist/` size from 709 MB to ~125 MB to enable full hosting on GitHub Pages and CDNs.
  - **QA Viewer WebP Migration**: Converted uncompressed lesson scans and Devanāgarī charts from PNG to optimized WebP (compressed from 33 MB to 6 MB).
  - **Vector Search Index Optimization**: Compacted MiniSearch indexes for published core locales.
- **Data Integrity & Core Features**:
  - **Focus on 17 Published Core Locales**: Published German (DE), English (EN), French (FR), Italian (IT), Romansh (RM), Spanish (ES), Modern Greek (EL), Czech (CS), Hindi (HI), Tamil (TA), Arabic (AR), Hebrew (HE), Russian (RU), Ukrainian (UK), Indonesian (ID), Simplified Chinese (zh-CN), and Traditional Chinese (ZH).
  - **Contact Notice in Language Settings**: Displayed contact notice pointing to `webmaster@birchville.org` for additional unpublished languages.
  - **Open Graph & Apple Mail Capsules**: Compact Open Graph icons and standardized meta tags for clean link previews in mail clients and messengers.
- **Security & Sandbox**:
  - **LocalStorage Hardening**: Automatic cleanup of outdated or unpublished locale selections from browser `localStorage`.
  - **XSS Prevention**: Rendered notice strings in the language modal via native text nodes without `v-html`.
  - **Strict URL Parsing**: Exact segment detection for regional locale codes (`zh-CN`).
- **Platform & Backend Stability**:
  - **Clean Artifact Generation**: Excluded uncompiled raw Markdown files from output directories in `dist/`.
  - **Czech (`cs`) Navigation**: Seamless sidebar and navigation integration for Czech.

---

## 🚀 Version 1.8.14 (October 2026)

**Focus:** *Scholarly Synthesis v2 Box System Migration (6,392 Files), Container Taxonomy Consolidation, markdown-it-extensible 1.4.0 & Native Navbar Restoration*

### ✨ Features & Highlights
- **Scholarly Synthesis v2 Box System (6,392 Files)**:
  - Migrated all 61 lessons, 57 exercise files, 11 script lessons, tables of contents, and vocabulary lists across German and all 46 active target languages to the consolidated 6-container minimal set (`grammar-box`, `warning-box`, `note-box`, `verse-box`, `indent`, `media`) per `docs/METHODIK_BOXENSYSTEM.md`.
  - 100% text and segment preservation across all 6,392 files (verified by automated diff gate), keeping all existing translations and Translation Memory caches intact.
  - Cross-language separation of grammar rule boxes and examples (`::: grammar-box` + `::: indent`) and cleanup of historical container and blockquote artifacts (`scripts/transform_lang_v2.py`).
- **Typography, Renderer & QA Viewer (`markdown-it-extensible@1.4.0`)**:
  - Introduced `::: warning-box` (Scholarly Terracotta `#ea580c`) replacing the purple `::: important` warning sign, plus `::: verse-box` for Ślokas, Mantras, and metrical schemes.
  - Added backwards-compatible aliasing for legacy containers (`important` -> `warning-box`, `literatur-box` -> `note-box`, `compact` -> `verse-box`) in `docs/.vitepress/config.mjs` and `docs/public/qa_viewer.html`.
  - Updated CodeMirror 6 container decorations, snippet toolbar, and quick reference (`docs/public/qa_help.md`).
- **Navigation & Portal**:
  - Restored native VitePress top navigation and removed the redundant hamburger menu (`BirchvilleNavDrawer`).
  - Aligned the documentation portal (`site_docs/`) with the Birchville Scholarly Synthesis standard featuring Curation Badge and Quick-Access Grid.

---

## 🚀 Version 1.8.13 (October 2026)

**Focus:** *Universal Slide-Over Navigation Drawer, Birchville Scholarly Synthesis Design Tokens, markdown-it-extensible 1.3.2 Security & Nesting Protection*

### ✨ Features & Highlights
- **Universal Slide-Over Navigation Drawer**:
  - Added interactive slide-over drawer (`BirchvilleNavDrawer.vue`) for seamless navigation on desktop and mobile devices.
  - Complete focus management (focus-trap prevention via `:inert`, `visibility: hidden`, `role="dialog"`, `aria-modal="true"`, and automatic focus restoration to the menu toggle).
  - Quick direct access to Course TOC, Grammar Systematics, Vocabulary List, QA Viewer, and Birchville network resources.
- **Birchville "Scholarly Synthesis" Standard**:
  - Integrated standardized design tokens and frosted-glass header (`backdrop-filter: blur(14px)`).
  - Placed Birchville crest (`/birchville_logo.png`) in header and drawer head.
  - Theme-adaptive palette for Light Mode (Warm Ivory & Deep Ink) and Dark Mode (Illuminated Manuscript by Candlelight).
- **Security & Parser Hardening (`markdown-it-extensible@1.3.2`)**:
  - Strict XSS protection via HTML escaping on custom container titles.
  - Attribute and tag-injection protection for all block containers and inline directives.
  - Nesting-stack protection (`nesting.js`): unknown containers no longer prematurely close outer blocks.
  - Robust regex guards preventing false positives on timestamps and URLs.
- **Documentation & Portal Links**:
  - Updated repository and issue links to the `birchville-org` GitHub organization.
  - Added prominent direct links to the online course, portal, and homelab in README.

---

## 🚀 Version 1.8.12 (October 2026)

**Focus:** *CodeMirror 6 Editor Migration, Footnote & Deflist Rendering, Silent Auto-Repair State Preservation*

### ✨ Features & Highlights
- **QA Viewer Editor Upgrade (CodeMirror 6)**:
  - Full migration from CodeMirror 5 (CDN) to a fast local CodeMirror 6 bundle (`docs/public/qa_editor.js`, esbuild).
  - Native CM6 StateFields and dynamic decorations for container nesting (`::: grammar-box`, etc.).
  - Line-number offsetting, Vim keymap compartment, and decoupled editor lifecycle management.
- **Academic Footnotes & Definition Lists**:
  - Integrated `markdown-it-footnote` and `markdown-it-deflist` into the VitePress build (`config.mjs`) and the client-side QA Viewer renderer (`qa_viewer.html`).
  - Scoped CSS styles for `.footnotes`, `.footnote-backref`, `<dt>`, and `<dd>` in Light and Dark themes.
- **Silent Auto-Repair State Preservation**:
  - Preserved cursor position (`selection`) and scroll position (`scrollDOM`) seamlessly during automatic table and container syntax cleanup on save.
- **Documentation & Stability**:
  - Updated quick syntax reference in `docs/public/qa_help.md`.

---

## 🚀 Version 1.8.11 (October 2026)

**Focus:** *markdown-it-extensible 1.3.0 Integration & Container Nesting Normalization*

### ✨ Features & Highlights
- **Container Nesting Normalization (`markdown-it-extensible@1.3.0`)**:
  - Automatic rewriting of container hierarchies for nested boxes (`autoNesting`) so outer boxes strictly use more colons than inner boxes.
  - Prevents premature closing of parent containers on equal-colon fences.
  - Eliminated child margin stacking (`margin-top: 0` on `:first-child`, `margin-bottom: 0` on `:last-child`) across all titleless container types.
  - Full suppression of empty title brackets (`[]`) and empty paragraphs (`p:empty`) inside containers.
- **Cleanup**:
  - Removed the obsolete local directory `packages/vitepress-plugin-scholarly`.

---

## 🚀 Version 1.8.10 (September 2026)

**Focus:** *Documentation Portal & GitHub Pages Deployment (`mkdocs-material` & `mkdocs-static-i18n`), Bilingual System Architecture & Pipeline Guides*

### ✨ Features & Highlights
- **Official Documentation Portal on GitHub Pages**:
  - Deployed bilingual project documentation portal (DE/EN) to [birchville-org.github.io/sanskritkurs-payer](https://birchville-org.github.io/sanskritkurs-payer/) analogous to `AlexandriaSandwich` and `boethlingk`.
  - Configured MkDocs with Material theme (`blue grey` / `teal`), responsive tabs, search, and language switching.
  - Isolated documentation directory in `site_docs/` to prevent interference with the VitePress interactive course.
- **Bilingual Technical Guides**:
  - Comprehensive documentation covering Distributed 3-Node Topology (`nike.local`, `nyx.local`, `nataraja.local`), Mermaid system diagrams, and Concurrency constraints.
  - Detailed specifications of Weg B AI translation pipeline, cryptographic TM caching, and Devanāgarī protection filters.
  - Quantitative benchmark analysis (248.3 GPU hours) and Three-Tier Exclusion Framework.
  - PWA architecture, language-partitioned caching, and Docker/Desktop deployment guides.
- **Automated CI/CD Workflow**:
  - Added `.github/workflows/docs.yml` for automated MkDocs builds and deployment to the `gh-pages` branch upon pushes to `main`.

---

## 🚀 Version 1.8.9 (September 2026)

**Focus:** *Container Parser Hardening (`markdown-it-extensible@1.2.2`), QA Viewer Editor-Preview Parity & Cross-Platform Build Optimizations*

### ✨ Features & Highlights
- **Container Prefix Collision Resolution (`grammar-box2`)**:
  - Eliminated a critical parsing collision in `markdown-it-extensible` where prefix containers (e.g. `grammar-box`) intercepted and falsely consumed more specific containers (e.g. `grammar-box2`).
  - Hardened container matching regex (`^\s*${box}(?:\s+(.*)|(?=\[)(.*))?$`) and enforced longest-first container registration order.
  - Upgraded project dependencies to `markdown-it-extensible@1.2.2` and aligned `qa_viewer.html` and `docs/.vitepress/config.mjs`.
  - Refined editor preview CSS for `.grammar-box2` in `qa_viewer.html` (font-weight normalization, title hiding parity with `custom.css`).
- **Build & Desktop Optimization**:
  - Enhanced Windows cross-platform compatibility for translation lock management (`lock.py`) and git pre-push hooks.
  - Streamlined desktop distribution build with selective VitePress compilation.

---

## 🚀 Version 1.8.8 (September 2026)

**Focus:** *Multi-Locale Glossary IAST Repair & Generator Hardening, Bulgarian Navigation Polish & Sidebar Deduplication*

### ✨ Features & Highlights
- **Universal Sanskrit Glossary IAST Column Repair across All 43 Locales**:
  - Hardened `scripts/gen_glossar.py` to enforce `indic_transliteration` with a fail-fast runtime check, preventing silent degraded executions without transliteration libraries.
  - Eliminated the fallback bug where missing IAST romanizations dumped raw Devanagari text into the IAST table column (`iast = deva_to_iast(deva) or ""`).
  - Batch-regenerated all 43 localized glossaries (`docs/*/lektionen/glossar.md`), fixing over 27,000 table rows: every lemma now renders valid IAST romanization linked to the Cologne Monier-Williams Sanskrit-English Dictionary (`https://www.sanskrit-lexicon.uni-koeln.de/...`).
  - Enhanced configuration handling in `gen_glossar.py` to automatically detect and preserve localized page titles and table column headers across all target languages.
  - Safeguarded the German master source (`docs/lektionen/glossar.md`) from unintended batch overwrites.
- **Bulgarian Navigation & Sidebar Deduplication**:
  - Resolved duplicate menu entries in `docs/.vitepress/locales/bg.mjs` where both the vocabulary list and alphabetical glossary were labeled with the duplicate term for glossary (Rechnik).
  - Renamed the vocabulary list entry to the canonical phrase for word list (Spisuk na dumite), matching the document heading and eliminating sidebar navigation ambiguity.

---

## 🚀 Version 1.8.7 (September 2026)

**Focus:** *English Residue Detection Gate, Language Switcher UX & Dropdown Scrolling, Polytonic Greek Typography & Multi-Locale Convergence*

### ✨ Features & Highlights
- **Universal English Residue QA Gate**:
  - Extended `scripts/translation_qa.py` with Lingua-based statistical language detection and stopword verification for residual English content in all languages where English is not an allowed fallback.
  - Added robust regex patterns targeting unlocalized exercise headers (`Word Forms`, `Verb Forms`, `Translation Exercise`, `Reading Exercise`, `Writing Exercise`) with optional alphabetic section prefixes.
  - Implemented automatic media container stripping (`::: media ... :::`) in LID pre-processing to eliminate false alarms from English attribution/Flickr citations.
- **Language Switcher UX & Dropdown Scrolling**:
  - Added scrolling containment (`max-height: min(75vh, 550px)`, `overflow-y: auto`, `overscroll-behavior: contain`) to the language switcher menu, preventing the main page background from scrolling when browsing long locale lists.
  - Synchronized language switcher options dynamically with active locales configured in Settings (`payer_active_locales`), defaulting to all available languages when unconfigured.
- **Polytonic Greek Typography Enhancement**:
  - Configured high-fidelity font stacks prioritizing `EB Garamond` and `Gentium Plus` for Ancient Greek (`grc`) and Modern Greek (`el-GR`), ensuring authentic rendering of polytonic diacritics and eta characters without browser synthetic bold distortion.
- **Multi-Locale Translation Convergence**:
  - Healed untranslated exercise headings, instructions, and vocabulary glosses across Lithuanian (`lt`), Serbo-Croatian (`sh`), Slovenian (`sl`), Polish (`pl`), and Portuguese (`pt`).
  - Fully translated the offline PWA guide into Hebrew (`docs/he/pwa-guide.md`).
  - Restored broken lesson 51 structures in Lithuanian and cleanly re-assembled `docs/lt/lektionen/wortliste.md`.
- **Translation Prompt Hardening**:
  - Updated LLM system instructions in `scripts/translation/client.py` to mandate complete localization of all subheadings and strictly disallow English fallback translations for non-English targets.

---

## 🚀 Version 1.8.6 (September 2026)

**Focus:** *QA Viewer & Editor Architecture, Navigation Parity across 38 Locales, Staging CI/CD Infrastructure & Nordic Polish*

### ✨ Features & Highlights
- **Interactive QA Viewer & Editor Preview Overhaul**:
  - Fully restored table borders and cell styling in the live preview for multimd tables, headerless tables, and compact tables.
  - Repaired SVG alert icons in editor preview and fixed CSS isolation for `.editor-preview`.
  - Smart `END QA` exit routing: returns directly to the active language homepage or origin lesson instead of hardcoded German root.
  - Robust initial context detection supporting URL parameters (`?lang=...&lesson=...`), document referrer, and local storage state.
- **Universal Navbar Parity & Dynamic Link Synchronization**:
  - Standardized the navbar `QA` label across all 38 locale configurations (`docs/.vitepress/locales/*.mjs`), eliminating mistranslations and ensuring full navbar visibility.
  - Proactive link synchronization in `theme/index.mjs` ensuring all QA links carry the current language and lesson context on mount, route transitions, and user interactions.
- **Nordic Localization & Structural Heading Convergence**:
  - Comprehensive localization and navigation cleanup across Norwegian (`no`), Swedish (`sv`), Icelandic (`is`), and Danish (`da`).
  - Strict enforcement of target-language headings in the translation pipeline and QA gate, purging residual untranslated headings.
- **CI/CD & Staging Server Resilience**:
  - Decoupled staging deployments into persistent containers managed via systemd user services on `nataraja`, guaranteeing zero downtime during builds.
  - Optimized container lifecycle, port collision protection, and nginx clean-URL routing configuration.
- **Parser & Syntax Robustness**:
  - Normalized signal-red syntax (`:sig[...]`) with parser auto-recovery for missing leading colons.
  - Updated container nesting documentation in `docs/public/qa_help.md`.

---

## 🚀 Version 1.8.4 (September 2026)

**Focus:** *100% Quality Convergence across All 48 Target Languages, Stopword Calibrations & Release Sync Automation*

### ✨ Features & Highlights
- **100.0% Complete Sanskrit Translation across All 48 Locales**: Healed, verified, and locked the entire 140-lesson corpus across the final wave of languages (`cs`, `hy`, `da`, `af`, `si`, `am`, `sv`, `sl`, `zu`, `fa`, `gez`, `et`). All 48 target languages now stand at 140/140 clean files (6,720 localized files, 0 fallbacks, 0 pipeline queue).
- **QA & Stopword Calibrations**: Adjusted the QA false-positive detection filters in `scripts/translation_qa.py` where native target-language words overlap with German stopwords (such as Afrikaans `die` and Danish `der`/`den`).
- **Autonomous Healing Normalizations**: Extended script validation and structural header/caption normalizations for Amharic (`am`) and Persian (`fa`) in `scripts/autonomous_healer.py`.
- **Automated Locale Version Synchronization**: Integrated `scripts/bump_version.py` into the core verification gate, guaranteeing that version metadata across all 49 index and settings pages stays perfectly synchronized with `package.json`.

---

## 🚀 Version 1.8.3 (September 2026)

**Focus:** *100% Completion Milestone across 48 Target Languages, Addition of Estonian & isiZulu, Autonomous Healing Architecture*

### ✨ Features & Highlights
- **100% Completion Milestone (0 Fallbacks)**: All 48 supported target languages (`en`, `it`, `es`, `fr`, `ru`, `uk`, `rm`, `ar`, `fi`, `ta`, `pa`, `la`, `id`, `th`, `hi`, `el`, `grc`, `ro`, `he`, `hu`, `zh-CN`, `am`, `pt`, `af`, `nl`, `fa`, `lt`, `sh`, `sq`, `bg`, `zh`, `tr`, `vi`, `pl`, `cs`, `sk`, `sl`, `ka`, `hy`, `si`, `te`, `da`, `no`, `sv`, `is`, `gez`, `et`, `zu`) have achieved 100.0% completion without fallbacks (140/140 files clean each, totaling 6,860 clean localized markdown files).
- **Estonian (`et`) Addition**: Integrated, localized, and fully translated with native Estonian grammar conventions (`# Harjutus`, `Pildi allikas:`, `Joonis:`).
- **isiZulu (`zu`) Addition**: Integrated, localized, and fully translated with native isiZulu grammar conventions (`# Isivivinyo`, `Umthombo wesithombe:`, `Umfanekiso:`).
- **Ge'ez (`gez`) & Bulgarian (`bg`) Completion**: Ge'ez (`gez`) healed and verified to 100% with Ethiopic script integrity; Bulgarian (`bg`) fully restored and validated.
- **Autonomous Multi-Worker Healer Pipeline**: Production deployment of `scripts/autonomous_healer.py` with multi-process safe PID isolation, forward/reverse bidirectional queue resolution, and strict Lingua verification gates (`is_file_fallback`).
- **Repository Optimization**: Streamlined project scope by purging non-viable ancient and dialectal corpora (`cop`, `akk`, `arc`, `gsw`), focusing computational and philological resources exclusively on supported living languages.
- **Full QA-Viewer & Navigation Parity**: Interactive QA Viewer (`docs/public/qa_viewer.html`) and VitePress configuration updated to full 49-locale parity with dynamic sidebar and theme generation.

---

## 🚀 Version 1.7.0 (August 2026)

**Focus:** *100% Completion in Key Target Locales, Offline-First PWA & UI Polish*

### ✨ Features & Highlights
- **100% Completion without Fallbacks**: English (`en`) and Russian (`ru`) locales are 100% clean translated (136/136 files, 0 fallbacks) and write-locked.
- **Full UI Localization (SSOT)**: All navigation and control elements (Previous/Next Lesson, Exercises, Table of Contents) are dynamically served across all active locales from a single source of truth.
- **Typography & Quality Assurance**: Upright Devanāgarī typography without italic distortion, unentangled signal-red tags, and sanitized prose across all completed language versions.
- **PWA & Offline-First**: Complete offline capability for all course content across active language versions.
- **Design & Layout**: Refined Hero presentation and feature card layouts without unwanted top divider lines.

---

## 🛠 Version 1.6.1 (July 2026)

**Focus:** *QA-Viewer Parity & Sidebar Integrity*

- **QA-Viewer Synchronization**: `#left-lang` and `#right-lang` in `qa_viewer.html` match `config.mjs` locales exactly.
- **Sidebar Grouping**: Fixed nesting regressions in lesson and chapter overviews.
- **Container Syntax**: Rigorous validation and enforcement of nested `grammar-box` containers.

---

## ⚙️ Version 1.6.0 (July 2026)

**Focus:** *Surgical Fallback Repair & System Stability*

- **Surgical Fallback Logic**: Automatic block-by-block re-translation of incomplete chunks.
- **Integrity Checks**: Automated pre-push build gate to prevent corrupted markdown files from entering the repository.
- **Wordlists & Glossary**: Complete synchronization of all wordlists and terminology definitions across modular libraries.
