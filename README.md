# Gatewise: Flight Delay Passenger Rights Advisor

Chatbot dan papan keberangkatan (*Departure Board*) untuk traveler di hari keberangkatan yang memprediksi risiko keterlambatan keberangkatan ($\ge 15$ menit) serta menjelaskan hak penumpang berdasarkan dokumen resmi (**US DOT** dan **Regulation (EC) No 261/2004**) lengkap dengan sitasi sumber.

## URL Publik (Live — AWS EC2 + Docker Compose + Caddy HTTPS)

- **Aplikasi Web (Gatewise UI):** https://gatewise.spatialbase.id
- **Healthcheck API:** https://gatewise.spatialbase.id/health

> **Status Infrastruktur Live (100% Sesuai PRD):**
> - **Platform:** AWS EC2 (Ubuntu 24.04) + Docker Compose + **Caddy** (HTTPS Let's Encrypt otomatis) + **Cloudflare DNS** (`A Record` → `gatewise.spatialbase.id`).
> - **Seluruh service aktif penuh:** PostgreSQL (`flights_clean`, 5.231.130 baris), Qdrant (173 chunk EU 261 & US DOT, FastEmbed 384-d), MLflow Registry (`flight-delay@champion`), `ml-api`, FastAPI Gateway (`api`), Next.js UI (`ui`), dan Caddy (`restart: unless-stopped`).

---

## Arsitektur Sistem

Diagram arsitektur editable (Draw.io, 2 halaman) tersedia di [docs/architecture.drawio](docs/architecture.drawio) (buka di [app.diagrams.net](https://app.diagrams.net)).

```mermaid
flowchart LR
  U["Traveler (Browser)"] --> CF["Cloudflare DNS\ngatewise.spatialbase.id (A Record)"]
  CF --> CADDY["Caddy HTTPS (:80/:443)\nAWS EC2"]
  CADDY --> UI["Next.js UI (:3000)\nDeparture Board + Chat"]
  CADDY --> API["FastAPI Gateway (:8000)\n/health · /predict · /chat · /departures\n+ Rate Limiter"]
  API --> LLM["OpenRouter LLM\n(Tool Calling)"]
  LLM -->|tool: retrieve| QD["Qdrant (:6333)\n173 Chunks EU 261 & US DOT"]
  LLM -->|tool: predict_delay| ML["ml-api + MLflow (:5000)\nflight-delay@champion"]
  API --> PG["PostgreSQL (:5432)\nflights_clean (5,23 jt baris, RO)"]
```

### Tech Stack
- **Data Pipeline:** Python, pandas + Pandera, PostgreSQL (`flights_clean`, user read-only `gatewise_reader`)
- **ML & Experiment Tracking:** scikit-learn (Logistic Regression, Random Forest, HistGradientBoosting), Optuna, MLflow Registry (`flight-delay@champion`)
- **LLM & RAG:** OpenRouter API (native tool calling tanpa framework agent), FastEmbed (384 dimensi), Qdrant
- **App / API & UI:** FastAPI (`uv`), Next.js (App Router, TypeScript, Tailwind CSS)
- **Container, Proxy & CI/CD:** Docker Compose, Caddy (HTTPS otomatis), AWS EC2 + Cloudflare DNS, GitHub Actions (`ruff`, `pytest`, `tsc`, `next build`, `docker compose config`)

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
# Isi POSTGRES_PASSWORD, APP_PASSWORD, OPENROUTER_API_KEY, DOMAIN di .env
docker compose up -d --build
```

Urutan start otomatis (`depends_on` + `healthcheck`):
`postgres` + `qdrant` + `mlflow` (healthy) → `pipeline` + `doc-ingest` → `trainer` → `ml-api` → `api` → `ui` → `caddy`.

### 2. Deploy / Deploy Ulang di VM Cloud (AWS EC2)
```bash
git pull origin main
chmod +x deploy/deploy.sh
./deploy/deploy.sh
```
Panduan lengkap tersedia di [deploy/README.md](deploy/README.md).

---

## Variabel Lingkungan (`.env`)

Salin dari [.env.example](.env.example). **Jangan pernah commit file `.env` atau API key ke Git.**

| Variabel | Keterangan |
|---|---|
| `POSTGRES_PASSWORD`, `APP_PASSWORD` | Password database PostgreSQL & user read-only `gatewise_reader` |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | Kunci API & model OpenRouter untuk `/chat` |
| `QDRANT_URL`, `MODEL_SERVICE_URL` | Endpoint internal Qdrant dan layanan model MLflow |
| `RATE_LIMIT_PER_MINUTE`, `RATE_LIMIT_CHAT_PER_MINUTE` | Batas laju request per IP untuk menjaga biaya LLM |
| `NEXT_PUBLIC_API_URL` | `/api` (di belakang Caddy) |
| `DOMAIN`, `CORS_ORIGINS` | `gatewise.spatialbase.id` & `https://gatewise.spatialbase.id` |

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
