# 📐 Systemarchitektur

## 1. Übersicht & Zielsetzung

Das **Payer Sanskritkurs Übersetzungs- und Publikationssystem** basiert auf einer verteilten 4-Node-Topologie, die für lokale KI-Inferenz, kontinuierliche Qualitätssicherung, getrennte CI-Builds und automatisierte Web-Generierung ausgelegt ist.

Durch die physische Entkopplung von **interaktiver Entwicklung**, **rechenintensiver LLM-Inferenz** und **Hintergrund-Builds/Staging** werden Ressourcen optimal ausgelastet und Deadlocks vermieden.

> [!IMPORTANT]
> Für alle automatisierten Übersetzungsaufgaben gilt die strikte **Single-Process Constraint**: Es darf zu jedem Zeitpunkt maximal ein Übersetzungsprozess (`lan_translate.py`) auf `nyx.local` zugreifen, um 100 % VRAM-Effizienz und einen kontinuierlichen Durchsatz von ~20 Tokens/s zu garantieren.

---

## 2. Verteilte Topologie (Mermaid-Diagramm)

```mermaid
flowchart TB
    subgraph Workstation["💻 Workstation (nike.local - Mac M2, 24GB VRAM)"]
        IDE["Antigravity IDE / Pair Programmer"]
        SSD["Lokaler NVMe-Speicher\n(/Volumes/SanDisk1TB/proj/Payer)"]
        GIT["Git Workspace & Steuerungs-Skripte"]
    end

    subgraph Nyx["🚀 Nyx (Dedicated LLM Server - nyx.local - MacBook Air M4, 32GB VRAM)"]
        MLX["oMLX Server (Port 8000, schlüssellos im LAN)"]
        MODEL["Qwen4-35B-A3B-oQ4e-mtp"]
    end

    subgraph GhRunner["⚙️ GH Runner (LXC 110 Debian 13 - gh-runner.local, 24GB RAM)"]
        GHR["GitHub Self-Hosted Runner (gh-runner-pve4)"]
        UVPY["Toolchain: uv (Python 3.12) & Node 20"]
        AUDIT["Mobile Link Auditor & Quality Scorer"]
        VAULT["TM Cache & Session Vault"]
    end

    subgraph Staging["🌐 Payer Staging (LXC 111 Debian 13 - payer-staging.local, 1GB RAM)"]
        NGINX["Nativer Nginx-Webserver\n• Docroot: /srv/staging/sanskritkurs-payer/dist-public\n• HTTP: Port 8080"]
    end

    subgraph GitHub["☁️ GitHub Remote"]
        GH_REPO["birchville-org/sanskritkurs-payer (main)"]
        GHCR["GitHub Container Registry (ghcr.io)"]
        GH_PAGES["GitHub Pages (ubuntu-latest deploy.yml)"]
    end

    IDE -->|Lokale Entwicklung| SSD
    GIT -->|Push / Commit| GH_REPO
    GIT -->|HTTP Chunks / Weg B| MLX
    MLX -->|Inferenz| MODEL
    GH_REPO -->|Long-Polling WebSocket| GHR
    GHR -->|VitePress Build DE/EN| UVPY
    GHR -->|Qualitäts-Audit| AUDIT
    GHR -->|Backup & Archivierung| VAULT
    GHR -->|rsync über SSH| NGINX
    GH_REPO -->|Tags vX.Y.Z via ubuntu-latest| GHCR
    GH_REPO -->|Tags vX.Y.Z via ubuntu-latest| GH_PAGES

    style Workstation fill:#e3f2fd,stroke:#1976d2,stroke-width:2px
    style Nyx fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style GhRunner fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    style Staging fill:#ede7f6,stroke:#5e35b1,stroke-width:2px
    style GitHub fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px
```

---

## 3. Die vier Hardware-Nodes

