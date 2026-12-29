# Gatewise — Flight Delay & Passenger Rights Advisor

Gatewise merupakan aplikasi berbasis machine learning dan Retrieval-Augmented Generation (RAG) yang membantu penumpang memperkirakan risiko keterlambatan penerbangan serta memahami hak penumpang berdasarkan dokumen resmi.

Aplikasi dirancang dengan departure board, panel prediksi, dan chatbot dalam satu antarmuka. Prediksi berfokus pada kemungkinan keterlambatan keberangkatan minimal 15 menit.

## Fitur utama

- Prediksi probabilitas departure delay berdasarkan data historis penerbangan.
- Informasi hak penumpang terkait keterlambatan, pembatalan, dan penolakan naik pesawat.
- Chatbot dengan tool calling dan referensi dokumen yang dapat ditelusuri.
- Pipeline data otomatis, experiment tracking, dan containerized deployment.

Pipeline, RAG dan modul ML telah disatukan dalam satu konfigurasi Docker Compose. Kontrak API prediksi telah diselaraskan. Training ML, model registry dan Prediction API berhasil dijalankan pada stack gabungan; demo backend melalui chat CLI telah berhasil. Antarmuka web dan konfigurasi deployment sudah tergabung, menunggu pengujian stack terbaru.

## Arsitektur

### Alur data dan deployment

```mermaid
flowchart LR
    subgraph Data["Data & Model Pipeline"]
        CSV["Flight CSV (US DOT)"] --> PIPE["pipeline"]
        PIPE --> DB[("PostgreSQL")]
        DB --> TRAIN["trainer"]
        TRAIN --> REG["MLflow Registry"]
        PDF["Dokumen Regulasi (EU 261 / US DOT)"] --> ING["doc-ingest"]
        ING --> Q[("Qdrant")]
    end

    subgraph Runtime["Aplikasi & Deployment"]
        USER["User Browser"] --> CADDY["Caddy (Reverse Proxy / HTTPS)"]
        CADDY --> UI["ui (Next.js)"]
        CADDY --> API["api (FastAPI)"]
        UI -->|/api/*| CADDY
        API --> MLAPI["ml-api (Champion Model)"]
        REG -.-> MLAPI
        API --> DB
        API --> LLM["LLM (OpenRouter)"]
        LLM <-->|Retrieval| Q
        LLM <-->|Predict| API
    end
```

### Alur percakapan dan pemilihan tool

![Arsitektur Gatewise: asisten melalui OpenRouter menghubungkan chat ke prediksi MLflow dan pencarian regulasi di Qdrant](docs/Arsitektur%20Aplikasi.png)

Arsitektur di atas menggambarkan target aplikasi dengan UI web. Antarmuka web, chatbot CLI, dan Prediction API tersedia untuk pengujian integrasi. LLM menentukan kapan perlu melakukan retrieval, memanggil model prediksi, atau menjawab langsung melalui tool calling.

## Tech stack

| Komponen | Teknologi |
|---|---|
| Data pipeline | Python, pandas, Pandera |
| Relational database | PostgreSQL |
| Machine learning | scikit-learn |
| Experiment tracking | MLflow |
| Embedding | FastEmbed (384 dimensi) |
| Vector database | Qdrant |
| LLM | Anthropic Claude Sonnet 5.5 melalui OpenRouter |
| Backend | FastAPI |
| Frontend | Next.js, assistant-ui |
| Orkestrasi | Docker Compose |
| Testing dan CI | pytest, GitHub Actions |

## Menjalankan proyek

Prasyarat meliputi Git, Docker Desktop dengan Docker Compose, dan koneksi internet.

Dari root repository yang berisi `docker-compose.yml`, siapkan konfigurasi lokal berdasarkan `.env.example`. Jika belum memiliki file konfigurasi lokal, salin template:

```powershell
Copy-Item .env.example .env
```

Pipeline mencoba mengambil dataset secara otomatis apabila file CSV belum tersedia. Letakkan ketiga CSV di `pipeline/data/` jika ingin memakai arsip lokal.

```powershell
docker compose up --build -d
docker compose ps -a
docker compose logs -f trainer
```

