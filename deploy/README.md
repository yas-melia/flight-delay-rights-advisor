# Panduan Deployment & Operasional Gatewise

Dokumen ini menjelaskan cara menjalankan Gatewise secara lokal, uji *clean clone*, dan deploy ke VM cloud dengan HTTPS otomatis melalui Caddy.

## 1. Menjalankan dari Clean Clone (Stack Penuh)

```bash
git clone <URL_REPO_GITHUB>
cd flight-delay-rights-advisor
cp .env.example .env
# Edit .env dan isi: POSTGRES_PASSWORD, APP_PASSWORD, OPENROUTER_API_KEY
docker compose up -d --build
```

Urutan start otomatis di `docker-compose.yml`:
1. `postgres` & `qdrant` & `mlflow` menyala hingga status `healthy`.
2. `pipeline` memuat dataset Kaggle ke `flights_clean`; `doc-ingest` mengindeks dokumen EU 261 & US DOT ke Qdrant.
3. `trainer` melatih model dan mendaftarkan `flight-delay@champion` ke MLflow jika registry masih kosong.
4. `ml-api` memuat model `@champion`, lalu `api` (FastAPI) & `ui` (Next.js) & `caddy` menyala.

## 2. Mode Cepat Standalone (`feat/app-deploy`)

Jika ingin menguji hanya **API + UI + Caddy** tanpa menjalankan pipeline/MLflow:

```bash
cp .env.example .env
docker compose -f docker-compose.app.yml up -d --build
```

Akses:
- UI + Reverse Proxy: `http://localhost` (atau `http://localhost:3000`)
- Healthcheck API: `http://localhost:8000/health` (atau `http://localhost/health`)
- OpenAPI Docs: `http://localhost:8000/docs`

## 3. Deploy ke VM Cloud Publik (HTTPS Otomatis via Caddy)

### Prasyarat VM
- Ubuntu 22.04/24.04 dengan Docker Engine & Docker Compose plugin terpasang.
- Port firewall terbuka: `80/tcp` dan `443/tcp` (dan `22/tcp` untuk SSH).
- DNS A-record domain Anda (mis. `gatewise.domainanda.com`) diarahkan ke IP publik VM.

### Langkah Deploy / Deploy Ulang

```bash
git pull origin main
cp -n .env.example .env
```

Pastikan variabel berikut terisi di `.env`:
- `DOMAIN=gatewise.domainanda.com`
- `NEXT_PUBLIC_API_URL=/api`
- `CORS_ORIGINS=https://gatewise.domainanda.com`
- `POSTGRES_PASSWORD`, `APP_PASSWORD`, `OPENROUTER_API_KEY`
- `RATE_LIMIT_CHAT_PER_MINUTE=10` (menjaga kuota OpenRouter tetap aman)

Jalankan skrip deploy:

```bash
chmod +x deploy/deploy.sh
./deploy/deploy.sh
```

Caddy akan otomatis menerbitkan & memperbarui sertifikat TLS Let's Encrypt untuk `DOMAIN`. Semua service jangka panjang memakai `restart: unless-stopped`.

### Verifikasi Setelah Deploy

```bash
curl -fsS https://gatewise.domainanda.com/health
```

---

## 4. Deploy Gratis 24/7 via Render + Vercel + Cloudflare (`gatewise.spatialbase.id`)

Alternatif tanpa VPS yang tetap auto-deploy dari GitHub dan memenuhi seluruh kriteria URL publik (`HTTPS`, `/health`, secret di platform):

### A. Backend API di Render
1. Buka [dashboard.render.com](https://dashboard.render.com) → **New +** → **Blueprint** (atau **Web Service**).
2. Hubungkan repo GitHub `flight-delay-rights-advisor` (pilih branch `main` atau `feat/app-deploy`).
3. Render otomatis membaca `render.yaml` (`deploy/api.Dockerfile`, healthcheck `/health`).
4. Isi Environment Variable rahasia di dashboard Render (mis. `OPENROUTER_API_KEY`, dan nanti `QDRANT_URL` bila pakai Qdrant Cloud).
5. Catat URL backend yang dihasilkan, mis. `https://gatewise-api.onrender.com`.

### B. Frontend Next.js di Vercel
1. Buka [vercel.com/new](https://vercel.com/new) → import repo GitHub `flight-delay-rights-advisor`.
2. Set **Root Directory** ke `app/ui`.
3. Tambahkan Environment Variables di Vercel:
   - `NEXT_PUBLIC_API_URL` = `/api`
   - `BACKEND_URL` = `https://gatewise-api.onrender.com` *(URL Render Anda)*
4. Klik **Deploy**.

### C. Hubungkan Domain `gatewise.spatialbase.id` di Cloudflare
1. Di Vercel project → **Settings → Domains** → tambahkan `gatewise.spatialbase.id`.
2. Di **Cloudflare Dashboard (`spatialbase.id` → DNS → Records)**, tambahkan record yang diminta Vercel:
   - **Type:** `CNAME` | **Name:** `gatewise` | **Target:** `cname.vercel-dns.com` | **Proxy status:** `DNS only` (awan abu-abu) agar SSL Vercel terbit otomatis.
3. Verifikasi live:
   - UI: `https://gatewise.spatialbase.id`
   - Healthcheck: `https://gatewise.spatialbase.id/health`

> **Tips Render Free Tier:** Agar service tidak *sleep* saat penilaian, tambahkan monitor HTTP gratis (mis. UptimeRobot) ke `https://gatewise.spatialbase.id/health` setiap 5 menit.