### Node 1: Workstation (`nike.local`)
- **Hardware:** Apple M2, 24 GB Unified Memory.
- **Rolle:** Primäre Entwicklungsumgebung, Git-Repository-Verwaltung, Steuerungsskripte (`scripts/lan_translate.py`, `scripts/translation_qa.py`).
- **Aufgabe:** Dateisystem-Operationen, Vorbereitung der Chunks, Translation-Memory-Persistierung und manuelle QA.

### Node 2: Dedicated LLM Engine (`nyx.local`)
- **Hardware:** MacBook Air M4, 32 GB Unified Memory.
- **Rolle:** Lokaler Inferenz-Daemon via oMLX Server (Port 8000, schlüssellose LAN-Inferenz).
- **Modell:** `Qwen4-35B-A3B-oQ4e-mtp`.
- **Leistung:** Konstanter lokaler Durchsatz ohne thermisches Drosseln; bei QC-Fehlschlägen Eskalation über Gemini Direct, optional DeepL und Claude Sonnet 5.

### Node 3: CI Runner (`gh-runner.local`)
- **Hardware:** Debian 13 (trixie) Proxmox LXC 110 (6 vCPU, 24 GB RAM, `192.168.1.41`).
- **Rolle:** Dedizierter Self-Hosted GitHub Runner (`gh-runner-pve4`, Labels `[self-hosted, linux, x64]`).
- **Aufgaben:**
  - Pre-Push- und Unit-Checks (`pre_push_check.py`, `node --test`) sowie VitePress-Build (`DE` & `EN`) mit `uv` (Python 3.12) und Node 20.
  - Deploy der gebauten statischen Dateien via `rsync` über SSH (`deploy@payer-staging.local`) und HTTP-Verifikation gegen `:8080`.
  - Mobile-/Link-Audit (`audit_mobile_links.py`), Quality-Scoring und TM-Backups (`/home/marco/payer_backups`).
  - Release-Builds (`deploy.yml` für Multi-Arch Docker & GitHub Pages sowie `docs.yml`) laufen weiterhin auf `ubuntu-latest`.

### Node 4: Live-Staging Server (`payer-staging.local`)
- **Hardware:** Debian 13 (trixie) Proxmox LXC 111 (1 GB RAM, `192.168.1.42`).
- **Rolle:** Dedizierter Staging-Webserver mit nativem Nginx auf Port `8080`.
- **Konfiguration:** Bedient `/srv/staging/sanskritkurs-payer/dist-public`; Updates erfolgen über einen separaten `deploy`-Benutzer ohne Root-/Sudo-Rechte via `rsync` über SSH (`http://payer-staging.local:8080`).

---

## 4. Software-Architektur & Datenfluss

```text
[Master-Markdown (docs/lektionen/*.md)]
             │
             ▼
[scripts/translation_qa.py] ── (Status-Prüfung & Queue-Bildung)
             │
             ▼
[scripts/lan_translate.py] ── (Chunking < 1500 Zeichen, YAML-Frontmatter)
             │
             ├──► [TM-Cache: .payer/tm/<lang>.json] (MD5-Hash-Hit? ──► Fertig)
             │
             ▼ (Cache-Miss)
[HTTP Inferenz Request] ──► http://nyx.local:8000/v1/chat/completions
             │
             ▼
[Sanitization & Devanāgarī-Filter] (scripts/file_processor.py)
             │
             ├──► [TM-Speicherung]
             ▼
[Zieldokument: docs/<lang>/lektionen/*.md]
```

---

## 5. Qualitäts-Gates & Verifikationsregeln

1. **Gate A: Syntax- und Tag-Integrität:**
   Jeder übersetzte Chunk muss Devanāgarī-Tags (`⟪...⟫`) und Signalrot-Syntax (`:sig[...]`) 1:1 unverändert beibehalten.
2. **Gate B: Residuen-Filter:**
   Automatische Erkennung unübersetzter deutscher Rest-Fragmente (`scan_german_residues`). Dateien mit Rückständen werden sofort abgelehnt.
3. **Gate C: Single Source of Truth (`translation_qa.py`):**
   Nur die offizielle QA-Queue bestimmt den Status. Eigene heuristische Prüfungen sind in Skripten untersagt.
