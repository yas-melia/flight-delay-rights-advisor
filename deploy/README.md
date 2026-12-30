# Panduan Aplikasi, Containerization & Deployment Gatewise

Dokumen ini mencakup implementasi **Aplikasi (`app/api` & `app/ui`)**, **Containerization (`deploy/`)**, serta panduan operasional untuk menjalankan Gatewise secara lokal, uji *clean clone*, deploy ke VM cloud (HTTPS otomatis via Caddy), maupun deploy hybrid (Vercel + Cloudflare).

---

## 1. Ringkasan Komponen Aplikasi

### Backend API (`app/api` — FastAPI)
Server FastAPI (`app/api/main.py`) berperan sebagai gateway aplikasi yang menghubungkan UI, database, model ML, dan orchestrator LLM/RAG:

| Method | Endpoint | Fungsi & Parameter Utama |
|---|---|---|
| `GET` | `/health` | Healthcheck untuk Docker, Caddy, dan monitoring status dependency (`model`, `qdrant`, `llm`). |
| `GET` | `/departures` | Daftar penerbangan untuk Departure Board & statistik hero. Query: `origin` (3 huruf IATA, opsional), `limit` (default `10`, 1–20), `month` (`0`=Semua 2015, `1–12`=Jan–Des, default `2`/Februari). |
| `POST` | `/predict` | Prediksi probabilitas keterlambatan keberangkatan ≥ 15 menit melalui `ml-api` (atau fallback stub jika `MODEL_SERVICE_URL` kosong). |
| `POST` | `/chat` | Chat interaktif dengan tool calling (`predict_delay` & `retrieve`) melalui modul `llm.chat` (atau fallback standalone). |

**Keamanan & Ketahanan API:**
- **CORS** dikonfigurasi melalui `CORS_ORIGINS`.
- **Rate Limiting** (`SlidingWindowRateLimiter` per IP): `RATE_LIMIT_PER_MINUTE` (default 30/menit untuk endpoint umum) dan `RATE_LIMIT_CHAT_PER_MINUTE` (default 10/menit untuk `/chat`), serta batas panjang pesan `MAX_MESSAGE_CHARS=1000`.
- **Graceful Fallback**: bila PostgreSQL, MLflow/`ml-api`, atau Qdrant belum aktif, API tetap dapat melayani request demo menggunakan data sampel terkurasi, `_stub_predict()`, dan `standalone_llm.py`.

### Frontend Web UI (`app/ui` — Next.js 15 + React 19 + Tailwind CSS)
Komponen utama pada `app/ui/src/components/`:
- **`FlightHeroBanner.tsx`**: Ringkasan KPI dinamis (*Flight Ops*) yang menampilkan total rute dan jumlah penerbangan aktual dari PostgreSQL (selaras dengan filter bulan).
- **`DepartureBoard.tsx`**: Tabel jadwal keberangkatan (default 10 baris) dengan *full column sorting*, filter bandara asal (`origin`), dan filter bulan (`Jan–Des 2015` + `All`, default `Feb 2015`).
- **`LeafletRouteMap.tsx` & `FlightRouteMap.tsx`**: Peta interaktif *US Flight Corridor Radar* berbasis Leaflet dengan **2.058 koordinat bandara IATA AS**, animasi jalur rute *origin → destination*, serta *live basemap switcher* tanpa API key (Esri Canvas, OpenStreetMap, Satellite).
- **`PredictionCard.tsx`**: Panel formulir dan hasil prediksi risiko keterlambatan penerbangan.
- **`ChatPanel.tsx` & `SourceModal.tsx`**: Antarmuka chatbot interaktif dengan tampilan sitasi dokumen regulasi (EU 261/2004 & US DOT) yang dapat diklik.
- **`ThemeToggle.tsx`**: Pengalih tema terang/gelap (*Light/Dark mode*).

---

## 2. Menjalankan dari Clean Clone (Stack Penuh — Docker Compose)

```bash
git clone <URL_REPO_GITHUB>
cd flight-delay-rights-advisor
cp .env.example .env
# Edit .env dan isi: POSTGRES_PASSWORD, APP_PASSWORD, OPENROUTER_API_KEY
docker compose up -d --build
```

