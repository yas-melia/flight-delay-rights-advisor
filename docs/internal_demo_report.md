# Gatewise — Internal Integration Demo Report

**Tanggal pengujian:** 23 Desember 2026  
**Lingkup:** Integrasi backend (data pipeline, PostgreSQL, MLflow, Prediction API, Qdrant, dan chatbot RAG melalui CLI)  
**Status:** Berhasil untuk skenario yang dijalankan.

## Ringkasan hasil

| Pemeriksaan | Bukti | Hasil |
|---|---|---|
| Data pipeline | Manifest dan status container | 5.231.130 baris berhasil masuk PostgreSQL |
| Training dan registry | Log MLflow | 3 model selesai dilatih; champion versi 1 |
| Prediction API | Swagger HTTP 200 | Probabilitas 37,3%, label 0 |
| Integrasi ML–RAG | Tool trace chatbot | `predict_delay` berhasil, nilai sama dengan API |
| Retrieval regulasi | Tool trace dan sitasi | `retrieve` berhasil, sumber US DOT ditampilkan |
| Layanan Docker | Docker Compose status | Seluruh service inti Healthy atau Exited (0) |

## 1. Infrastruktur dan data pipeline

Pengujian dilakukan pada proyek Compose `gatewise-integration`. Status layanan memperlihatkan PostgreSQL, MLflow, Qdrant dan API dalam kondisi sehat, sedangkan pipeline, training dan document ingestion selesai dengan exit code 0.

| Service | Status |
|---|---|
| postgres | Healthy |
| pipeline | Exited (0) |
| mlflow | Healthy |
| ml-train | Exited (0) |
| api | Healthy |
| qdrant | Healthy |
| rag-ingest | Exited (0) |

![Status Docker Compose](evidence/internal-demo/02-compose-status.png)

Manifest pipeline mencatat 5.819.079 baris mentah, 5.231.130 baris valid dan tersimpan, serta 0 duplikat pada proses loading. Data diproses untuk periode Januari–Desember 2015.

## 2. Machine learning

Tiga kandidat dilatih dan dicatat dalam eksperimen `flight-delay-dep15` pada MLflow.

| Model | ROC-AUC validasi | PR-AUC validasi | F1 validasi |
|---|---:|---:|---:|
| Logistic Regression | 0,6359 | **0,2155** | 0,3111 |
| Random Forest | 0,6362 | 0,2150 | 0,3100 |
| HistGradientBoosting | 0,6389 | 0,2147 | 0,3119 |

Logistic Regression terpilih berdasarkan PR-AUC validasi tertinggi dan diregistrasi sebagai `flight-delay@champion`, versi 1, threshold 0,50. Pada test set Desember 2015, champion menghasilkan ROC-AUC 0,6327, PR-AUC 0,2896, F1 0,3833 dan Brier score 0,2418.

![Log pelatihan dan registrasi champion](evidence/internal-demo/01-training-registry.png)

## 3. Prediction API

Request dikirim melalui Swagger UI pada `POST /predict` menggunakan lima field yang disepakati.

```json
{
  "airline": "AA",
  "origin_airport": "JFK",
  "destination_airport": "LAX",
  "flight_date": "2015-12-23",
  "scheduled_departure": "08:30"
}
```

![Request Swagger](evidence/internal-demo/05-swagger-request.png)

Response aktual:

```json
{
  "probability": 0.373,
  "threshold": 0.5,
  "model_version": "1",
  "delayed_ge_15": false,
  "label": 0
}
```

![Response Swagger HTTP 200](evidence/internal-demo/06-swagger-response.png)

**Hasil:** HTTP 200. API berhasil menerima kontrak masukan lima field, mengonversi tanggal dan jarak rute menjadi fitur, serta menggunakan model champion yang tersimpan.

## 4. Integrasi chatbot dengan ML

Pertanyaan uji: *Berapa peluang delay penerbangan AA dari JFK ke LAX tanggal 23 Desember 2015 pukul 08:30?*

| Indikator | Hasil aktual |
|---|---|
| Tool | `predict_delay` |
| Status | `ok` |
| Probability | 0,373 (37,3%) |
| Label | 0 |
| Model version | 1 |
| Latensi tool | 219 ms |

Chatbot mengembalikan probabilitas yang sama dengan Swagger, serta menjelaskan bahwa target delay minimal 15 menit berbeda dari kriteria bantuan atau kompensasi penumpang.

![Hasil CLI dan tool trace prediksi](evidence/internal-demo/03-chat-prediction.png)

**Hasil:** Lulus. LLM memanggil API ML aktual dan menerima hasil prediksi dari model versi 1.

## 5. Retrieval regulasi

Pertanyaan lanjutan: *Apa hak penumpang jika penerbangan JFK ke LAX dibatalkan oleh maskapai?*

Chatbot mengidentifikasi rute domestik AS, menggunakan retrieval dokumen US DOT dan menyertakan sitasi `[1]`, `[2]`, `[3]` serta `[10]`. Jawaban membedakan cakupan yurisdiksi, refund, dan komitmen maskapai dalam dokumen referensi.

Tool trace menunjukkan dua panggilan `retrieve` dengan status `ok`, dengan latensi 1.957 ms dan 25 ms.

![Jawaban regulasi dan retrieval trace](evidence/internal-demo/04-chat-passenger-rights.png)

**Hasil:** Lulus untuk pemilihan tool, retrieval dan ketersediaan sumber pada skenario ini.

## 6. Kesimpulan dan tindak lanjut

Demo membuktikan bahwa backend Gatewise telah berjalan bersama dalam satu Docker Compose. Data bersih dapat digunakan untuk training, champion tersimpan dapat melayani prediksi, dan chatbot dapat menggunakan hasil ML serta retrieval dokumen dalam percakapan.

| Tahap lanjutan | Status |
|---|---|
| Integrasi UI web dengan backend | Menunggu |
| Pengujian ulang keamanan pada sistem gabungan | Menunggu |
| Deployment publik | Menunggu |
| Clean clone dari repository gabungan | Menunggu |

Hasil pengujian ini merupakan bukti demo internal backend untuk skenario yang tercatat. Pengujian clean clone dan demo aplikasi melalui UI akan didokumentasikan setelah integrasi final.

Dokumentasi keamanan terpisah tersedia pada [Security Assessment](security.md).
