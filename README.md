# Gatewise: Flight Delay Passenger Rights Advisor

Chatbot dan papan keberangkatan (*Departure Board*) untuk traveler di hari keberangkatan yang memprediksi risiko keterlambatan keberangkatan ($\ge 15$ menit) serta menjelaskan hak penumpang berdasarkan dokumen resmi (**US DOT** dan **Regulation (EC) No 261/2004**) lengkap dengan sitasi sumber.

## URL Publik (Live) & Status Deployment

- **Aplikasi Web (Gatewise UI):** https://gatewise.spatialbase.id
- **Healthcheck API:** https://gatewise.spatialbase.id/health
- **Backend API (Direct):** https://gatewise-api.vercel.app/health

> **Status Hosting Saat Ini (Pra-Revisi M3):**
> - **URL Publik (`https://gatewise.spatialbase.id`)** saat ini di-host 24/7 di **Vercel (Next.js + FastAPI Serverless) + Cloudflare DNS** agar stabil saat presentasi:
>   - **Aktif live:** UI Departure Board + Chat Advisor, OpenRouter LLM (`anthropic/claude-sonnet-5.5`) dengan *tool calling* (`retrieve` & `predict_delay`), sitasi sumber resmi (`[1]`, EUR-Lex & US DOT), serta rate limiter.
>   - **Belum terhubung di Vercel Serverless:** PostgreSQL (`flights_clean`), Qdrant (173 chunk FastEmbed), dan MLflow (`flight-delay@champion`) — sehingga prediksi pada URL publik sementara memakai mode `stub` dan retrieval memakai korpus ringkas *in-memory*.
> - **Stack Penuh (PostgreSQL + Qdrant + MLflow `@champion` + Caddy HTTPS)** sudah terintegrasi penuh di branch **`main`** via `docker compose up -d --build` (lulus *clean clone*), dan menjadi target migrasi penuh ke VM Cloud (AWS EC2) pada revisi M3 (24–26 Des).

---

## Arsitektur Sistem

