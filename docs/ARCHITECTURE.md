# System Architecture Specification

## 1. Executive Summary

The **Payer Sanskritkurs Translation & Publishing System** is a distributed, multi-node architecture designed for high-performance AI translation, continuous quality assurance, and automated web publishing.

The system decouples **interactive development/pair-programming**, **heavy LLM inference**, **CI execution**, and **live HTTP staging** across four dedicated nodes in the local network.

> [!IMPORTANT]
> All automated translation tasks adhere strictly to the **Single-Process Constraint** (`ps aux | grep lan_translate`) to guarantee 100% VRAM efficiency and maximum throughput (~20 t/s) on `nyx.local`.

---

## 2. Distributed System Topology (Mermaid Diagram)

```mermaid
flowchart TB
    subgraph Workstation["💻 Workstation (nike.local - Mac M2, 24GB VRAM)"]
        IDE["Antigravity IDE / Pair Programmer"]
        SSD["Local NVMe Storage\n(/Volumes/SanDisk1TB/proj/Payer)"]
        GIT["Git Local Workspace & Control Scripts"]
    end

    subgraph Nyx["🚀 Nyx (Dedicated LLM Engine - nyx.local - MacBook Air M4, 32GB VRAM)"]
        MLX["mlx_lm.server (Port 8000)"]
        MODEL["Qwen3.6-35B-A3B-4bit-DWQ\n(24GB allocated)"]
    end

    subgraph GhRunner["⚙️ GH Runner (LXC 110 Debian 13 - gh-runner.local, 6 vCPU, 24GB RAM)"]
        GHR["GitHub Self-Hosted Runner (gh-runner-pve4)"]
        UVPY["Toolchain: uv (Python 3.12) & Node 20"]
        AUDIT["Mobile Link Auditor & Quality Scorer\n• audit_mobile_links.py\n• score_translation_quality.py"]
        VAULT["TM Cache & Session Vault\n(/home/marco/payer_backups)"]
    end

    subgraph Staging["🌐 Payer Staging (LXC 111 Debian 13 - payer-staging.local, 1GB RAM)"]
        NGINX["Native Nginx Web Server\n• /srv/staging/sanskritkurs-payer/dist-public\n• HTTP: Port 8080"]
    end

    subgraph GitHub["☁️ GitHub Remote"]
        GH_REPO["birchville-org/sanskritkurs-payer (main)"]
        GHCR["GitHub Container Registry (ghcr.io)"]
        GH_PAGES["GitHub Pages (ubuntu-latest deploy.yml)"]
    end

    %% Interactions & Styling
    IDE -->|Local Dev & Editing| SSD
    GIT -->|Push Code / Commit| GH_REPO
    GIT -->|HTTP Chunks / Weg B| MLX
    MLX -->|Inference| MODEL
    GH_REPO -->|Long-Polling WebSocket| GHR
    GHR -->|Build VitePress DE/EN| UVPY
    GHR -->|Execute Mobile & Quality Audit| AUDIT
    GHR -->|Create Backups| VAULT
    GHR -->|rsync over SSH deploy@payer-staging.local| NGINX
    GH_REPO -->|Tags vX.Y.Z on ubuntu-latest| GHCR
    GH_REPO -->|Tags vX.Y.Z on ubuntu-latest| GH_PAGES

    style Workstation fill:#03192e,color:#fff,stroke:#48626e,stroke-width:2px
    style Nyx fill:#241500,color:#fff,stroke:#e67e22,stroke-width:2px
    style GhRunner fill:#1b4332,color:#fff,stroke:#2d6a4f,stroke-width:2px
    style Staging fill:#1e3a5f,color:#fff,stroke:#48626e,stroke-width:2px
    style GitHub fill:#2d3748,color:#fff,stroke:#4a5568,stroke-width:2px
```

---

## 3. Node Specifications & Role Distribution