Urutan start otomatis di `docker-compose.yml`:
1. `postgres`, `qdrant`, dan `mlflow` menyala hingga status `healthy`.
2. `pipeline` memuat dataset Kaggle ke `flights_clean`; `doc-ingest` mengindeks dokumen EU 261 & US DOT ke Qdrant.
3. `trainer` melatih model dan mendaftarkan `flight-delay@champion` ke MLflow jika registry masih kosong (`--if-missing`).
4. `ml-api` memuat model `@champion`, lalu `api` (FastAPI), `ui` (Next.js), dan `caddy` menyala.

### Akses Lokal
- **UI (via Caddy)**: http://localhost:8080
- **API / Swagger**: http://localhost:8001/docs
- **Health check**: http://localhost:8001/health

### Akses Publik (Live Production)
- **Web UI**: https://gatewise.spatialbase.id
- **API / Swagger UI**: https://gatewise.spatialbase.id/api/docs
- **Health check**: https://gatewise.spatialbase.id/health

---

## 3. Deploy ke VM Cloud Publik (HTTPS Otomatis via Caddy)

### Prasyarat VM
- Ubuntu 22.04/24.04 dengan Docker Engine & Docker Compose plugin terpasang.
- Port firewall terbuka: `80/tcp` dan `443/tcp` (serta `22/tcp` untuk SSH).
- DNS A-record domain Anda (mis. `gatewise.domainanda.com`) diarahkan ke IP publik VM.

### Langkah Deploy / Deploy Ulang

```bash
git pull origin main
cp -n .env.example .env
```

Pastikan variabel berikut terisi di `.env`:
- `DOMAIN=gatewise.domainanda.com`
- `PUBLIC_BIND_HOST=0.0.0.0`
- `PUBLIC_HTTP_PORT=80`
- `PUBLIC_HTTPS_PORT=443`
- `NEXT_PUBLIC_API_URL=/api`
- `API_ROOT_PATH=/api` (agar Swagger UI di `/api/docs` memuat `/api/openapi.json` dengan benar)
- `CORS_ORIGINS=https://gatewise.domainanda.com`
- `POSTGRES_PASSWORD`, `APP_PASSWORD`, `OPENROUTER_API_KEY`
- `RATE_LIMIT_CHAT_PER_MINUTE=10` (menjaga kuota OpenRouter tetap aman)

Jalankan skrip deploy:

```bash
chmod +x deploy/deploy.sh
./deploy/deploy.sh
```

Caddy (`deploy/Caddyfile`) otomatis menerbitkan & memperbarui sertifikat TLS Let's Encrypt untuk `DOMAIN`, menambahkan security headers (`nosniff`, `DENY`, `Referrer-Policy`), serta me-route `/` ke `ui:3000` dan `/api/*` + `/health` ke `api:8000`. Semua service jangka panjang memakai `restart: unless-stopped`.

### Verifikasi Setelah Deploy

```bash
curl -fsS https://gatewise.domainanda.com/health
```
- **Web UI**: `https://gatewise.domainanda.com`
- **Swagger UI**: `https://gatewise.domainanda.com/api/docs`

---

## 4. Deploy Hybrid / Demo (Vercel + Cloudflare)

Selain deployment penuh di VM dengan Caddy, frontend Next.js juga siap di-deploy ke **Vercel** (`app/ui/vercel.json`) dengan backend FastAPI diekspos melalui **Cloudflare (Proxy / Tunnel)**:

1. **Frontend (Vercel)**:
   - Set *Root Directory* ke `app/ui`.
   - Set environment variable `NEXT_PUBLIC_API_URL` ke URL HTTPS publik backend (mis. `https://api.domainanda.com`).
2. **Backend (Cloudflare + FastAPI)**:
   - Pastikan `CORS_ORIGINS` di backend menyertakan domain Vercel frontend.
   - Ekspos port `8000` FastAPI melalui Cloudflare Tunnel / Proxy dengan TLS aktif.

---

## 5. Diagram Arsitektur
- Arsitektur Production (Full Stack Docker Compose + Caddy): [`docs/architecture-production.drawio`](../docs/architecture-production.drawio)
- Arsitektur Demo / Hybrid (Vercel + Cloudflare): [`docs/architecture-current.drawio`](../docs/architecture-current.drawio)