Diagram arsitektur editable (Draw.io, 2 halaman) tersedia di [docs/architecture.drawio](docs/architecture.drawio) (buka di [app.diagrams.net](https://app.diagrams.net)).

### 1. Deployment Publik Saat Ini (Vercel + Cloudflare)

```mermaid
flowchart LR
  U["Traveler (Browser)"] --> CF["Cloudflare DNS\ngatewise.spatialbase.id (CNAME)"]
  CF --> VUI["Vercel Next.js UI\n(gatewise-ui)\n/health & /api/* rewrite"]
  VUI --> VAPI["Vercel FastAPI\n(gatewise-api)\n+ Rate Limiter"]
  VAPI --> LLM["OpenRouter LLM\n(Tool Calling)"]
  LLM -->|tool: retrieve| CORP["Korpus Ringkas In-Memory\nEU 261/2004 & US DOT"]
  LLM -->|tool: predict_delay| STUB["Stub Predictor\n(model_version: stub)"]
```

### 2. Arsitektur Penuh — Clean Clone / Target VM Cloud (Docker Compose di `main`)

```mermaid
flowchart LR
  U["Traveler (Browser)"] --> CADDY["Caddy HTTPS"]
  CADDY --> UI["Next.js UI (:3000)"]
  CADDY --> API["FastAPI Gateway (:8000)\n+ Rate Limiter"]
  API --> LLM["OpenRouter LLM\n(Tool Calling)"]
  LLM -->|tool: retrieve| QD["Qdrant (384-d)\n173 Chunks EU 261 & US DOT"]
  LLM -->|tool: predict_delay| ML["ml-api + MLflow (:5000)\nflight-delay@champion"]
  API --> PG["PostgreSQL (:5432)\nflights_clean (5,23 jt baris, RO)"]
```

### Tech Stack
- **Data Pipeline:** Python, pandas + Pandera, PostgreSQL (`flights_clean`)
- **ML & Experiment Tracking:** scikit-learn (Logistic Regression, Random Forest, HistGradientBoosting), Optuna, MLflow Registry (`flight-delay@champion`)
- **LLM & RAG:** OpenRouter API (native tool calling tanpa framework agent), FastEmbed (384 dimensi), Qdrant
- **App / API & UI:** FastAPI (`uv`), Next.js (App Router, TypeScript, Tailwind CSS)
- **Container, Proxy & CI/CD:** Docker Compose, Caddy (HTTPS otomatis), Vercel + Cloudflare, GitHub Actions (`ruff`, `pytest`, `tsc`, `next build`, `docker compose config`)

---

## Kontrak Antarmuka API

| Endpoint | Method | Input | Output |
|---|---|---|---|
| `/health` | `GET` | - | `{status, service, version, checks}` |
| `/predict` | `POST` | `{airline, origin_airport, destination_airport, flight_date, scheduled_departure}` | `{probability, label, model_version}` |
| `/chat` | `POST` | `{session_id, message}` | `{answer, sources[], prediction, tool_trace[]}` |
| `/departures` | `GET` | `?origin=JFK&limit=8` (opsional) | `{departures[], source}` |

Format error standar di seluruh endpoint:
```json
{
  "error_code": "VALIDATION_ERROR",
  "message": "Penjelasan error yang ramah pengguna"
}
```

---

## Cara Menjalankan

### 1. Clean Clone — Stack Penuh (Docker Compose di `main`)
```bash
git clone https://github.com/yas-melia/flight-delay-rights-advisor.git
cd flight-delay-rights-advisor
cp .env.example .env
# Isi POSTGRES_PASSWORD, APP_PASSWORD, OPENROUTER_API_KEY di .env
docker compose up -d --build
```

Urutan start otomatis:
`postgres` + `qdrant` + `mlflow` (healthy) → `pipeline` + `doc-ingest` → `trainer` → `ml-api` → `api` → `ui` → `caddy`.

### 2. Mode Cepat Standalone (`api` + `ui` + `caddy`)
```bash
cp .env.example .env
docker compose -f docker-compose.app.yml up -d --build
```
Akses lokal:
- UI Gatewise: http://localhost (atau http://localhost:3000)
- Healthcheck: http://localhost:8000/health
- Swagger OpenAPI: http://localhost:8000/docs

### 3. Deployment Publik
Panduan lengkap untuk **Vercel + Cloudflare (`gatewise.spatialbase.id`)** maupun **VM Cloud (AWS EC2 + Docker Compose + Caddy HTTPS)** tersedia di [deploy/README.md](deploy/README.md).

---

## Variabel Lingkungan (`.env`)

Salin dari [.env.example](.env.example). **Jangan pernah commit file `.env` atau API key ke Git.**

| Variabel | Keterangan |
|---|---|
| `POSTGRES_PASSWORD`, `APP_PASSWORD` | Password database PostgreSQL & user read-only `gatewise_reader` |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | Kunci API & model OpenRouter untuk `/chat` |
| `QDRANT_URL`, `MODEL_SERVICE_URL` | Endpoint internal Qdrant dan layanan model MLflow |
| `RATE_LIMIT_PER_MINUTE`, `RATE_LIMIT_CHAT_PER_MINUTE` | Batas laju request per IP untuk menjaga biaya LLM |
| `NEXT_PUBLIC_API_URL`, `BACKEND_URL` | URL API untuk frontend Next.js & rewrite Vercel |
| `DOMAIN`, `CORS_ORIGINS` | Domain publik HTTPS (Caddy / CORS) |

---

## Pengujian & CI

Workflow CI di [.github/workflows/ci.yml](.github/workflows/ci.yml) berjalan otomatis di setiap push dan Pull Request:
- **API Lint & Pytest:** `ruff check app/api tests/test_app.py` dan `python -m pytest -v tests/test_app.py` (9 unit & contract tests termasuk validasi IATA, tanggal, error contract, dan rate limiting).
- **UI Typecheck & Build:** `npm run typecheck` (`tsc --noEmit`) dan `npm run build` (`next build`).
- **Docker Compose Validation:** `docker compose config -q` dan `docker compose -f docker-compose.app.yml config -q`.

---

## Tim & Pembagian Tugas

| Anggota | Peran | Branch |
|---|---|---|
| **Yasmin** (Ketua & Presenter) | Data Pipeline (Ingestion, Cleaning, Storage) & PPT | `feat/data-pipeline` |
| **Nurmanaman** | Model ML, Evaluasi, & MLflow Registry (`@champion`) | `feat/model-mlflow` |
| **Bintang** | LLM Tool Calling & RAG (Qdrant + FastEmbed) | `feat/agent-rag` |
| **Bayu Kurniawan** | App / FastAPI, Chat UI, Docker Compose, CI, & Deploy | `feat/app-deploy` |
| **Alifa Tyas** | Uji Prompt Injection, Keamanan, Integrator, & Clean Clone | `feat/security-docs` |