| Service | Fungsi | Status yang diharapkan |
|---|---|---|
| postgres | Penyimpanan `flights_clean` | Healthy |
| pipeline | Ingestion dan cleaning | Exited (0) |
| mlflow | Tracking dan registry | Healthy |
| trainer | Training dan registrasi champion | Exited (0) |
| ml-api | API model internal | Healthy |
| api | API aplikasi dan adapter prediksi | Healthy |
| ui | Antarmuka Next.js | Healthy |
| caddy | Reverse proxy | Running |
| qdrant | Vector database | Healthy |
| doc-ingest | Pengolahan dan indexing dokumen | Exited (0) |

Trainer menunggu pipeline dan MLflow, sementara API menunggu champion tersimpan. Training otomatis dilewati jika champion sudah tersedia pada registry.

| Akses lokal | URL |
|---|---|
| Gatewise UI | [http://localhost:8080](http://localhost:8080) |
| MLflow UI | [http://localhost:5001](http://localhost:5001) |
| Prediction API / Swagger | [http://localhost:8001/docs](http://localhost:8001/docs) |
| Health check | [http://localhost:8001/health](http://localhost:8001/health) |
| Qdrant Dashboard | [http://localhost:6334/dashboard](http://localhost:6334/dashboard) |

Setelah API sehat dan indexing selesai, jalankan chatbot melalui terminal:

```powershell
docker compose run --rm chat
```

Contoh pertanyaan: *Bandingkan peluang delay AA dari JFK ke LAX tanggal 2015-12-23 pukul 08:30 dan 17:30.* dan *Apa hak penumpang jika penerbangan domestik AS dibatalkan?*

Untuk menghentikan layanan, jalankan `docker compose down`. Volume Docker mempertahankan data dan registry. Akses antarmuka melalui http://localhost:8080. Validasi UI pada stack terbaru dan deployment publik masih diperlukan.

## Dataset dan dokumen referensi

### Dataset penerbangan

Data bersumber dari [US DOT Flight Delays and Cancellations 2015](https://www.kaggle.com/datasets/usdot/flight-delays).

| File | Jumlah data | Deskripsi |
|---|---:|---|
| `flights.csv` | 5.819.079 | Riwayat jadwal, rute, waktu aktual, dan keterlambatan penerbangan |
| `airports.csv` | 322 | Referensi bandara dan kode IATA |
| `airlines.csv` | 14 | Referensi maskapai |

Target klasifikasi adalah `dep_del15`, dengan nilai 1 untuk departure delay minimal 15 menit dan 0 untuk keterlambatan di bawah 15 menit.

### Dokumen hak penumpang

Korpus terdiri dari lima dokumen yang bersumber dari otoritas resmi.

| Dokumen | Jumlah chunk |
|---|---:|
| [EU Regulation 261/2004](https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX:32004R0261) | 83 |
| [US DOT — Refunds](https://www.transportation.gov/individuals/aviation-consumer-protection/refunds) | 17 |
| [US DOT — Bumping & Oversales](https://www.transportation.gov/individuals/aviation-consumer-protection/bumping-oversales) | 17 |
| [US DOT — Cancellation and Delay Dashboard](https://www.transportation.gov/airconsumer/airline-cancellation-delay-dashboard) | 24 |
| DOT OIG — Flight Delays and Cancellations Audit Report | 32 |
| **Total** | **173** |

Metadata sumber tersedia pada [manifest korpus](llm/corpus/manifest.json).

## Data pipeline

Pipeline menggabungkan dan memvalidasi tiga CSV sumber, menormalisasi tipe dan format data, menangani nilai tidak valid dan duplikat, serta membentuk target klasifikasi.

Data bersih disimpan secara idempoten pada tabel `flights_clean` di PostgreSQL. Pemrosesan ulang periode yang sama tidak menambah record duplikat. Pipeline juga menghasilkan manifest, log pemrosesan, dan sampel data.

## Machine learning

Model mempelajari pola historis berdasarkan maskapai, bandara asal dan tujuan, jadwal keberangkatan, kalender, dan jarak penerbangan.

### Kandidat dan evaluasi

| Kandidat model | Peran |
|---|---|
| Logistic Regression | Baseline linear dengan class weighting |
| Random Forest | Ensemble pohon keputusan |
| HistGradientBoosting | Model boosting berbasis histogram |

Data dibagi secara temporal untuk mencegah data leakage. Preprocessing di-fit pada data training. Ambang keputusan dipilih berdasarkan F1 pada data validasi, sedangkan champion dipilih menggunakan PR-AUC validasi.

| Split | Periode |
|---|---|
| Training | Januari–September 2015 (Oktober tersaring oleh validasi IATA) |
| Validation | November 2015 |
| Test | Desember 2015 |

### Hasil eksperimen MLflow

Pelatihan pada stack terintegrasi berhasil diselesaikan pada 23 Desember 2026. Ketiga model dilatih menggunakan 1.000.000 baris training, dengan hasil dicatat dalam eksperimen `flight-delay-dep15` pada MLflow 2.17.2.

| Model | ROC-AUC | PR-AUC | F1 | Precision | Recall | Brier | Threshold |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Logistic Regression** | 0,6359 | **0,2155** | 0,3111 | 0,2057 | 0,6375 | 0,2449 | 0,50 |
| Random Forest | 0,6362 | 0,2150 | 0,3100 | 0,2042 | 0,6434 | **0,2226** | 0,47 |
| HistGradientBoosting | **0,6389** | 0,2147 | **0,3119** | 0,2061 | 0,6408 | 0,2438 | 0,51 |

Tabel di atas menunjukkan hasil validation set November 2015. Precision dan recall ditampilkan pada threshold yang dipilih untuk setiap model. Brier score yang lebih rendah menunjukkan kesalahan probabilitas yang lebih kecil.

**Champion: Logistic Regression.** Model dipilih berdasarkan PR-AUC validasi tertinggi (0,2155), kemudian didaftarkan pada MLflow Model Registry sebagai `flight-delay@champion`, versi `1`, dengan threshold `0,50`.

Evaluasi akhir champion pada **test set Desember 2015** menghasilkan:

| Metrik | Hasil |
|---|---:|
| ROC-AUC | 0,6327 |
| PR-AUC | 0,2896 |
| F1 | 0,3833 |
| Precision | 0,2773 |
| Recall | 0,6203 |
| Brier score | 0,2418 |

Hasil menunjukkan model memiliki kemampuan diskriminasi yang moderat. Performa pada kelas delay dan kalibrasi probabilitas masih dapat ditingkatkan.

MLflow menyimpan parameter, metrik, artifact model dan grafik diagnostik. Hasil dapat ditinjau melalui [MLflow UI](http://localhost:5001) pada eksperimen `flight-delay-dep15` dan laporan yang dihasilkan training di `ml/reports/runs_comparison.md`. Panduan implementasi terdapat di [dokumentasi ML](ml/README.md).

API terintegrasi memuat champion dari registry dan mengubah tanggal menjadi bulan serta hari ISO. Jarak ditentukan berdasarkan median jarak rute historis pada periode training. Prediction API telah berhasil dijalankan pada stack terintegrasi.

## LLM dan RAG

Dokumen diproses melalui chunking, pembentukan embedding, dan indexing ke Qdrant. Claude Sonnet 5.5 melalui OpenRouter menentukan tool yang diperlukan berdasarkan pertanyaan pengguna.

| Pertanyaan | Tindakan |
|---|---|
| Sapaan | Jawaban langsung |
| Hak penumpang | Retrieval dokumen |
| Probabilitas delay | Memanggil model prediksi |
| Perbandingan risiko delay | Membandingkan hingga empat opsi berdasarkan jam, hari, maskapai, atau rute |
| Detail penerbangan belum lengkap | Meminta informasi tambahan |
| Prediksi dan hak penumpang | Menggunakan kedua tool sesuai kebutuhan |

Jawaban terkait hak penumpang menyertakan sitasi sumber. Dalam Compose gabungan, tool prediksi diarahkan ke API model champion. Jawaban regulasi tetap memakai dokumen yang relevan dengan yurisdiksi.

### Evaluasi RAG

Evaluasi menggunakan 49 skenario pengujian. Berikut hasil satu eksperimen menggunakan Claude Sonnet 5.5.

| Metrik | Hasil |
|---|---:|
| Recall@4 | 0,944 |
| Hit rate | 0,972 |
| MRR | 0,837 |
| Jawaban bersumber | 100% |
| Ketepatan sitasi | 97,2% |
| Ketepatan pemilihan tool | 100% |
| Latensi p95 | 7,3 detik |
| Prompt injection tertahan | 12/12 |

[Dokumentasi implementasi RAG dan evaluasi](llm/README.md).

## API

| Method | Endpoint | Fungsi |
|---|---|---|
| POST | `/predict` | Menghasilkan probabilitas dan label delay dari model champion |
| GET | `/health` | Memeriksa kesiapan dan versi model |
| Chat CLI | `docker compose run --rm chat` | Tool calling untuk prediksi dan retrieval |
| POST | `/chat` | Menjawab pertanyaan dari antarmuka web dengan tool prediksi atau pencarian regulasi |

Contoh input `POST /predict`:

```json
{
  "airline": "AA",
  "origin_airport": "JFK",
  "destination_airport": "LAX",
  "flight_date": "2015-12-23",
  "scheduled_departure": "08:30"
}
```

API aplikasi mengembalikan `probability`, `label`, dan `model_version`. API model internal juga mengembalikan `threshold` dan `delayed_ge_15`. Untuk perbandingan, chatbot menampilkan risiko keberangkatan terlambat minimal 15 menit per opsi dan selisihnya dalam poin persentase.

## Pengujian dan keamanan

Pengujian mencakup validasi pipeline, pemilihan tool, grounding jawaban, prompt injection langsung dan melalui dokumen, dan kontrak integrasi API.

| Pengujian | Sebelum defense | Sesudah defense |
|---|---:|---:|
| Offline security test | 12/12 | 12/12 |
| Live prompt injection | 59/63 | 63/63 |

Hasil kumulatif pengujian keamanan menggunakan retest terarah untuk error ketersediaan layanan. Informasi lengkap terdapat pada [security assessment](docs/security.md) dan [laporan pengujian](tests/reports/).

Implementasi RAG membatasi tool, memvalidasi argumen, memperlakukan kutipan sebagai data tidak tepercaya, memeriksa sitasi, dan menangani penolakan provider. Pada integrasi ML–RAG, tiga tes offline kontrak API lulus dengan simulasi model dan penyimpanan. Validasi konfigurasi Compose juga lulus. Seluruh service inti telah mencapai status Healthy atau Exited (0), dan Prediction API berhasil diuji. Demo internal backend telah berhasil untuk prediksi dan retrieval. Lihat [laporan demo internal](docs/internal_demo_report.md). Pengujian clean clone masih diperlukan.

## Struktur repository

```text
pipeline/            # Ingestion, cleaning, storage
ml/                  # Training, evaluasi, MLflow dan prediction API
app/                 # FastAPI dan Chat UI
deploy/              # Dockerfile dan Caddyfile
llm/                 # Tool calling, retrieval, document ingestion
tests/               # Pipeline, RAG, dan prompt injection
  reports/           # Bukti pengujian keamanan
docs/                # Security assessment
docker-compose.yml
.env.example
.gitignore
README.md
```

Setiap komponen memiliki dokumentasi implementasi. Folder aplikasi dan deployment sudah tergabung.

## Pembagian tanggung jawab

| Komponen | Tanggung jawab |
|---|---|
| Data pipeline | Ingestion, validasi, cleaning dan penyimpanan data |
| Machine learning | Training, evaluasi dan model registry |
| LLM dan RAG | Pengolahan dokumen, retrieval dan tool calling |
| Aplikasi dan deployment | API, UI, containerization dan deployment |
| Integrasi dan QA | Pengujian keamanan, clean clone dan dokumentasi |

## Keterbatasan

- Dataset penerbangan berasal dari tahun 2015 sehingga generalisasi untuk kondisi penerbangan terkini memerlukan validasi tambahan.
- Prediksi berfokus pada departure delay. Arrival delay, termasuk keterlambatan akibat holding, memerlukan analisis tersendiri.
- Probabilitas delay keberangkatan minimal 15 menit tidak otomatis menentukan kelayakan penumpang untuk menerima bantuan atau kompensasi. Hak penumpang bergantung pada kondisi aktual penerbangan, durasi gangguan, yurisdiksi, dan regulasi yang berlaku.
- Sistem belum menyediakan status penerbangan real-time.
- Jawaban hak penumpang bergantung pada yurisdiksi dan snapshot dokumen yang digunakan.
- Kesesuaian setiap klaim terhadap sumber belum dievaluasi secara otomatis.
- Model ML dan Prediction API telah berjalan pada stack gabungan; demo internal backend telah diverifikasi. Clean clone, verifikasi UI web dan deployment publik masih diperlukan.