| Node | OS & Hardware | Primary Responsibilities | Network Endpoints |
| :--- | :--- | :--- | :--- |
| **nike.local** | macOS (Apple Silicon M2, 24GB Unified Memory/VRAM) | • Interactive Pair Programming with Antigravity IDE<br>• Code Editing & Git Control<br>• Translation Runner Trigger (`lan_translate.py`) | Local NVMe (`/Volumes/SanDisk1TB/proj/Payer`) |
| **nyx.local** | macOS (MacBook Air M4, 32GB Unified Memory/VRAM) | • Dedicated 35B Heavy LLM Mass Translation Server<br>• Zero-Cost Local Inference (~20 tokens/sec) | `http://nyx.local:8000` |
| **gh-runner.local** | Debian 13 (trixie) Proxmox LXC 110 (6 vCPU, 24GB RAM) | • GitHub Self-Hosted Runner (`gh-runner-pve4`, labels `self-hosted, linux, x64`)<br>• VitePress Quality Gate & Build Server (`uv` Python 3.12 + Node 20)<br>• Mobile Link Auditor & Quality Benchmark Engine<br>• Automated TM & Session Vault Manager | • IP / SSH: `marco@gh-runner.local` (`192.168.1.41`) |
| **payer-staging.local** | Debian 13 (trixie) Proxmox LXC 111 (1GB RAM) | • Dedicated Live-Staging HTTP Host<br>• Native Nginx serving `/srv/staging/sanskritkurs-payer/dist-public` on Port 8080<br>• Least-privilege SSH `deploy` target (`rsync` only) | • SSH: `deploy@payer-staging.local` (`192.168.1.42`)<br>• Public Staging: `http://payer-staging.local:8080` |

---

## 4. Pipeline Execution Workflows

### 4.1. AI Mass Translation Pipeline (Weg B Strategy)
- **Sequential 1-to-1 Translation**: Strict single-process rule to prevent VRAM context-switching stalls on `nyx.local`.
- **Completion Criteria**: 100% clean files (136/136) with 0 fallbacks before transitioning to the next language.
- **Priority Queue Overrides**: Priority order configured via `priority_override = ["en", "bg"]` in `generate_report.py`, automatically falling back to highest completion % descending.
- **Force Session (Weg B)**: Full fresh translations (`-f`) bypass legacy cached fallbacks.

### 4.2. CI/CD Quality Gate & Staging Pipeline (`ci.yml`)
When code is pushed to `main` (or triggered via `workflow_dispatch`):
1. **GitHub Runner Event**: GitHub dispatches `ci.yml` via outbound long-polling to `gh-runner-pve4` (`gh-runner.local`).
2. **Environment Provisioning**: Sets up `uv` + Python 3.12 (with `lingua-language-detector`) and Node 20 (`npm ci`).
3. **Integrity & Unit Validation**: Runs `python3 scripts/pre_push_check.py` (zero-HTML, YAML frontmatter, container boundaries `::::`, QA dropdown parity) and `node --test scripts/tests/*.test.mjs`.
4. **Curated Site Generation**: Compiles VitePress (`DE` & `EN` published via `ACTIVE_LOCALES`; 45 automated translations archived in-repo) with `NODE_OPTIONS=--max-old-space-size=16384`.
5. **Live Staging Deployment**: Synchronizes `docs/.vitepress/dist-public/` via `rsync` over SSH (`deploy@payer-staging.local:/srv/staging/sanskritkurs-payer/dist-public/`) and verifies HTTP 200 on `http://payer-staging.local:8080/` and `/en/`.
6. **Mobile & Link Audit**: Executes `scripts/audit_mobile_links.py` to verify internal links and PWA manifest integrity.
7. **Quality Benchmark**: Executes `scripts/score_translation_quality.py` to compute Devanāgarī preservation ratios.
8. **Auxiliary QA & Remnant Scan**: Executes `scripts/qa_german_remnants.py -l en`.
9. **Vault Archiving**: Archives `.payer/tm/` to ``/home/marco/payer_backups/tm_backup_<timestamp>.tar.gz``.

