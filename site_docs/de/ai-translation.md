# 🤖 KI-Translations-Pipeline & Weg B

## 1. Motivation & Strategie

Die Übersetzung eines 60-teiligen, hochkomplexen Sanskrit-Lehrbuchs in über 38 Zielsprachen erfordert ein System, das akademische Präzision, philologische Konsistenz und Kosteneffizienz vereint. 

Das Projekt verfolgt hierbei die **Weg-B-Strategie**:
- **Zero-Cost-Inferenz:** Lokale Ausführung moderner Open-Weights-Modelle auf sparsamer Consumer-Hardware (Apple Silicon).
- **Format-Integrität:** Deterministische Bewahrung von Markdown-Syntax, Tabellen, Devanāgarī-Zeichen und Metadaten.
- **Translation Memory (TM):** Kryptografisches Caching auf Chunk-Ebene zur Vermeidung redundanter Rechenzeit.

---

## 2. Die 4-Stufen-Modellhierarchie

Um Deadlocks zu überwinden und höchste Qualität zu garantieren, ist die Inferenz hierarchisch gegliedert:

```mermaid
flowchart TD
    CHUNK["Text-Chunk (< 1500 Zeichen)"] --> STAGE1
    STAGE1["Stufe 1: Qwen4-35B-A3B-oQ4e-mtp (Lokal, nyx.local oMLX)\n• 100% lokal, schlüssellose LAN-Inferenz\n• 0 CHF Inferenzkosten"]
    STAGE1 -->|QA Bestanden| TM["TM Cache & Ziel-Markdown"]
    STAGE1 -->|QA Fehlgeschlagen / Deadlock| STAGE2["Stufe 2: Gemini Direct (API)\n• gemini-4-hydrogen -> gemini-3.8-flash -> gemini-flash-latest"]
    STAGE2 -->|QA Bestanden| TM
    STAGE2 -->|QA Fehlgeschlagen| STAGE3["Stufe 3: DeepL API (Optional)\n• Devanāgarī-Schutzprüfung"]
    STAGE3 -->|QA Bestanden| TM
    STAGE3 -->|QA Fehlgeschlagen| STAGE4["Stufe 4: Claude Sonnet 5 (API)\n• Letzte Eskalationsstufe (sonst ERROR:-Abbruch)"]
    STAGE4 --> TM

    style CHUNK fill:#e0f2f1,stroke:#00897b,stroke-width:2px
    style STAGE1 fill:#e3f2fd,stroke:#1976d2,stroke-width:2px
    style STAGE2 fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style STAGE3 fill:#fce4ec,stroke:#c2185b,stroke-width:2px
    style STAGE4 fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px
    style TM fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
```

---

## 3. Translation Memory (TM) Architektur

Jeder Zielsprache ist ein deterministischer Key-Value-Cache zugeordnet:

1. **Chunk-Hashing:**
   Jeder deutsche Quelltext-Chunk wird bereinigt und via MD5 gehasht:
   ```python
   chunk_hash = hashlib.md5(chunk.strip().encode('utf-8')).hexdigest()
   ```
2. **Persistenz (`.payer/tm/<lang>.json`):**
   - Schlüssel: 32-Zeichen MD5-Hex-String.
   - Wert: Validierter übersetzter Zieltext.
   - Updates erfolgen unmittelbar nach erfolgreicher Validierung atomar auf die Festplatte.
3. **Validierung vor Cache-Übernahme:**
   - Ein Eintrag darf niemals mit `ERROR:` beginnen.
   - Der Eintrag muss den Residuen-Scanner (`scan_german_residues`) mit 0 Beanstandungen bestehen.
4. **Frontmatter-Verarbeitung:**
   YAML-Header (`title`, `description`, `next`, `prev`) werden in einem einzigen atomaren Durchlauf übersetzt und separat im TM abgelegt.

---

## 4. Devanāgarī- & Syntax-Schutz

Um zu verhindern, dass LLMs Sanskrit-Begriffe versehentlich in Zielsprachen übersetzen oder Devanāgarī-Kombinationen zerstören, setzt die Pipeline auf strikte syntaktische Schutzfilter:

- **Devanāgarī-Tags:**
  Devanāgarī-Sequenzen werden in `⟪...⟫` gekapselt. Prompts instruieren das Modell, den Inhalt dieser Klammern unverändert zu kopieren.
- **Signalrot-Markierungen (`:sig[...]`):**
  Hervorhebungen von Wortbestandteilen dürfen ausschliesslich auf Devanāgarī angewendet werden, niemals auf lateinischen Text.
- **Grammatik-Boxen (`::: grammar-box`):**
  Verschachtelungen inkrementieren die Doppelpunkte (`:::: grammar-box`). Beispiele und Erläuterungen verbleiben ausserhalb der Box in `::: indent`.

---

## 5. Deadlock-Handling & Fehlerbehebung

Bei wiederholten QA-Ablehnungen greift die automatisierte Recovery-Routine:

1. **TM-Bereinigung (`scripts/scratch/llm_fix_tms.py`):**
   Tainted Chunks, fehlerhafte Token-Reste oder historische Fehlübersetzungen werden gezielt aus `.payer/tm/<lang>.json` entfernt.
2. **Force-Modus:**
   Neuberechnung betroffener Dateien mit adaptiver Prompt-Modulation via `lan_translate.py --force`.
