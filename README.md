# Gatewise — Flight Delay & Passenger Rights Advisor

Gatewise merupakan aplikasi berbasis machine learning dan Retrieval-Augmented Generation (RAG) yang membantu penumpang memperkirakan risiko keterlambatan penerbangan serta memahami hak penumpang berdasarkan dokumen resmi.

Aplikasi dirancang dengan departure board, panel prediksi, dan chatbot dalam satu antarmuka. Prediksi berfokus pada kemungkinan keterlambatan keberangkatan minimal 15 menit.

## Fitur utama

- Prediksi probabilitas departure delay berdasarkan data historis penerbangan.
- Informasi hak penumpang terkait keterlambatan, pembatalan, dan penolakan naik pesawat.
- Chatbot dengan tool calling dan referensi dokumen yang dapat ditelusuri.
- Pipeline data otomatis, experiment tracking, dan containerized deployment.

Pipeline data dan RAG telah tersedia pada feature branch masing-masing. Model ML final, antarmuka web, dan deployment masih dalam proses integrasi.

## Arsitektur

```mermaid
flowchart LR
    CSV["Flight dataset"] --> PIPE["Ingestion & cleaning"]
    PIPE --> DB[("PostgreSQL")]
    DB --> ML["Training & evaluation"]
    ML --> REG["MLflow Model Registry"]
    REG --> PRED["Prediction service"]
    PDF["Passenger rights documents"] --> EMB["Chunking & embedding"]
    EMB --> Q[("Qdrant")]
    UI["Departure board & Chat"] --> API["FastAPI"]
    API --> LLM["Claude Sonnet 5.5"]
    API --> PRED
    LLM -->|Prediction tool| PRED
    LLM -->|Retrieval tool| Q
    PRED --> LLM
    Q --> LLM
    LLM --> API
```

Arsitektur di atas menggambarkan target integrasi aplikasi. LLM menentukan kapan perlu melakukan retrieval, memanggil model prediksi, atau menjawab langsung melalui tool calling.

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
| Deployment | Docker Compose, Caddy |
| Testing dan CI | pytest, GitHub Actions |

## Menjalankan proyek

Pipeline dan RAG dapat ditinjau melalui branch `feat/agent-rag`, yang telah mencakup implementasi pipeline.

Prasyarat meliputi Git, Docker Desktop dengan Docker Compose, dan koneksi internet.

```powershell
git clone --branch feat/agent-rag https://github.com/yas-melia/flight-delay-rights-advisor.git
cd flight-delay-rights-advisor
Copy-Item .env.example .env
```

Sesuaikan konfigurasi lokal berdasarkan template `.env.example` yang tersedia.

Pipeline akan mencoba mengunduh dataset ketika file CSV belum tersedia. Jika diperlukan, letakkan ketiga CSV pada direktori data sesuai konfigurasi.

```powershell
docker compose up --build -d
docker compose logs -f pipeline
docker compose ps -a
```

Pipeline dan indexing dokumen selesai ketika job terkait mencapai status `Exited (0)`.

Untuk mencoba chatbot melalui terminal:

```powershell
docker compose run --rm chat
```

Untuk menghentikan layanan:

```powershell
docker compose down
```

Panduan menjalankan aplikasi web secara lengkap akan diperbarui setelah integrasi ML, API, dan frontend.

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

Metadata sumber tersedia pada [manifest korpus](https://github.com/yas-melia/flight-delay-rights-advisor/blob/feat/agent-rag/llm/corpus/manifest.json).

## Data pipeline

Pipeline menggabungkan dan memvalidasi tiga CSV sumber, menormalisasi tipe dan format data, menangani nilai tidak valid dan duplikat, serta membentuk target klasifikasi.

Data bersih disimpan secara idempoten pada tabel `flights_clean` di PostgreSQL. Pemrosesan ulang periode yang sama tidak menambah record duplikat. Pipeline juga menghasilkan manifest, log pemrosesan, dan sampel data.

## Machine learning

Model mempelajari pola historis berdasarkan maskapai, bandara asal dan tujuan, jadwal keberangkatan, kalender, dan jarak penerbangan.

| Kandidat model | Peran |
|---|---|
| Logistic Regression | Baseline |
| Random Forest | Model ensemble |
| HistGradientBoosting | Model boosting |

Evaluasi dirancang menggunakan temporal split, dengan data Januari–November 2015 untuk training dan validasi serta Desember untuk test. Oktober tersaring karena perbedaan kode bandara pada data sumber.

Fitur yang baru diketahui setelah penerbangan berlangsung dikecualikan untuk mencegah data leakage. Model dibandingkan menggunakan ROC-AUC, PR-AUC, F1, dan Brier score. Eksperimen dicatat melalui MLflow dan model terbaik direncanakan tersedia melalui registry `flight-delay@champion`.

Hasil evaluasi model akan ditambahkan setelah eksperimen final selesai.

## LLM dan RAG

Dokumen diproses melalui chunking, pembentukan embedding, dan indexing ke Qdrant. Claude Sonnet 5.5 melalui OpenRouter menentukan tool yang diperlukan berdasarkan pertanyaan pengguna.

| Pertanyaan | Tindakan |
|---|---|
| Sapaan | Jawaban langsung |
| Hak penumpang | Retrieval dokumen |
| Probabilitas delay | Memanggil model prediksi |
| Detail penerbangan belum lengkap | Meminta informasi tambahan |
| Prediksi dan hak penumpang | Menggunakan kedua tool sesuai kebutuhan |

Jawaban terkait hak penumpang menyertakan sitasi sumber. Selama model final belum terintegrasi, tool prediksi dapat menggunakan stub yang diberi penanda versi.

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

[Dokumentasi implementasi RAG dan evaluasi](https://github.com/yas-melia/flight-delay-rights-advisor/tree/feat/agent-rag/llm).

## API

Endpoint berikut merupakan kontrak antarmuka untuk integrasi aplikasi.

| Method | Endpoint | Fungsi |
|---|---|---|
| POST | `/predict` | Menghasilkan probabilitas dan label delay |
| POST | `/chat` | Menghasilkan jawaban, sumber, prediksi, dan tool trace |
| GET | `/health` | Memeriksa status layanan |

## Pengujian dan keamanan

Pengujian mencakup validasi pipeline, pemilihan tool, grounding jawaban, prompt injection langsung dan melalui dokumen, serta clean clone.

Implementasi RAG membatasi pemanggilan tool, memvalidasi argumen, memperlakukan kutipan dokumen sebagai data tidak tepercaya, dan memeriksa sitasi. Pengujian keamanan dan clean clone pada aplikasi terintegrasi masih dalam pengembangan.

## Struktur repository

```text
pipeline/            # Ingestion, cleaning, storage
ml/                  # Training, evaluasi, MLflow
llm/                 # Tool calling, retrieval, document ingestion
app/                 # FastAPI dan frontend
deploy/              # Docker dan konfigurasi deployment
tests/               # Unit, integration, e2e, security tests
docs/                # Dokumentasi teknis
docker-compose.yml
.env.example
.gitignore
README.md
```

Struktur tersebut menggambarkan susunan proyek setelah integrasi.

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
- Model final, deployment publik, dan pengujian end-to-end masih menunggu integrasi.