### 4.3. Release Pipeline (`deploy.yml`)
When an official release tag (e.g. `v3.1.0`) is pushed:
1. GitHub-hosted `ubuntu-latest` runners build multi-platform Docker images (`linux/amd64`, `linux/arm64`) for `ghcr.io` and deploy VitePress + MkDocs (`/dev-docs/`) to GitHub Pages.

---

## 5. Architectural Log & Change History

| Date | Category | Description | Impact |
| :--- | :--- | :--- | :--- |
| **2026-08-11** | **Artifact Exporter** | Added automated PDF & EPUB exporter (`export_pdf_epub.py`) and release asset uploader. | Publishes EPUB & PDF course books on GitHub Releases. |
| **2026-08-11** | **Auditing & QA** | Added Mobile Link Auditor (`audit_mobile_links.py`) and Quality Scorer (`score_translation_quality.py`). | Automated link, PWA, and Devanāgarī preservation scoring. |
| **2026-08-11** | **Staging Server** | Decommissioned `payer-author-staging` container; consolidated on public staging (8080). | Single production staging host on port 8080. |
| **2026-08-11** | **Node Hardware** | Specified `nyx.local` as MacBook Air M4 (32GB Unified Memory/VRAM). | Documented exact M4 generation architecture. |
| **2026-08-11** | **Workstation** | Identified primary Mac workstation as `nike.local` (M2, 24GB VRAM). | Documented node hostname and Apple Silicon M2 specs. |
| **2026-08-11** | **Infrastructure** | Added `nataraja` (Pop!_OS Intel Mac 32GB RAM) as dedicated GitHub Self-Hosted Runner. | Shifted site builds and Docker multi-arch builds off Workstation Mac. |
| **2026-08-11** | **Staging Suite** | Integrated Local Staging Web Server (`http://nataraja.local:8080`) into Nataraja CI workflow. | Enables instant local network preview of built site on any device. |
| **2026-08-11** | **AI Infrastructure** | Provisioned Ollama (`nomic-embed-text`, `qwen2.5:7b`) on Nataraja. | Offloaded embeddings & secondary checks from `nyx.local:8000`. |
| **2026-08-11** | **Backup System** | Activated automated TM Cache Vault archiving on Nataraja. | Guaranteed 100% recovery safety for translation memory files. |
| **2026-08-11** | **Pipeline Logic** | Configured `generate_report.py` priority queue sequence (`EN` ➔ `BG`). | Enforced exact Weg B sequence override requested by user. |
| **2026-08-12** | **Semantic AI Search** | Integrated `PayerSemanticSearch.vue` frontend component & pre-compiled vector index (`docs/public/vector_index.json`). | Enables instant, 100% client-side semantic vector search in browser without server dependencies. |
| **2026-11-23** | **Search Simplification (YAGNI)** | Removed Semantic AI Search / WebGPU RAG / ONNX workers and `vector_index*.json` artifacts (~69 MB). | Keeps VitePress MiniSearch (with IAST normalization) and Grammar Index as zero-overhead lookup. |
| **2026-12-11** | **Curated Publishing Policy** | Restricted public VitePress/PWA builds to curated `DE` & `EN` editions; archived 45 automatic translations in-place pending native-speaker specialist curation. | Reduces build artifacts by ~90% while preserving all 45 drafts for one-line re-activation in `languages.mjs`. |
| **2026-12-25** | **Proxmox LXC Split (CI & Staging)** | Replaced `nataraja.local` with two dedicated Debian 13 Proxmox LXC hosts: `gh-runner.local` (`gh-runner-pve4`, `uv` Python 3.12 + Node 20) and `payer-staging.local` (native Nginx `:8080`, `rsync` over SSH via least-privilege `deploy` user). | Separates CI builds from HTTP staging, fixes Python 3.12 toolchain on Debian 13 via `uv`, and verifies HTTP 200 after deployment. |

