# 📚 Projekt-Wiki Übersicht

Das offizielle technische Wiki des Projekts **Sanskritkurs Payer** wird als eigenständiges Git-Repository (`payer.wiki`) gepflegt und synchronisiert. Es enthält ausführliche Abhandlungen über die Systemarchitektur, historische Hintergründe und empirische Forschungsergebnisse.

---

## 📑 Wiki-Artikel im Überblick

### 1. [Systemarchitektur & Multi-Node-Topologie](system-architecture.md)
*Original im Wiki: `System-Architecture.md`*  
Umfassende Architekturspezifikation zur Hardware-Aufteilung über vier Knoten (**Workstation: `nike.local`**, **`nyx.local` LLM-Inferenz**, **`gh-runner.local` CI Runner** und **`payer-staging.local` Staging-Webserver**), inklusive Mermaid-Netzwerkdiagramm, Staging-Umgebung und Concurrency-Modell.

### 2. [KI-Translationsmethoden & Weg B](ai-translation.md)
*Original im Wiki: `AI-Translation-Methods.md`*  
Detaillierte Dokumentation der 4-Stufen-Modellhierarchie (Lokales `Qwen4-35B-A3B-oQ4e-mtp`, Gemini Direct, optional DeepL, Claude Sonnet 5), Devanāgarī-Schutzfilter, Translation-Memory-Hashing und Deadlock-Recovery.

### 3. [Prof. Payers Sanskritkurs — Vision & Erbe](index.md)
*Original im Wiki: `Prof-Payers-Sanskrit-Course.md`*  
Die Entstehungsgeschichte des ursprünglichen Lehrbuchs, die Herausforderungen des 1990er-Web-Codes und der Übergang zur zukunftssicheren VitePress Progressive Web App (PWA).

### 4. [Sprachauswahl & Ausschlusskriterien](languages.md)
*Original im Wiki: `Language-Selection-and-Exclusion-Criteria.md`*  
Quantitative Leistungsdaten aus dem 248,3-Stunden-GPU-Benchmark, Analyse der Engpass-Sprachen (Token-Penalty, Vokabular-Lücken) und das resultierende 3-Stufen-Ausschlussframework.

---

## 🔄 Dokumentations-Architektur

Die technische Dokumentation wird als Single Source of Truth direkt im Repository unter `site_docs/` gepflegt und automatisiert via GitHub Pages bereitgestellt. Das separate GitHub-Wiki wurde zugunsten dieses zweisprachigen Portals abgelöst.
