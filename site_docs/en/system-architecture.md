# 📐 System Architecture

## 1. Overview & Objectives

The **Payer Sanskritkurs Translation & Publishing System** is built on a distributed 4-node topology designed for zero-cost local AI inference, continuous quality assurance, separated CI execution, and automated HTTP staging.

By physically decoupling **interactive pair-programming**, **compute-heavy LLM inference**, and **CI/CD background builds**, the architecture maximizes throughput, guarantees stability, and prevents memory deadlocks.

> [!IMPORTANT]
> All automated translation operations adhere to the strict **Single-Process Constraint**: At any given time, exactly one translation process (`lan_translate.py`) communicates with `nyx.local` to maintain 100% VRAM efficiency and a stable throughput of ~20 tokens/sec.

---

## 2. Distributed Topology (Mermaid Diagram)

```mermaid
flowchart TB
    subgraph Workstation["💻 Workstation (nike.local - Mac M2, 24GB VRAM)"]
        IDE["Antigravity IDE / Pair Programmer"]
        SSD["Local NVMe Storage\n(/Volumes/SanDisk1TB/proj/Payer)"]
        GIT["Git Workspace & Control Scripts"]
    end

    subgraph Nyx["🚀 Nyx (Dedicated LLM Server - nyx.local - MacBook Air M4, 32GB VRAM)"]
        MLX["mlx_lm.server (Port 8000)"]
        MODEL["Qwen3.6-35B-A3B-4bit-DWQ\n(24GB VRAM allocated)"]
    end

    subgraph GhRunner["⚙️ GH Runner (LXC 110 Debian 13 - gh-runner.local, 24GB RAM)"]
        GHR["GitHub Self-Hosted Runner (gh-runner-pve4)"]
        UVPY["Toolchain: uv (Python 3.12) & Node 20"]
        AUDIT["Mobile Link Auditor & Quality Scorer"]
        VAULT["TM Cache & Session Vault"]
    end

    subgraph Staging["🌐 Payer Staging (LXC 111 Debian 13 - payer-staging.local, 1GB RAM)"]
        NGINX["Native Nginx Web Server\n• Docroot: /srv/staging/sanskritkurs-payer/dist-public\n• HTTP: Port 8080"]
    end

    subgraph GitHub["☁️ GitHub Remote"]
        GH_REPO["birchville-org/sanskritkurs-payer (main)"]
        GHCR["GitHub Container Registry (ghcr.io)"]
        GH_PAGES["GitHub Pages (ubuntu-latest deploy.yml)"]
    end

    IDE -->|Local Development| SSD
    GIT -->|Push / Commit| GH_REPO
    GIT -->|HTTP Chunks / Weg B| MLX
    MLX -->|Inference| MODEL
    GH_REPO -->|Long-Polling WebSocket| GHR
    GHR -->|VitePress Build DE/EN| UVPY
    GHR -->|Quality Audit| AUDIT
    GHR -->|Backup Vaulting| VAULT
    GHR -->|rsync over SSH| NGINX
    GH_REPO -->|Tags vX.Y.Z via ubuntu-latest| GHCR
    GH_REPO -->|Tags vX.Y.Z via ubuntu-latest| GH_PAGES

    style Workstation fill:#e3f2fd,stroke:#1976d2,stroke-width:2px
    style Nyx fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style GhRunner fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    style Staging fill:#ede7f6,stroke:#5e35b1,stroke-width:2px
    style GitHub fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px
```

---

## 3. Dedicated Hardware Nodes

### Node 1: Workstation (`nike.local`)
- **Hardware:** Apple Silicon M2, 24 GB Unified Memory.
- **Role:** Primary development host, Git repository management, and translation controller (`scripts/lan_translate.py`, `scripts/translation_qa.py`).
- **Responsibilities:** File operations, text chunking, TM persistence, and manual QA validation.

### Node 2: Dedicated LLM Engine (`nyx.local`)
- **Hardware:** Apple Silicon M4 MacBook Air, 32 GB Unified Memory.
- **Role:** Local neural inference daemon running `mlx_lm.server` (Port 8000).
- **Model:** `Qwen3.6-35B-A3B-4bit-DWQ` (dedicated 24 GB VRAM allocation).
- **Throughput:** Delivers consistent ~20–22 tokens/sec for chunk sizes under 1,500 characters without thermal throttling.

### Node 3: CI Runner (`gh-runner.local`)
- **Hardware:** Debian 13 (trixie) Proxmox LXC 110 (6 vCPU, 24 GB RAM, `192.168.1.41`).
- **Role:** Dedicated self-hosted GitHub Actions Runner (`gh-runner-pve4`, labels `[self-hosted, linux, x64]`).
- **Responsibilities:**
  - Integrity and unit test checks (`pre_push_check.py`, `node --test`) plus VitePress public build (`DE` & `EN`) via `uv` (Python 3.12) and Node 20.
  - Deploy static artifacts to `deploy@payer-staging.local` via `rsync` over SSH and verify HTTP 200 responses.
  - Mobile/link auditing (`audit_mobile_links.py`), translation quality scoring, and automated TM backups (`/home/marco/payer_backups`).
  - Release workflows (`deploy.yml` for multi-arch Docker & GitHub Pages, `docs.yml` for MkDocs) remain hosted on `ubuntu-latest`.

### Node 4: Live-Staging Server (`payer-staging.local`)
- **Hardware:** Debian 13 (trixie) Proxmox LXC 111 (1 GB RAM, `192.168.1.42`).
- **Role:** Dedicated staging web server running native Nginx on Port `8080`.
- **Configuration:** Serves `/srv/staging/sanskritkurs-payer/dist-public` and accepts `rsync` updates over SSH via an unprivileged `deploy` account (`http://payer-staging.local:8080`).

---

## 4. Software Pipeline & Data Flow

```text
[Master Markdown (docs/lektionen/*.md)]
             │
             ▼
[scripts/translation_qa.py] ── (Status Validation & Queue Generation)
             │
             ▼
[scripts/lan_translate.py] ── (Chunking < 1500 chars, YAML Frontmatter)
             │
             ├──► [TM Cache: .payer/tm/<lang>.json] (MD5 Hash Hit? ──► Skip)
             │
             ▼ (Cache Miss)
[HTTP Inference Request] ──► http://nyx.local:8000/v1/chat/completions
             │
             ▼
[Sanitization & Devanāgarī Protection] (scripts/file_processor.py)
             │
             ├──► [TM Storage]
             ▼
[Target Markdown: docs/<lang>/lektionen/*.md]
```

---

## 5. Quality Gates & Verification Standards

1. **Gate A: Tag & Devanāgarī Invariance:**
   Every translated chunk must preserve all Devanāgarī wrappers (`⟪...⟫`) and signal-red markers (`:sig[...]`) without alteration.
2. **Gate B: Residue Scanner:**
   Automated detection of untranslated German fragments (`scan_german_residues`). Files containing residual text are rejected immediately.
3. **Gate C: Single Source of Truth (`translation_qa.py`):**
   The QA queue script is the sole authority on status determination. Ad-hoc heuristics in custom scripts are strictly prohibited.
