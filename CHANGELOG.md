# Revision History (Changelog)

Alle wesentlichen Änderungen in diesem Projekt werden in dieser Datei nachgehalten.
Wir orientieren uns am Prinzip des [Semantic Versioning](https://semver.org/lang/de/).

## [3.2.0] - 2026-12-27
### Geändert
- **Statischer Zero-PAT QA-Viewer (`docs/public/qa_viewer.html`, `docs/public/qa_help.md`, `docs/en/index.md`, `README.md`)**: `Load from Cloud`, GitHub-PAT-Prompt und `/api/qa/*`-Probing entfernt; durch einheitlichen Ablauf `Edit Lesson` -> `Submit Changes` (`Download & Email` an `webmaster@birchville.cc` oder Zero-PAT GitHub-Web-PR mit automatischer Zwischenablage-Kopie sowie optionalem `Local ▾` File-System-Zugriff) ersetzt.
- **Editor-Standard (`docs/public/qa_viewer.html`)**: Vim-Modus auf `VIM: OFF` als Standard geändert; `Cmd/Ctrl+S` öffnet das Einreichen bzw. speichert direkt bei geöffnetem lokalem Datei-Handle, `Escape` schliesst Modals.
- **Docker & Nginx (`Dockerfile`, `nginx.conf`, entfernt `scripts/qa_auth_broker.py`, `scripts/docker-entrypoint.sh`)**: Auf reines statisches `nginx:alpine`-Hosting ohne Python3 und `/api/qa/`-Proxy reduziert.
- **Service Worker (`docs/public/sw.js`)**: `CACHE_VERSION` auf `payer-v32-r1` erhöht.

### Behoben
- **Original-HTML-Bildpfade auf Subpath-Hosting (`docs/public/qa/lektion01.html` – `lektion61.html`)**: Alle 458 `src="/images/`-Pfade in den 61 Original-HTML-Lektionen byte-erhaltend auf `src="../images/` umgestellt.

### Hinzugefügt
- **Automatisierte Tests (`scripts/tests/qa_viewer_and_css.test.mjs`)**: Prüfungen auf Option-A-Workflow, `VIM: OFF`-Standard, Entfernung von `/api/qa/` und `github_pat` sowie relative `../images/`-Pfade in allen 61 `qa/lektion*.html`-Dateien.

## [3.1.1] - 2026-12-27
### Behoben
- **QA Viewer `View (Rendered)` (`PayerPwaBack.vue`, `custom.css`, `PayerDictionarySettings.vue`)**: Unsichere `:global(...)`-Selektoren aus `<style scoped>` entfernt; `html.is-embedded .payer-pwa-nav` nach `custom.css` verlagert und Dark-Mode-Regeln auf `.dark .dict-settings-group` beschränkt, sodass eingebettete Lektionen sichtbar bleiben und `.dark`-Styles nicht global lecken.
- **QA Viewer `Load from Cloud` (`docs/public/qa_viewer.html`)**: Automatischer Wechsel nach `3-Col Edit` beim Cloud-Laden, anonymer Lesezugriff auf das öffentliche GitHub-Repo ohne PAT-Zwang (inkl. `TextDecoder` UTF-8-Dekodierung, `401`-Fallback und Rate-Limit-Meldung), einheitliche Pfadwahl (`getTargetLessonPath()`), Abwarten von `window._qaBrokerReady` sowie sauberes Frame-Tracking (`loadFrameUrl()`).

### Geändert
- **CI/CD- & Staging-Migration (`.github/workflows/ci.yml`)**: Staging-Builds auf Self-Hosted Proxmox-LXC `gh-runner.local` (`gh-runner-pve4`) mit `uv` + `rsync` nach `payer-staging.local:8080` umgestellt.
- **Service Worker (`docs/public/sw.js`)**: `CACHE_VERSION` auf `payer-v31-r2` erhöht und `/api/`-Requests vom SW-Interzeptor ausgenommen.
- **Übersetzungspipeline (`scripts/translation/`, `scripts/generate_report.py`, `scripts/run_all_translations.sh`)**: Schlüssellose LAN-Inferenz auf `nyx.local:8000` (`Qwen4-35B-A3B-oQ4e-mtp`); reaktivierte Cloud-Fallback-Kaskade (Stufe 2 Gemini Direct mit `gemini-4-hydrogen` -> `gemini-3.8-flash` -> `gemini-flash-latest` statt OpenRouter, Stufe 3 DeepL mit Devanāgarī-Schutz, Stufe 4 Claude Sonnet 5); `max_ph_retries` auf `2` angepasst; bei finalem lokalem QC-Fehlschlag Eskalation in die Cloud-Fallbacks (oder expliziter `ERROR:`-Abbruch ohne gesetzte API-Keys statt Übernahme fehlerhafter lokaler Outputs); Standardfokus von `generate_report.py` und `run_all_translations.sh` auf `ACTIVE_LOCALES` (`de`, `en`) mit `--all` / `--include-archived`-Opt-in.

### Hinzugefügt
- **Automatisierte Tests (`scripts/tests/`)**: Regressionssuite `qa_viewer_and_css.test.mjs` (4 Prüfungen zu Vue-SFC-Scoped-CSS, QA Viewer und SW) sowie Pipeline-Testsuite `test_translation_pipeline.py` (7 Tests).

## [3.1.0] - 2026-12-20
### Hinzugefügt
- **Wörterbuch-Abfrage per Textmarkierung (`PayerMwPopup.vue`, `mw-lookup.js`)**: Schwebende Pill unterhalb markierter Sanskrit-Wörter auf allen `.vp-doc`-Seiten (inkl. Touch-Balken und `Alt+M`-Shortcut) sowie parallele Inline-Abfragen an Cologne `MW` + `PW` (plus `PWG`, `CCS`, `MD`, `AP90` per Chip), Session-Cache und klickbare Stammvorschläge bei flektierten Formen.
- **Schriftumwandlung in der Suchleiste (`mw-lookup.js`, `PayerMwPopup.vue`)**: Konvertierungs-Buttons (`IAST ⇄ देव` / `⌥⌘D`, `HK ⇄ देव` / `⌥⌘H`, `HK → IAST`), reine Devanāgarī/IAST/HK/SLP1-Transliteration und HK-Erkennung im Suchfeld.
- **Konfigurierbare Wörterbuch-Quellen (`PayerDictionarySettings.vue`, `dict-settings.js`, `PayerLanguageSettings.vue`)**: Auswahl paralleler Cologne-Wörterbücher und konfigurierbarer externer Link-Vorlagen (`{native}`, `{translit}`, `{hk}`, `{slp1}`, `{query}`) unter `#dictionaries` mit `Testen ↗`- / `Test ↗`-Button, `NWS Halle` und referer-sicherem `DCS`-Link samt automatischer Zwischenablage-Kopie.
- **Automatisierte Tests (`scripts/tests/mw_lookup.test.mjs`)**: 16 `node --test`-Prüfungen für Normalisierung, Transliteration, Stammvorschläge, Cologne-URLs und Vorlagen-Validierung.

### Geändert
- **Service Worker (`docs/public/sw.js`)**: `CACHE_VERSION` auf `payer-v31-r1` erhöht.

## [3.0.1] - 2026-12-15
### Hinzugefügt
- **Englische Release Notes (`docs/en/release-notes.md`)**: Vollständige englische Versionshistorie (`v3.0.0` bis `v1.6.0`) inklusive Kuratoren-Aufruf (`webmaster@birchville.cc`).
- **Option-A-Absicherung (`pre_push_check.py`, `bump_version.py`, `languages.mjs`)**: Verlangt kanonische `release-notes.md` für `DE` und `EN` und prüft bzw. korrigiert Menü-, Sidebar- und Settings-Links für aktive und künftig aktivierte Sprachen auf `/en/release-notes` (oder eigene `docs/<lang>/release-notes.md`).

### Behoben
- **Englische Release-Notes-Links (`docs/.vitepress/locales/en.mjs`, `docs/en/settings.md`)**: Links unter `Credits`, `Legal` und in den Einstellungen auf `/en/release-notes` korrigiert.

## [3.0.0] - 2026-12-11
### Geändert (Breaking)
- **Kuratierte Publikation (`DE` & `EN`)**: `ACTIVE_LOCALES` und `DEFAULT_LOCALES` in `docs/.vitepress/languages.mjs` auf `['de', 'en']` beschränkt; `config.mjs` schliesst alle 45 archivierten Sprachen (`ARCHIVED_LOCALES`) aus Build, Suche und PWA-Manifesten aus.
- **45 weitere Sprachen archiviert**: Die weiteren 45 automatisch übersetzten Sprachfassungen bleiben im Repository unter `docs/<lang>/` archiviert, werden jedoch nicht öffentlich publiziert, solange keine Betreuung durch muttersprachliche Fachpersonen erfolgt. *Call for Native-Speaker Curators:* 45 additional languages are available in the repository as automatic translations, but are not published publicly until they are reviewed and maintained by native-speaker Sanskrit specialists — interested specialists may contact `webmaster@birchville.cc`.
- **Einstellungen (`PayerLanguageSettings.vue`)**: Offline-Auswahl auf `DE`/`EN` fokussiert; Verkehrsschild-Hinweis auf die 45 archivierten Übersetzungen, aufklappbare Übersicht und englischer Kuratoren-Aufruf (`webmaster@birchville.cc`).
- **Service Worker (`docs/public/sw.js`)**: `CACHE_VERSION` auf `payer-v30-r1` erhöht und `ALLOWED_LOCALES` auf `['de', 'en']` begrenzt.
- **QA-Viewer & Prüfskripte**: `qa_viewer.html`, `bump_version.py` und `pre_push_check.py` auf `ACTIVE_LOCALES` ausgerichtet.

### Hinzugefügt
- **PWA-Vorwärts-Button**: `PayerPwaBack.vue` und `pwa-nav.js` (`canGoForward()`) um Vorwärts-Navigation ergänzt.
- **404-Migrations-Weiche (`PayerNotFound.vue`)**: Erkennt Aufrufe auf archivierte Sprachpräfixe und bietet direkte Links auf das deutsche bzw. englische Pendant sowie den englischen Kuratoren-Kontakt (`webmaster@birchville.cc`).
- **Release Notes im Menü (`de.mjs`, `en.mjs`)**: `/release-notes` im Top-Dropdown (`Impressum` / `Credits`) sowie in der Sidebar (`Rechtliches` / `Legal`) verlinkt.

## [2.1.0] - 2026-12-10
### Hinzugefügt
- **PWA-Zurück-Navigation**: `PayerPwaBack.vue`, `pwa-nav.js` und Slot-Integration (`nav-bar-content-before`) in `index.mjs` ermöglichen im Standalone-PWA-Modus (Navigation API sowie `sessionStorage`-Verlaufsstack-Fallback für Safari/WebKit) die Navigation auf die letzte Seite.

### Geändert
- **Sprachauswahl in den Einstellungen (`PayerLanguageSettings.vue`)**: Aufteilung in zwei Bereiche — Kuratierte Sprachen (`DE`, `EN`) sowie automatisch übersetzte, nicht-kuratierte Sprachen mit Verkehrsschild-Warnhinweis; einheitliche Lokalisierung aller 18 aktiven Sprachen inkl. EN-Fallback für Nicht-DE-Sprachen.
- **Standalone-Erkennung (`install-state.js`)**: Nutzt einheitlich `isPwaStandalone()` aus `pwa-nav.js`.
- **Service Worker (`docs/public/sw.js`)**: `CACHE_VERSION` auf `payer-v20-r3` erhöht.

### Behoben
- **Offline-Prefetch-Meldungen (`PayerLanguageSettings.vue`)**: Doppelaufruf von Funktions-Meldungen in `save()` korrigiert, sodass Offline-Prefetch und Fortschrittsmeldungen fehlerfrei laufen.

## [2.0.2] - 2026-12-03
### Geändert
- **Startseiten-Tagline (47 Sprachen)**: Klammerausdruck `(Tüpfli's Global Village Library)` bzw. seine lokalisierten Entsprechungen aus dem Hero-`tagline` aller 47 `docs/**/index.md`-Dateien (18 aktive + 29 archivierte Sprachen) entfernt; Quellenhinweis im `impressum.md` bleibt unverändert.
- **KI-Übersetzungshinweis (47 Sprachen)**: Hinweis im `note-box`-Block aller 47 Startseiten auf lokal betriebene KI (`Qwen3.6-35B-A3B-4bit`) vereinheitlicht.

## [2.0.1] - 2026-11-23
### Behoben
- **`:br`- / `：br`-Zeilenumbrüche**: `payer_br_fix`-Regel in `docs/.vitepress/config.mjs` (und `qa_viewer.html`-Fallback) rendert verbleibende `:br`- und Vollbreiten-`：br`-Marker direkt vor Buchstaben (z. B. `:brjuhu`, `:brMaskulinum`) sowie außerhalb von Tabellen zuverlässig als `<br>`.
- **QA-Viewer Tag/Nacht-Modus**: Tag/Nacht-Umschaltung in `docs/public/qa_viewer.html` wirkt nun konsistent auf beide Frames (VitePress-Lektionen, Original-HTML `/qa/*.html` und Raw-Viewer).

### Aktualisiert
- **Author Help & Doku-Parität**: `docs/public/qa_help.md` auf das v2.0.0 Dual-Target-Setup (`payer.birchville.org/qa_viewer.html` mit Authelia Zero-PAT Broker, LLDAP-Gruppen und `TOTALBREMSE`) aktualisiert; Service Worker `CACHE_VERSION` auf `payer-v20-r2` hochgezählt; `ARCHITECTURE.md` und `site_docs/*/system-architecture.md` bereinigt.

### Entfernt
- **Semantische KI-Suche (YAGNI)**: `PayerSemanticSearch.vue`, `search-worker.js`, `build_vector_index.py`, Testskripte sowie alle 18 `docs/public/vector_index*.json` entfernt (-69 MB in `docs/public/`).

## [2.0.0] - 2026-11-14
### Hinzugefügt
- **Dual-Target GitHub Pages Hosting**: Automatisiertes Deployment auf `docs.birchville.org/sanskritkurs-payer/` (`github.io`) parallel zum Multi-Arch Docker-Image (`ghcr.io/birchville-org/sanskritkurs-payer`) inkl. integriertem MkDocs-Output unter `/dev-docs/`.
- **Authelia Zero-PAT Broker (`scripts/qa_auth_broker.py`)**: Serverseitiger HTTP-Broker (`127.0.0.1:8081`) für den QA Viewer ohne Client-PATs im Browser, geschützt durch Authelia `Remote-Groups`/`Remote-User` Header, Pfad-Whitelist und `TOTALBREMSE` für `docs/lektionen/*.md`.

### Geändert
- **Subpath-Kompatibilität (`/sanskritkurs-payer/`)**: Dynamische `VITEPRESS_BASE`-Unterstützung in VitePress-Konfiguration, Service Worker (`sw.js`), Suchfilter, Sprachwahl, 404-Routing und `gen_locale_manifests.mjs`.
- **Docker & Nginx**: `docker-entrypoint.sh` startet bei gesetztem `GITHUB_TOKEN` den Zero-PAT-Broker und leitet `/api/qa/` über Nginx mit Authelia-Headern weiter.

### Sicherheit
- **Broker-Härtung**: Header-Steuerzeichen-Sanitisierung (`_sanitize_header`), E-Mail-Formatvalidierung (`_EMAIL_RE`) und strikte LLDAP-Gruppenprüfung.

## [1.10.4] - 2026-11-09
### Behoben
- **Scroll-Sync & Typensicherheit**: Typ-Prüfung und Null-Safety bei `setScroll` (`index.mjs`, `qa_viewer.html`) verhindert unbeabsichtigtes Scrollen auf `top: 0`.
- **Event-Listener & Memory Leaks**: Idempotenz-Guard in `install-state.js` und Deregistrierung des ServiceWorker-Listeners in `PayerOfflineIndicator.vue`.
- **404-Lokalisierung**: Französischer Zurück-Link in `PayerNotFound.vue` korrigiert.

### Optimiert
- **Paket- & Scope-Bereinigung**: `package.json` bereinigt (toter Einstiegspunkt `index.js`, ungenutztes `markdown-it` und veraltete `optionalDependencies` entfernt; Build-Plugins nach `devDependencies` verschoben).
- **Architekturgrenzen**: Ausschluss interner Markdown-Dateien (`ARCHITECTURE.md`, `METHODIK_BOXENSYSTEM.md`, `public/**`) aus VitePress-Build (`srcExclude`).
- **QA-Viewer-Renderer**: Singleton-Caching der Markdown-it-Instanz für `window.render`.

### Entfernt
- **Zombie- & Altdateien**: Verwaiste Theme-Dateien (`debug.mjs`, `theme/data/topics.js`), ungenutzte Locales (`zh-TW.mjs`), Multithread-Backup (`lan_translate.py.multithread`) und redundante `RELEASE-NOTES-v1.6.md`.

## [1.10.2] - 2026-10-31
### Behoben
- **Tabellen-Zeilenumbrüche (`:br`):** Upgrade auf `markdown-it-extensible@1.4.2` zur Behebung von Grenzfällen bei Zeilenumbrüchen in Tabellenzellen vor Ziffern (`:br5 P`) und nach Wortzeichen (`Wurzel:br`).

### Entfernt
- **Tauri Desktop Wrapper:** `src-tauri/` und zugehörige Desktop-Build-Skripte entfernt; Konzentration auf Standard Web- & PWA-Distribution.

## [1.9.1] - 2026-10-26
### Hinzugefügt
- **Kernsprachen-Fokussierung**: Einschränkung der publizierten Sprachen auf 17 Kernsprachen (DE, EN, FR, IT, RM, ES, EL, CS, HI, TA, AR, HE, RU, UK, ID, ZH-CN, ZH).
- **Kontakt-Hinweis**: Im Sprachwahl-Modal Hinweis für weitere Sprachwünsche: „Für weitere Sprachen bitte webmaster@birchville.org kontaktieren“.
- **Open Graph**: Icons und standardisierte Meta-Tags für kompakte Mail-Kapseln (Apple Mail etc.).

### Optimiert
- **Build- & Asset-Footprint**: Reduktion des Ausgabevolumens von 709 MB auf ca. 125 MB (-82.4 %) für GitHub Pages Betrieb; WebP-Migration der Lektionsscans im QA-Viewer und Pruning des Minisearch-Vektorindexes.

### Behoben
- **LocalStorage Sanitization**: Bereinigung ungültiger Locales im Browser-Speicher.
- **Sicherheit & Parsing**: Entfernung von `v-html` bei Hinweistexten und striktes Parsing für Subtags wie `zh-CN`.

### Aktualisiert
- **markdown-it-extensible 1.3.0:** Upgrade auf Plugin-Version 1.3.0 mit automatischer Container-Nesting-Normalisierung (`autoNesting`) und bereinigtem Theme-CSS (Entfernung von Child-Margin-Stacking bei titellosen Boxen und Unterdrückung leerer Titel-/Absatzelemente).
- **Bereinigung:** Veraltetes, ungenutztes lokales Verzeichnis `packages/vitepress-plugin-scholarly` entfernt.

## [1.7.4] - 2026-08-26 (Hotfix)
### Behoben
- **Build-Fix:** Fehlendes `languages.mjs` Update für die nordischen Sprachen eingecheckt. Das Script verursachte Diskrepanzen zwischen dem lokalen Pre-Push-Check und der GitHub Actions Umgebung.

## [1.7.2] - 2026-08-26 (Hotfix)
### Behoben
- **Build-Fix:** Hinzufügen der fehlenden VitePress-Konfigurationsdateien (`da.mjs`, `et.mjs`, `is.mjs`, `no.mjs`, `sv.mjs`) für die nordischen Sprachen, die den CI-Build (`docs:build`) auf GitHub Actions abstürzen ließen.

## [1.7.1] - 2026-08-26 (Hotfix)
### Behoben
- **VitePress Suche Absturz:** Hotfix für `ACTIVE_LOCALES` Scope-Bug im Such-Filter, der die lokale Suche auf der Produktionsseite zum Absturz brachte.
- **Deutsch-Rückstände in Tabellen (z.B. 4.1.1.1.2):** Erweiterung der `translation_qa.py` Keyword-Listen (`STRICT_DE_GRAMMAR_KEYWORDS`) um spezifische deutsche Phrasen ("er, sie, es; der, die, das"), um unübersetzte Fragmente innerhalb von Tabellen, die von Lingua ignoriert werden, zuverlässig abzufangen.

## [1.7.0] - Unreleased
### Hinzugefügt
- **PWA Decoupling (Offline-Architektur):** Die verfügbaren UI-Sprachen sind jetzt vollständig von den Offline-Downloads (Service Worker) entkoppelt. Benutzer können selektiv einzelne Sprachen für die Offline-Verwendung herunterladen, wodurch die Caching-Zeiten drastisch verkürzt werden.
- **QA-Viewer (Zero-Backend):** Der `author-server` wurde komplett entfernt. Der Editor agiert nun als reiner Client, der direkt über die GitHub REST API (PAT) kommuniziert (inklusive Branches, Commits und Pull Requests aus dem Browser).
- **Massive Sprach-Erweiterung:** 9 neue Sprachen erreichen den Status 100% (136/136 Dateien): Thai (th), Bulgarisch (bg), Traditionelles Chinesisch (zh), Altgriechisch (grc), Finnisch (fi), Ungarisch (hu), Latein (la), Persisch (fa) und Türkisch (tr).
- **Übersetzungs-Kaskade & Linguistische Analyse:** Signifikante Verbesserung des Übersetzungsprozesses durch Einführung einer mehrstufigen LLM-Kaskade inkl. DeepL-Integration und tiefgreifender spezifischer linguistischer Analyse zur Vermeidung von Halluzinationen.
- **Pipeline-Upgrades:** Einführung des autonomen Stufe-5-Manövers zur selbstständigen Auflösung von Deadlocks (TM-Bereinigung) und Injection von 8 weiteren neuen Sprachen in die UI-Config.

### Behoben
- **Devanagari-Schutz & CJK:** Kollisionen bei Regex-Parsing (z.B. von chinesischen Buchtitel-Klammern `《...》` und Sanskrit-Tags `⟪...⟫`) behoben, indem das `markdown-it-extensible` Plugin als Hotfix via `esm.sh` aktualisiert wurde.

## [1.6.0] - 2026-07-13
### Behoben
- **Surgical Fallback & Integrity:** Umfangreicher Korrekturlauf zur Behebung von Übersetzungs-Lücken und fehlerhaften Fallback-Tags in massiven Dateien (z.B. `wortliste.md`, `glossar.md`).
- **Sprachen-Fixes:** Lückenlose Vervollständigung der Übersetzungsstände für Indonesisch (ID), Hindi (HI), Tamil (TA), Arabisch (AR) und Vereinfachtes Chinesisch (zh-CN) auf 100% (61/61 Lektionen, Schriften, Übungen, Root).

## [1.5.0] - 2026-07-10
### Hinzugefügt
- **Neue Sprachen (HE, AR, ARC, zh-CN):** Vollständige Integration von Hebräisch, Arabisch, Aramäisch und Vereinfachtem Chinesisch über alle 61 Lektionen, Schriften, Übungen und Glossare.
- **RTL UI & Layout:** Unterstützung für `dir="rtl"` in hebräischen und arabischen Ansichten sowie Lokalisierung der Einstellungsseiten.
- **PWA Caching & Manifeste:** Automatisierte Erstellung von PWA-Manifesten für alle 21 Locales zur Gewährleistung der Offline-Fähigkeit aller aktiven Sprachen.

### Geändert
- **QA-Viewer & Lokales Editing:** Lokalisierung des Autoren-Interfaces ins Englische und Integration eines automatischen OpenRouter-Fallback-Systems bei lokalen QC-Fehlern.
- **Settings-Page Refactoring:** Aufteilung in aktive und herunterladbare/hinzufügbare Sprachen.

### Behoben
- **Syntax-Bereinigung:** Umfassender Cleanup veralteter `::: container` Direktiven zu `:::container` zur Beseitigung von Parse-Fehlern im VitePress-Build.
- **Sanskritrot-Styling:** Behebung von CSS-Hiccups bezüglich roter Sanskrit-Zeichen in Tabellen und HTML-Überschreibungen.

## [1.4.0] - 2026-06-15
### Hinzugefügt
- **Offline-First PWA:** Integration eines Service Workers zur vollständigen Offline-Nutzung aller Kursinhalte und Lektionen.
- **Laufzeit-Sprachfilter:** Dynamische Sprachauswahl und Caching-Einstellungen direkt über die Benutzeroberfläche.

## [1.3.0] - 2026-06-03
### Hinzugefügt
- **Markdown-Editor:** Integration eines Split-Pane-Editors mit Live-Vorschau und bidirektionalem, prozentualem Scroll-Sync im QA-Viewer.
- **5 neue Sprachen:** Vollständige Übersetzung des Kurses in Latein (LA), Rumantsch Grischun (RM), Rumänisch (RO), Punjabi (PA) und Indonesisch (ID).
- **Qualitätssicherung:** Einführung des `pre_push_check.py` Skripts zur automatischen Validierung der Markdown-Syntax, Links und HTML-Richtlinien vor Git-Commits.

## [1.2.0] - 2026-05-27
### Hinzugefügt
- **IAST-Suche:** Intelligentes Diakritikafolding zur Suche von Sanskrit-Begriffen ohne Sonderzeichen (z. B. `samskrta` findet `Saṃskṛta`).
- **Modulare Konfiguration:** Aufteilung der VitePress-Konfiguration in sprachspezifische Locale-Dateien zur besseren Wartbarkeit.
- **Thematisches Register:** Dynamischer VitePress Data Loader zur vollautomatischen Generierung eines alphabetischen Themenindexes.
- **Verwandte Lektionen:** Integration der `PayerRelatedLessons`-Komponente unter Einhaltung des Scholarly Synthesis Designs.
- **Russisch & Ukrainisch:** Erweiterung um die locales `/ru/` und `/uk/`.

## [1.1.2] - 2026-04-22
### Behoben
- **Tabellen-Layout:** Fehlerhafte Markdown-Tabellen in Lektion 52 (DE) korrigiert, um eine saubere Darstellung in VitePress zu gewährleisten.

## [1.1.1] - 2026-04-21
### Behoben
- **Build-Fehler:** Unmaskiertes `<Absolutive>`-Tag in `docs/en/lektionen/uebung37.md` korrigiert, das den Vue-Compiler blockierte.

## [1.1.0] - 2026-04-19
### Hinzugefügt
- **Interaktive Quiz-Module:** Einführung der `PayerQuiz`-Komponente zur Selbstdokumentation und Prüfung des Lernfortschritts.
- **Layout-Flexibilität:** Neuer "Wide Mode"-Toggle für die Desktop-Ansicht zur besseren Lesbarkeit langer Sanskrit-Sätze.
- **Internationalisierung (i18n):** Aufbau der englischen Version (`/en/`) inklusive strukturierter Übersetzung der Lektionen und Übungen.
- **Zustandsspeicherung:** Lokale Speicherung von UI-Präferenzen (z.B. Wide Mode) via `localStorage`.

### Geändert
- **Übersetzungsprozess:** Automatisierung der Batch-Übersetzungen von Übungstexten unter Beibehaltung der Devanagari- und IAST-Formatierung.
- **Navigation:** Optimierung der Seitenleiste für die mehrsprachige Struktur.

## [1.0.0] - 2026-04-13
### Hinzugefügt
- Komplette Migration des originalen statischen HTML-Sanskritkurses von Alois Payer.
- Aufbau der Infrastruktur mit **VitePress** für eine moderne, schnelle Applikationsumgebung.
- Akademisches "Scholarly Synthesis" Design in `.vitepress/theme/custom.css` (inkl. Diakritika-Fonts "Source Serif 4" und Inter).
- Automatisiertes Konvertierungs-Skript (`scripts/convert.js`) zur Umwandlung des Payer-HTML-Codes in reines Markdown mittels Turndown und JSDOM.

### Geändert
- **Restrukturierung:** Alle 61 Lektionen und Übungen wurden in handliche Sidebar-Menüblöcke gruppiert (z.B. "Lektion 11 - 20").
- **Navigation:** Implementierung einer maßgeschneiderten, synchronen Akkordeon-Seitenleiste durch Modulation der Vue 3 Engine (`.vitepress/theme/index.mjs`).

### Behoben
- Beseitigung redundanter H1-Titel und Autoren-Vermerke, die Herr Payer in seinen Original-Dateien verstreut hatte.
- Vue-AST-Blockade bei unmaskierten `<caption>` und `<colgroup>` Tabs.
- Visuelles Entfernen alter toter Creative-Commons Bilder aus 2008 von Yahoo/Flickr (Hotlinks wurden neutralisiert).
