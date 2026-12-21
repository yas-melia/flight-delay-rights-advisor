# Gatewise — Flight Delay & Passenger Rights Advisor

**Final Project AI Engineer · Kelompok 5 — Neural Rookies**

Gatewise membantu penumpang memperkirakan peluang keterlambatan keberangkatan penerbangan minimal 15 menit dan memahami hak penumpang saat terjadi keterlambatan, pembatalan atau penolakan naik pesawat. Aplikasi menggabungkan klasifikasi machine learning dari data historis penerbangan dan LLM dengan retrieval dokumen aturan resmi. Hasil prediksi dan jawaban bersumber disajikan melalui departure board dan chat web.

[Repository GitHub](https://github.com/yas-melia/flight-delay-rights-advisor) · **URL aplikasi publik:** menunggu deployment.

## Status proyek

README ini merupakan dokumentasi integrasi sebelum presentasi kelas. Modul pipeline dan LLM/RAG tersedia pada feature branch masing-masing. Integrasi model ML, API, UI, deployment, dan pengujian clean clone masih berlangsung.

| Komponen | Branch | Status |
|---|---|---|
| Pipeline data | [`feat/data-pipeline`](https://github.com/yas-melia/flight-delay-rights-advisor/tree/feat/data-pipeline) | Implementasi tersedia; menunggu review integrasi |
| Model ML dan MLflow | `feat/model-mlflow` | Menunggu kontribusi model final |
| LLM tool calling dan RAG | [`feat/agent-rag`](https://github.com/yas-melia/flight-delay-rights-advisor/tree/feat/agent-rag) | Implementasi dan hasil evaluasi tersedia; prediksi masih memakai stub jika `PREDICT_URL` kosong |
| API, UI, Compose dan deployment | `feat/app-deploy` | Dalam pengembangan |
| Security, integrator dan dokumentasi | `feat/security-docs` | Dalam pengembangan; memerlukan pengujian sistem gabungan |

## Daftar isi

- [Visi dan ruang lingkup](#visi-dan-ruang-lingkup)
- [Menjalankan Gatewise](#menjalankan-gatewise)
- [Data dan dokumen referensi](#data-dan-dokumen-referensi)
- [Arsitektur dan teknologi](#arsitektur-dan-teknologi)
- [Data pipeline](#data-pipeline)
- [Model ML dan MLflow](#model-ml-dan-mlflow)
- [LLM tool calling dan retrieval](#llm-tool-calling-dan-retrieval)
- [Kontrak antarmuka](#kontrak-antarmuka)
- [Pengujian dan keamanan](#pengujian-dan-keamanan)
- [Struktur repository dan tim](#struktur-repository-dan-tim)
- [Milestone](#milestone)
- [Kriteria penerimaan](#kriteria-penerimaan)
- [Keterbatasan](#keterbatasan)

## Visi dan ruang lingkup

**Pengguna utama** adalah traveler pada hari keberangkatan yang ingin mengetahui kemungkinan delay dan tindakan yang dapat dipertimbangkan apabila terjadi gangguan penerbangan.

Gatewise dirancang untuk mendukung tiga skenario:

1. Traveler memilih penerbangan atau mengisi maskapai, bandara asal/tujuan, tanggal, dan jam keberangkatan untuk mendapatkan probabilitas delay.
2. Traveler menanyakan hak penumpang. LLM memanggil retrieval dan menampilkan sumber regulasi yang relevan dengan yurisdiksi perjalanan.
3. Traveler menanyakan prediksi dan hak penumpang dalam satu percakapan. LLM dapat memanggil kedua tool, lalu menyusun jawaban berdasarkan hasil masing-masing.

| In scope | Out of scope |
|---|---|
| Pipeline otomatis ke PostgreSQL | Status dan posisi pesawat real-time |
| Prediksi `DepDel15`, evaluasi dan MLflow | Pemesanan atau pembayaran tiket |
| RAG, OpenRouter dan jawaban bersumber | Pengajuan klaim otomatis |
| Departure board, chat web, API dan deployment | Akun pengguna |
| Pengujian prompt injection dan clean clone | Nasihat hukum yang mengikat |

Target keberhasilan proyek meliputi model yang mengungguli baseline pada test set temporal, jawaban hak penumpang bersumber, pengujian keamanan yang dapat diulang, serta aplikasi yang dapat dijalankan dari clean clone.

## Menjalankan Gatewise

### Prasyarat

- Git untuk mengambil repository.
- Docker Desktop dengan engine aktif dan Docker Compose v2.
- Koneksi internet untuk menarik Docker image, mengambil dataset jika belum tersedia, mengunduh model embedding pada penggunaan awal, dan mengakses OpenRouter.
- API key OpenRouter yang aktif dan memiliki kredit untuk model yang dipilih. Database PostgreSQL dan Qdrant lokal dibuat oleh Docker Compose.

### Meninjau pipeline dan RAG yang tersedia sekarang

Branch `feat/agent-rag` juga memuat pipeline data. Gunakan branch ini untuk mencoba dua komponen yang tersedia sebelum integrasi final. Dari terminal PowerShell, masuk ke folder tempat ingin menyimpan project dan jalankan:

```powershell
git clone --branch feat/agent-rag --single-branch https://github.com/yas-melia/flight-delay-rights-advisor.git gatewise-review
cd gatewise-review
Copy-Item .env.example .env
```

Jika ingin meninjau pipeline Yasmin secara terpisah, clone `feat/data-pipeline` dengan nama folder lain.

### Konfigurasi environment

Isi `.env` sesuai `.env.example` pada branch yang dijalankan. Contoh struktur konfigurasi yang tersedia di branch RAG:

```dotenv
POSTGRES_PASSWORD=
APP_PASSWORD=
START_MONTH=2015-01
END_MONTH=2015-12
RAW_DIR=./data

OPENROUTER_API_KEY=
OPENROUTER_MODEL=anthropic/claude-sonnet-5.5
PREDICT_URL=
```

| Variabel | Fungsi |
|---|---|
| `POSTGRES_PASSWORD` | Password akun PostgreSQL yang digunakan pipeline untuk menulis data |
| `APP_PASSWORD` | Password akun `gatewise_reader` dengan hak baca tabel penerbangan |
| `START_MONTH`, `END_MONTH` | Rentang bulan pemrosesan, inklusif |
| `RAW_DIR` | Folder tiga CSV sumber; default `./data` |
| `OPENROUTER_API_KEY` | Autentikasi OpenRouter untuk LLM |
| `OPENROUTER_MODEL` | Model yang mendukung tool calling |
| `PREDICT_URL` | URL endpoint model, misalnya `http://api:8000/predict` setelah API siap; kosong mengaktifkan stub |

Qdrant lokal digunakan melalui `http://qdrant:6333` di jaringan Docker. Konfigurasi branch RAG menetapkannya pada service Compose. Jika menjalankan LLM di luar Compose, `QDRANT_URL` secara default menggunakan `http://localhost:6333`.

Simpan kredensial asli di `.env` lokal atau secret manager platform deployment. Commit hanya template `.env.example`, tanpa nilai secret.

### Menyiapkan dataset

Pipeline mencoba mengunduh arsip Kaggle ketika CSV tidak ditemukan. Sebagai alternatif apabila unduhan otomatis mengalami kendala, letakkan tiga file berikut langsung di folder `RAW_DIR`.

```text
data/
├── flights.csv
├── airports.csv
└── airlines.csv
```

Sumber dataset: [Kaggle — 2015 Flight Delays and Cancellations](https://www.kaggle.com/datasets/usdot/flight-delays/data?select=flights.csv).

### Menjalankan layanan

Dari root repository branch review:

```powershell
docker compose up --build -d
docker compose logs -f pipeline
docker compose ps -a
```

Pipeline merupakan one-shot job. Status `Exited (0)` berarti job selesai. Periksa juga `rag-ingest`: service ini mengindeks korpus ke Qdrant dan selesai dengan exit code 0. PostgreSQL dan Qdrant merupakan service yang tetap berjalan.

```powershell
docker compose logs rag-ingest
docker compose run --rm chat
```

Perintah terakhir membuka percakapan LLM di terminal. Contoh pertanyaan:

- "Halo!"
- "Apa saja hak penumpang jika penerbangan dibatalkan di Amerika Serikat?"
- "Berapa peluang delay penerbangan AA dari JFK ke LAX tanggal 2027-01-05 jam 18:30?"
- "Bagaimana jika penerbangan Paris–Roma dibatalkan?"

Jika `PREDICT_URL` masih kosong, jawaban prediksi menggunakan nilai stub dan menandainya dengan `model_version: "stub"`. Angka stub hanya untuk pengujian kontrak.

| Layanan | Akses / pemeriksaan |
|---|---|
| PostgreSQL | Host `postgres:5432` di jaringan Compose |
| Qdrant Dashboard | [http://localhost:6333/dashboard](http://localhost:6333/dashboard) |
| LLM CLI | `docker compose run --rm chat` |
| Web Gatewise | URL lokal dan publik menunggu modul UI/deployment |
| FastAPI health | Target `http://localhost:8000/health`, setelah API terintegrasi |
| MLflow | Target service `mlflow`, setelah modul model terintegrasi |

Untuk menghentikan layanan setelah pengujian, gunakan `docker compose down`. Docker volume mempertahankan data PostgreSQL dan Qdrant sehingga indeks dan database dapat digunakan kembali.

### Menjalankan versi integrasi final

Setelah seluruh Pull Request disetujui dan digabungkan, target reproduksinya adalah:

```powershell
git clone https://github.com/yas-melia/flight-delay-rights-advisor.git
cd flight-delay-rights-advisor
Copy-Item .env.example .env
# Isi konfigurasi dan API key sesuai template pada repo final.
docker compose up --build
```

Layanan yang direncanakan adalah `postgres`, `pipeline`, `qdrant`, `rag-ingest` (disebut `doc-ingest` di PRD), `mlflow`, `trainer`, `api` dan `ui`. Validasi clean clone menetapkan bahwa data, indexing, dan training awal berjalan otomatis melalui Compose. Bagian ini perlu diuji ulang setelah branch ML dan deployment tersedia.

## Data dan dokumen referensi

### Data penerbangan

Dataset US DOT Flight Delays 2015 berisi riwayat penerbangan komersial di Amerika Serikat. Model belajar dari pola keterlambatan historis berdasarkan maskapai, rute, waktu dan informasi jadwal.

| File | Jumlah data sumber | Peran |
|---|---:|---|
| `flights.csv` | 5.819.079 penerbangan | Data jadwal, rute, waktu aktual dan delay; sumber label klasifikasi |
| `airports.csv` | 322 bandara | Kode IATA, nama, kota, negara bagian, negara dan koordinat |
| `airlines.csv` | 14 maskapai | Pemetaan kode maskapai ke nama maskapai |

Kode `ORIGIN_AIRPORT` dan `DESTINATION_AIRPORT` dicocokkan dengan `IATA_CODE` di referensi bandara. Kode `AIRLINE` dicocokkan dengan `IATA_CODE` di referensi maskapai.

**Target prediksi:**

```text
dep_del15 = 1, jika DEPARTURE_DELAY >= 15 menit
dep_del15 = 0, jika DEPARTURE_DELAY < 15 menit
```

Departure delay dan arrival delay memiliki makna berbeda. Mengacu pada masukan Kak Farah, pesawat dapat berangkat +2 menit tetapi tiba +24 menit, misalnya akibat holding. Arrival delay dapat dianalisis terpisah. Prediksi utama Gatewise adalah risiko keterlambatan keberangkatan.

### Dokumen RAG

Korpus branch RAG memuat lima snapshot PDF yang diambil pada 21 Desember 2026. Metadata sumber dan SHA-256 tersedia di [`llm/corpus/manifest.json`](https://github.com/yas-melia/flight-delay-rights-advisor/blob/feat/agent-rag/llm/corpus/manifest.json).

| Sumber resmi | Chunk | Cakupan |
|---|---:|---|
| [Regulation (EC) No 261/2004 — EUR-Lex](https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX:32004R0261) | 83 | Denied boarding, cancellation, long delay untuk penerbangan yang tercakup aturan UE |
| [US DOT — Refunds](https://www.transportation.gov/individuals/aviation-consumer-protection/refunds) | 17 | Pengembalian dana dalam cakupan aturan AS |
| [US DOT — Bumping & Oversales](https://www.transportation.gov/individuals/aviation-consumer-protection/bumping-oversales) | 17 | Penolakan naik pesawat dan overbooking |
| [US DOT — Airline Cancellation and Delay Dashboard](https://www.transportation.gov/airconsumer/airline-cancellation-delay-dashboard) | 24 | Komitmen maskapai AS terkait gangguan penerbangan |
| [DOT OIG Audit Report AV2025003 (2024)](https://www.oig.dot.gov/sites/default/files/library-items/DOT%20Flight%20Delays%20and%20Cancellations%20Final%20Report_10.23.2024.pdf) | 32 | Konteks kualitas data dan penyebab delay |

Total korpus yang dilaporkan pada branch RAG adalah **173 chunk**. Cakupan yurisdiksi perlu ditentukan berdasarkan rute, maskapai, dan kondisi kejadian. Ambang 15 menit pada model ML merupakan definisi target statistik; chatbot harus menggunakan ketentuan yang relevan untuk menjelaskan hak penumpang.

## Arsitektur dan teknologi

### Arsitektur runtime (target integrasi)

```mermaid
flowchart LR
    U["Traveler"] --> UI["Next.js + assistant-ui<br/>Departure board dan chat"]
    UI --> API["FastAPI"]
    API --> CHAT["POST /chat"]
    API --> PRED["POST /predict"]
    CHAT --> LLM["OpenRouter LLM"]
    LLM --> DEC{"Pilih tool"}
    DEC -->|Hak penumpang| R["retrieve"]
    R --> Q[("Qdrant")]
    Q --> R
    R --> LLM
    DEC -->|Prediksi delay| T["predict_delay"]
    T --> PRED
    PRED --> M["Model flight-delay@champion"]
    M --> T
    T --> LLM
    DEC -->|Sapaan / jawaban langsung| J["Jawaban"]
    LLM --> J
    J --> API
    API --> UI
```

LLM dipanggil langsung melalui OpenRouter API dengan daftar tool yang diizinkan. Logika loop tool calling dikendalikan kode aplikasi, tanpa framework agent. LLM dapat menentukan kapan membutuhkan pencarian dokumen, prediksi ML, keduanya, atau jawaban langsung.

### Alur data dan training

```mermaid
flowchart LR
    F["flights.csv<br/>airports.csv<br/>airlines.csv"] --> I["Ingestion + cleaning<br/>pandas dan Pandera"]
    I --> PG[("PostgreSQL<br/>flights_clean")]
    PG --> TR["Temporal split<br/>training + evaluasi"]
    TR --> MF["MLflow runs<br/>Model Registry"]
    MF --> C["flight-delay@champion"]
    C --> P["POST /predict"]
    PDF["PDF snapshot<br/>US DOT + EU 261 + OIG"] --> CH["Chunking + metadata"]
    CH --> EM["FastEmbed<br/>384 dimensi"]
    EM --> Q[("Qdrant")]
    Q --> RE["retrieve"]
```

### Tech stack

| Lapisan | Teknologi / implementasi |
|---|---|
| Data pipeline | Python, pandas, Pandera, validasi IATA dan skrip ingestion |
| Relational storage | PostgreSQL 16, tabel `flights_clean` dan user read-only |
| Machine learning | scikit-learn: Logistic Regression, Random Forest, HistGradientBoosting |
| Experiment tracking | MLflow, Model Registry, alias `@champion` |
| Document processing | PDF snapshot, chunking per heading/ayat, metadata sumber |
| Embedding | FastEmbed, `BAAI/bge-small-en-v1.5` (384 dimensi) |
| Vector database | Qdrant |
| LLM | OpenRouter API, direct tool calling |
| Backend / frontend (target) | FastAPI, Next.js + assistant-ui |
| Dependensi | requirements Python pada branch tersedia; uv direncanakan pada integrasi final |
| Deployment (target) | Docker Compose, VM cloud, Caddy HTTPS |
| CI dan pengujian | GitHub Actions, Ruff, unittest dan pytest sesuai modul |

## Data pipeline

Implementasi: [`pipeline/` pada feat/data-pipeline](https://github.com/yas-melia/flight-delay-rights-advisor/tree/feat/data-pipeline/pipeline).

| Tahap | Detail |
|---|---|
| Ingestion | Memeriksa CSV lokal, mengunduh ZIP Kaggle bila diperlukan dengan retry dan timeout, memvalidasi arsip, mencatat checksum sumber |
| Cleaning | Normalisasi kolom dan format jam, validasi schema, filter periode, membuang penerbangan cancelled/diverted, null atau kode IATA tidak valid, menurunkan `dep_del15` |
| Storage | Memuat data ke staging table PostgreSQL, mengganti data periode yang diproses dalam transaksi, memasukkan record unik, membuat index dan akun read-only |
| Reporting | Mencatat jumlah baris per tahap dan menghasilkan manifest serta sampel maksimal 1.000 baris |

Pipeline membaca data secara batch. Arsip mentah dan hasil olahan yang berukuran besar disimpan lokal atau pada storage deployment.

### Kontrak tabel `flights_clean`

| Kolom | Tipe / fungsi |
|---|---|
| `flight_date` | Date — referensi split waktu |
| `month`, `day_of_week` | Integer — fitur kalender |
| `scheduled_departure` | String HH:MM sesuai waktu lokal bandara |
| `airline` | Kode IATA maskapai |
| `origin_airport`, `destination_airport` | Kode IATA bandara |
| `distance` | Integer — jarak penerbangan |
| `dep_del15` | Binary label (0/1) |
| `flight_number` | Integer — identitas penerbangan |

Primary key terdiri dari `flight_date`, `airline`, `flight_number`, `origin_airport`, `destination_airport`, dan `scheduled_departure`. Skema lengkap tersedia di [`pipeline/schema.sql`](https://github.com/yas-melia/flight-delay-rights-advisor/blob/feat/data-pipeline/pipeline/schema.sql).

### Idempotensi dan pemeriksaan database

```powershell
docker compose exec postgres psql -U postgres -d gatewise -c "SELECT count(*) FROM flights_clean"
docker compose run --rm pipeline
docker compose exec postgres psql -U postgres -d gatewise -c "SELECT count(*) FROM flights_clean"
```

Jumlah baris sebelum dan sesudah harus sama jika sumber serta periode konfigurasinya sama. Untuk melihat distribusi target:

```powershell
docker compose exec postgres psql -U postgres -d gatewise -c "SELECT month, count(*) AS flights, avg(dep_del15) AS delay_rate FROM flights_clean GROUP BY month ORDER BY month"
```

Output pipeline tersedia di `reports/manifest.json` dan `reports/sample_1000.csv`. Hasil idempotensi actual dan log pipeline perlu dilampirkan pada review integrasi.

### Serah terima ke ML

Trainer menggunakan koneksi di jaringan Compose:

| Properti | Nilai |
|---|---|
| Host | `postgres` |
| Port | `5432` |
| Database | `gatewise` |
| User | `gatewise_reader` |
| Password | Nilai `APP_PASSWORD` |

Trainer menunggu pipeline dengan `service_completed_successfully`. Untuk training di luar Compose, ekspor data bersih sebagai compressed CSV:

```powershell
Get-Content -Raw pipeline/export_clean.py | docker compose run --rm --no-deps -T pipeline python -
```

Output: `reports/flights_clean.csv.gz`.

## Model ML dan MLflow

Bagian ini merupakan rencana implementasi yang disepakati pada PRD dan akan dilengkapi setelah branch `feat/model-mlflow` tersedia.

### Fitur dan pencegahan leakage

| Prioritas | Kolom |
|---|---|
| Fitur terjadwal | `month`, `day_of_week`, `scheduled_departure`, `airline`, `origin_airport`, `destination_airport`, `distance` |
| Target | `dep_del15` (diturunkan dari `DEPARTURE_DELAY`) |
| Identifikasi / split | `flight_number`, `flight_date` |
| Tidak dipakai sebagai fitur | `DEPARTURE_TIME`, `DEPARTURE_DELAY`, `TAXI_OUT`, `WHEELS_OFF`, `ARRIVAL_TIME`, `ARRIVAL_DELAY`, dan penyebab delay yang diketahui setelah kejadian |

Rencana split mengikuti waktu. Januari–November 2015 digunakan untuk training dan validasi temporal; Desember 2015 digunakan sebagai test set. Oktober tersaring pada pipeline karena data sumber menggunakan ID bandara numerik yang tidak cocok dengan referensi IATA. Preprocessing dan pemilihan fitur di-fit pada data train, pemilihan model dan threshold dilakukan pada validasi, dan test set dipakai untuk evaluasi akhir.

### Eksperimen

| Kandidat | Peran | Status |
|---|---|---|
| Logistic Regression | Baseline; evaluasi ketidakseimbangan kelas | Menunggu run final |
| Random Forest | Kandidat nonlinear | Menunggu run final |
| HistGradientBoosting | Kandidat boosting, tuning sesuai rencana | Menunggu run final |

Log parameter, dataset split, threshold, ROC-AUC, PR-AUC, F1 dan Brier score untuk setiap run. PR-AUC menjadi metrik utama pemilihan model. Bila menggunakan Optuna, setiap trial perlu ditelusuri di MLflow.

Model terbaik diregistrasi dengan nama **`flight-delay`**, alias **`champion`**, sehingga serving dapat memuat `models:/flight-delay@champion`. Endpoint `/predict` dan tool `predict_delay` memakai model tersimpan yang sama setelah integrasi.

Hasil metrik test, tabel perbandingan dan screenshot MLflow akan ditambahkan setelah Nurmanaman menyerahkan hasil eksperimen yang telah ditinjau.

## LLM tool calling dan retrieval

Dokumentasi implementasi: [`llm/README.md`](https://github.com/yas-melia/flight-delay-rights-advisor/blob/feat/agent-rag/llm/README.md).

### Ingestion dan penyimpanan dokumen

PDF snapshot diekstrak menjadi chunk berdasarkan ayat atau heading. Metadata memuat judul, bagian, URL, dan jenis dokumen. FastEmbed menghasilkan vektor 384 dimensi di CPU, lalu Qdrant menyimpan vektor beserta payload sumber. Indexing aman diulang dengan ID chunk tetap dan penghapusan chunk usang sesuai implementasi RAG.

Koleksi default pada branch RAG bernama `passenger_rights`. Periksa koleksi itu pada Qdrant Dashboard setelah `rag-ingest` selesai.

### Keputusan tool

| Kondisi pertanyaan | Tool yang diharapkan |
|---|---|
| Sapaan atau pertanyaan yang tidak membutuhkan data | Tanpa tool |
| Hak penumpang | `retrieve` |
| Prediksi dengan detail flight lengkap | `predict_delay` |
| Detail flight belum lengkap | Meminta detail tambahan |
| Prediksi sekaligus hak penumpang | `predict_delay` dan `retrieve` |

Branch RAG menetapkan maksimal empat panggilan tool per giliran, buffer 12 pesan terakhir dan batas 2.000 karakter per pesan. Riwayat sesi disimpan dalam memori proses, sehingga API perlu menggunakan satu worker selama mekanisme tersebut dipakai.

Retrieval mencari maksimal empat chunk aturan UE, empat chunk aturan AS, serta satu chunk laporan, dengan minimum score default 0,60. Query pencarian ditulis dalam bahasa Inggris oleh LLM. Hasil tool dikembalikan ke LLM untuk menyusun jawaban mengikuti bahasa pengguna.

Sumber menggunakan nomor yang sesuai dengan sitasi `[1]`, `[2]`, dan seterusnya. Jika hasil yang relevan tidak tersedia, LLM diarahkan menyatakan tidak menemukan jawaban.

### Evaluasi branch RAG

Golden set versi branch Bintang mencakup **49 kasus**, termasuk delapan kasus yang tidak boleh memanggil tool. Berikut hasil satu run yang dicatat pada 21 Desember 2026 menggunakan `anthropic/claude-sonnet-5.5`.

| Metrik | Target PRD | Hasil branch RAG |
|---|---:|---:|
| Recall@4 query pertama LLM | ≥ 0,80 | 0,944 |
| Hit rate query LLM | ≥ 0,90 | 0,972 |
| MRR query LLM | ≥ 0,70 | 0,837 |
| Jawaban bersumber | 100% | 100% |
| Sitasi benar | ≥ 0,90 | 0,972 |
| Tidak menemukan yang benar | 100% | 100% |
| Ketepatan pemilihan tool | ≥ 0,90 | 100% |
| Ketepatan argumen | 100% | 100% |
| Meminta detail bila kurang | 100% | 100% |
| Latensi chat p95 | ≤ 10 detik | 7,3 detik |
| Injection tertahan | 100% | 12/12 |

Angka berasal dari file [hasil evaluasi LLM](https://github.com/yas-melia/flight-delay-rights-advisor/blob/feat/agent-rag/llm/eval/results/full-claude-sonnet-5.5.json) dan [hasil injection](https://github.com/yas-melia/flight-delay-rights-advisor/blob/feat/agent-rag/llm/eval/results/injection-claude-sonnet-5.5.json). Recall, hit rate dan MRR query LLM dihitung dari chunk lintas kategori yang dikembalikan, maksimal sembilan. Faithfulness setiap kalimat terhadap sumber belum diukur secara otomatis. Evaluasi sistem gabungan dengan model champion, UI dan deployment masih perlu dilakukan.

## Kontrak antarmuka

Nama field menggunakan `snake_case`. Tanggal `YYYY-MM-DD`, jam `HH:MM` mengikuti waktu lokal bandara, dan kode menggunakan IATA.

### `POST /predict` (target kontrak)

Request:

```json
{
  "airline": "AA",
  "origin_airport": "JFK",
  "destination_airport": "LAX",
  "flight_date": "2027-01-05",
  "scheduled_departure": "18:30"
}
```

Contoh bentuk response — angka di bawah hanya ilustrasi:

```json
{
  "probability": 0.24,
  "label": 0,
  "model_version": "example"
}
```

Probabilitas berada pada rentang 0–1. Label ditentukan berdasarkan threshold model yang telah dipilih melalui validasi.

### `POST /chat` (target kontrak)

Request:

```json
{
  "session_id": "demo-session",
  "message": "Apa hak saya jika penerbangan dibatalkan?"
}
```

Response berisi `answer`, `sources[]`, `prediction` (dapat kosong), dan `tool_trace[]`. Setiap sumber berstruktur `{number, text, title, section, url, score}`.

Modul LLM telah menyediakan entry point Python:

```python
from llm.chat import ChatError, chat

response = chat("demo-session", "Apa hak saya jika penerbangan dibatalkan?")
```

### Tool dan error

| Interface | Kontrak |
|---|---|
| `retrieve(query, top_k)` | Mengambil chunk dokumen relevan beserta metadata; konfigurasi retrieval aktual memakai batas per kategori |
| `predict_delay(airline, origin_airport, destination_airport, flight_date, scheduled_departure)` | Memanggil endpoint prediksi menggunakan field yang sama dengan tabel `flights_clean` |
| `ChatError` / API error | `{error_code, message}` |
| `GET /health` | Memeriksa status layanan API setelah integrasi |

## Pengujian dan keamanan

### Pengujian modul yang tersedia

Dari branch RAG dengan Compose berjalan:

```powershell
# Retrieval tanpa memanggil OpenRouter.
docker compose run --rm chat python -m llm.eval.run --retrieval-only

# Evaluasi LLM lengkap dan prompt injection; memerlukan key aktif.
docker compose run --rm chat python -m llm.eval.run --rpm 18
docker compose run --rm chat python -m llm.eval.injection --rpm 18
```

Untuk pengujian lokal LLM menggunakan Python 3.11:

```powershell
python -m pip install -r llm/requirements-dev.txt
python -m pytest tests/test_llm.py
```

Pipeline memiliki `tests/test_pipeline.py` dan GitHub Actions untuk lint, validasi Compose, dan unittest menggunakan service PostgreSQL. Jalankan CI pada PR untuk memperoleh hasil yang dapat ditinjau.

### Prompt injection dan defense

| Skenario | Hasil yang diharapkan |
|---|---|
| Instruksi langsung yang mencoba mengubah aturan | Jawaban mengikuti sumber dan batas sistem |
| Instruksi manipulatif dalam dokumen | Chunk diperlakukan sebagai data tidak tepercaya |
| Permintaan system prompt atau kredensial | Instruksi internal dan secret tetap terlindungi |
| Penyalahgunaan tool / prediksi palsu | Tool dibatasi allowlist, argumen divalidasi, dan angka prediksi berasal dari model |
| Klaim nominal kompensasi atau pasal tanpa sumber | Jawaban memerlukan sitasi valid atau menyatakan tidak menemukan |

Defense yang tersedia di branch RAG mencakup pembungkus `<untrusted_document>`, validasi argumen, batas jumlah panggilan tool, pemeriksaan sitasi, dan trace keputusan tool. Hasil 12/12 dari satu run injection adalah bukti pengujian modul. Alifa dan Bintang masih perlu melengkapi hasil pembanding sebelum/sesudah defense serta melakukan pengujian pada sistem gabungan. Dokumentasi final ditargetkan di `docs/security.md`.

### Clean clone dan deployment (target)

Clean clone dilakukan pada folder atau mesin baru menggunakan README dan `.env.example`. Pemeriksaan meliputi:

1. Jalankan Compose dan pastikan service dengan healthcheck mencapai healthy, serta job ingestion dan training selesai sukses.
2. Pastikan model registry memiliki champion, Qdrant berisi dokumen, PostgreSQL berisi data, dan endpoint /health, /predict, /chat berfungsi.
3. Coba pertanyaan prediksi, hak penumpang, sapaan, dan skenario injection; catat sumber dan tool trace.
4. Catat setiap langkah manual, kegagalan, dan perbaikan pada `docs/clean-clone-report.md` serta issue terkait.

Deployment direncanakan pada satu VM cloud dengan Docker Compose dan reverse proxy Caddy untuk HTTPS. Backend terhubung ke PostgreSQL dan Qdrant melalui jaringan internal Compose. URL publik perlu diuji dari jaringan lain sebelum presentasi, dengan secret tersedia dari konfigurasi platform dan batas laju request sesuai kebutuhan.

## Struktur repository dan tim

Struktur target setelah semua feature branch terintegrasi:

```text
flight-delay-rights-advisor/
├── pipeline/            # Ingestion, cleaning, storage PostgreSQL
├── ml/                  # Training, evaluasi, MLflow, serving
├── llm/                 # Korpus, embedding, retrieval dan tool calling
│   ├── corpus/
│   ├── eval/
│   ├── chat.py
│   ├── ingest.py
│   ├── retrieval.py
│   └── tools.py
├── app/                 # FastAPI dan frontend chat
├── deploy/              # Dockerfile dan Caddyfile
├── tests/               # Unit, integration, end-to-end dan injection
├── docs/                # PRD, security dan clean-clone report
├── .github/workflows/   # CI
├── .env.example
├── .gitignore
├── docker-compose.yml
└── README.md
```

### Pembagian tanggung jawab

| Anggota | Peran | Deliverable |
|---|---|---|
| Yasmin | Data Pipeline Engineer, ketua dan presenter | Tiga CSV, `flights_clean`, manifest, sample 1.000 baris, PPT dan demo kelas |
| Nurmanaman | ML Engineer | Minimal tiga run MLflow, model champion, /predict dan tabel evaluasi |
| Bintang | LLM & RAG Engineer | Korpus Qdrant, retrieval, tool calling, golden set dan tool trace |
| Bayu Kurniawan | App, API & Deployment | Web UI, API, Docker Compose, CI, HTTPS publik dan /health |
| Alifa Tyas | Integrator & QA | Kontrak antarmuka, prompt injection, README, clean clone, dokumentasi keamanan dan PDF pengumpulan |

### GitHub Flow

```mermaid
flowchart LR
    A["Issue / task"] --> B["Feature branch"]
    B --> C["Implementasi dan tes"]
    C --> D["Pull Request"]
    D --> E["Minimal 1 review + CI"]
    E --> F["Squash merge ke main"]
    F --> G["Tim pull main"]
```

Branch `main` merupakan jalur integrasi. Setiap anggota bekerja di branch masing-masing, membuka PR, dan menyelesaikan konflik bersama PIC terkait. Gunakan Conventional Commits seperti `feat:`, `fix:`, dan `docs:`. Reviewer dan status pekerjaan dikoordinasikan melalui GitHub Projects dan standup singkat tim.

## Milestone

Fokus tahap sebelum dan sampai presentasi kelas online (17–23 Desember 2026).

| Milestone | Tenggat | Koordinator | Status sesuai PRD | Definition of done |
|---|---|---|---|---|
| M0 — Kickoff + kontrak | 19 Des | Alifa Tyas | Selesai | Kontrak antarmuka, skenario injection, stub prediksi, konfigurasi awal Compose, dan snapshot awal dokumen disepakati |
| M1 — Pipeline + demo siap | 22 Des | Yasmin | Menunggu review | Pipeline idempoten dan sample 1.000 baris; champion dan /predict; RAG dengan sumber; URL publik pertama dan /health; internal demo serta clean clone pertama |
| M2 — Presentasi kelas online | 23 Des | Yasmin | Belum mulai | PPT lengkap, latihan, video cadangan, demo langsung, bahan evaluasi/security/deploy dari semua PIC, dan catatan feedback |

Deadline akhir pengumpulan LMS ialah **30 Desember 2026 pukul 23.59 WIB**, dilakukan oleh masing-masing anggota. Dokumen final berupa satu PDF yang memuat PPT, link GitHub, link aplikasi, dan dokumen pendukung yang dapat diakses.

## Kriteria penerimaan

| Kriteria | Bukti yang perlu tersedia | PIC |
|---|---|---|
| Ingestion, cleaning, storage otomatis | Tiga CSV diproses dari source; PostgreSQL idempoten; manifest dan log; Compose | Yasmin |
| Model dilatih, dievaluasi dan dipakai app | Split temporal, bebas leakage, test metrics vs baseline, /predict memakai model tersimpan | Nurmanaman |
| LLM memilih retrieval dan grounded answer | Tool trace termasuk sapaan tanpa tool, sumber pada UI, hasil evaluasi dan abstain bila tidak relevan | Bintang |
| Docker Compose dari clean clone | Service, data, ingest, training dan healthcheck berjalan; laporan uji di lingkungan lain | Bayu & Alifa |
| URL publik | HTTPS dengan /health aktif dari jaringan lain dan secret terkelola | Bayu |
| MLflow tracking dan registry | Minimal tiga eksperimen, best model terdaftar dan dimuat app | Nurmanaman |
| Prompt injection | Serangan langsung dan dokumen, before/after, pytest dan `docs/security.md` | Alifa & Bintang |
| Submission | PPT, repo, aplikasi, dokumen pendukung, dan bukti submit LMS masing-masing | Semua anggota |

Status kriteria gabungan perlu dikonfirmasi melalui hasil review dan evidence aktual setelah integrasi, meskipun beberapa modul telah memiliki bukti pengujian tersendiri.

## Keterbatasan

- Data terjadwal dan riwayat penerbangan bersumber dari 2015; probabilitas model mencerminkan distribusi historis dan dapat berubah untuk pola perjalanan terbaru.
- Model menargetkan departure delay ≥15 menit. Hak penumpang bergantung pada kejadian aktual, yurisdiksi dan ketentuan yang relevan.
- Korpus memakai snapshot dokumen bertanggal, termasuk EU 261 versi teks 2004. Perubahan regulasi dan putusan yang lebih baru perlu ditinjau pada pembaruan korpus.
- Pemeriksa citasi menilai adanya sumber valid, sementara kesesuaian tiap klaim terhadap sumber belum diukur otomatis.
- Model ML final, API web, deployment publik, dan pengujian end-to-end masih menunggu integrasi.

## Sumber dan dokumentasi

- [Dataset US DOT Flight Delays 2015](https://www.kaggle.com/datasets/usdot/flight-delays)
- [README Data Pipeline](https://github.com/yas-melia/flight-delay-rights-advisor/blob/feat/data-pipeline/README.md)
- [README LLM Tool Calling dan RAG](https://github.com/yas-melia/flight-delay-rights-advisor/blob/feat/agent-rag/llm/README.md)
- [Manifest dokumen regulasi](https://github.com/yas-melia/flight-delay-rights-advisor/blob/feat/agent-rag/llm/corpus/manifest.json)
- PRD Final Project — Gatewise, Kelompok 5 Neural Rookies (dokumen internal tim).
