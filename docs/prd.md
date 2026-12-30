# PRD: Gatewise: Flight Delay Passenger Rights Advisor

Tim: Yasmin, Nurmanaman, Bintang, Bayu Kurniawan, Alifa Tyas. Ketua dan presenter: Yasmin. Deadline: 30 Desember 2026 23.59 WIB.

## Visi dan Ruang Lingkup

### Produk

- **Nama produk:** Gatewise: Flight Delay Passenger Rights Advisor
- **Pengguna utama:** Traveler di hari keberangkatan
- **Problem statement:** Traveler tidak tahu seberapa besar peluang penerbangannya terlambat, dan saat delay atau pembatalan terjadi mereka tidak tahu haknya tanpa membaca aturan yang panjang.
- **Visi produk:** Chatbot yang memberi tahu traveler peluang delay keberangkatan 15 menit atau lebih dan menjelaskan hak penumpang dari aturan resmi, lengkap dengan sumber.
- **Antarmuka:** Chat web + panel prediksi
- **Bahasa jawaban:** Mengikuti bahasa pengguna
- **Tujuan:** Memenuhi semua syarat final project, Sistem end-to-end yang bisa dijalankan orang lain, Sistem AI yang tahan prompt injection
- **Ringkasan metrik sukses:** Model mengalahkan baseline di test set per waktu, semua jawaban hak penumpang menampilkan sumber, test injection lulus, clean clone berhasil.

### Dataset Model

- **Dataset:** Kaggle US DOT Flight Delays 2015 (flights, airports, airlines)
- **Link sumber data:** https://www.kaggle.com/datasets/usdot/flight-delays/data?select=flights.csv
- **Format mentah:** Tiga file CSV (dibungkus ZIP + manifest)
- **Rentang data:** Tahun 2015 (5.819.079 baris), periode dipilih lewat konfigurasi
- **Cakupan penerbangan:** 322 bandara dan 14 maskapai di dataset (bisa dibatasi lewat config)
- **Frekuensi pipeline:** Saat startup saja
- **Jenis tugas ML:** Klasifikasi biner dengan probabilitas
- **Target:** DepDel15 (DEPARTURE_DELAY ≥ 15 menit); arrival delay dianalisis terpisah
- **Kolom fitur:** MONTH, DAY_OF_WEEK, SCHEDULED_DEPARTURE, AIRLINE, ORIGIN_AIRPORT, DESTINATION_AIRPORT, DISTANCE
- **Kolom terlarang (leakage):** DEPARTURE_TIME, DEPARTURE_DELAY, TAXI_OUT, WHEELS_OFF, ARRIVAL_TIME, ARRIVAL_DELAY, Kolom penyebab delay

### Dokumen RAG

- **Dokumen hak penumpang:** Regulation (EC) No 261/2004 (EU 261), PDF EUR-Lex
- **Pembaruan dokumen:** Snapshot bertanggal, diambil sekali

### Ruang Lingkup

- **Termasuk (in scope):** Pipeline dataset Kaggle otomatis ke PostgreSQL, Model prediksi delay + eksperimen MLflow, Chat dengan OpenRouter LLM (tool calling: retrieve dan predict_delay), Ingest dokumen hak penumpang, Prototype departure board + chat (Gatewise), docker compose untuk semua service, Deploy ke URL publik, Uji prompt injection + defense, README dan presentasi
- **Tidak termasuk (out of scope):** Status penerbangan real-time, Pemesanan atau pembayaran tiket, Pengajuan klaim otomatis, Akun pengguna, Nasihat hukum yang mengikat

## Arsitektur dan Tech Stack

### Arsitektur Saat Runtime

```mermaid
flowchart LR
  n0["User message"]
  n1["POST /chat"]
  n3["OpenRouter LLM: (tool calling)"]
  n4["tool: retrieve"]
  n5["Vector store"]
  n6["tool: predict_delay"]
  n7["Model @champion (MLflow)"]
  n8["Tanpa tool: sapaan"]
  n0 --> n1
  n4 --> n5
  n6 --> n7
  n1 --> n3
  n3 --> n8
  n3 --> n4
  n3 --> n6
  n4 --> n3
  n6 --> n3
  n6 --> n8
```

### Alur Data dan Training

```mermaid
flowchart LR
  n0["Kaggle flights + airports + airlines (CSV)"]
  n1["Pipeline ingest + cleaning"]
  n2["PostgreSQL flights_clean"]
  n3["Training + evaluasi"]
  n4["MLflow runs + registry"]
  n5["PDF EU 261/2004"]
  n6["Chunk + metadata + FastEmbed"]
  n7["Qdrant (384 dimensi)"]
  n0 --> n1
  n1 --> n2
  n2 --> n3
  n3 --> n4
  n5 --> n6
  n6 --> n7
```

### LLM Tool Calling

- **Cara LLM memutuskan retrieval:** Tool calling langsung ke OpenRouter LLM (retrieve dan predict_delay)
- **Cara memanggil LLM:** OpenRouter API (tool calling, tanpa agent)
- **LLM:** OpenRouter (LLM pilih tool)
- **Memori percakapan:** Buffer N pesan terakhir
- **Cara app memanggil model:** Tool predict_delay + endpoint /predict

### Data Pipeline

- **Orkestrasi:** Job Python di docker compose
- **Storage data bersih:** PostgreSQL
- **Library cleaning:** pandas + Pandera

### RAG

- **Vector store:** Qdrant
- **Embedding:** FastEmbed (lokal, 384 dimensi)
- **Chunking:** Per bagian / heading
- **Top-k:** 4
- **Tampilan sumber:** Chip nomor yang bisa diklik

### Aplikasi

- **Kandidat model:** Logistic Regression (baseline), Random Forest, HistGradientBoosting
- **Backend:** FastAPI
- **Frontend chat:** Next.js + assistant-ui (departure board + chat)
- **Manajer dependensi:** uv

### Container dan Deployment

- **Service di docker compose:** postgres, qdrant, pipeline, doc-ingest, mlflow, trainer, api, ui
- **Platform deploy:** VM cloud + docker compose
- **Akses publik:** Caddy (HTTPS otomatis)
- **CI:** GitHub Actions: lint + test
- **Penanganan secret:** .env dari .env.example + secret di platform
- **URL publik aplikasi:** -

## Kontrak Antarmuka

### Format Data

- **Nama tabel data bersih:** flights_clean
- **Gaya nama kolom:** snake_case
- **Format tanggal dan jam:** YYYY-MM-DD dan HH:MM lokal bandara
- **Kode bandara dan maskapai:** IATA (JFK, AA)

### Endpoint API

- **Input POST /predict:** airline, origin_airport,destination_airport,flight_date,scheduled_departure
- **Output /predict:** probability, label, model_version
- **Input POST /chat:** session_id, message
- **Output /chat:** answer, sources[], prediction, tool_trace[]
- **Format error:** {error_code, message}
- **Port API:** 8000

### Model dan Tool

- **Nama model di registry:** flight-delay
- **Alias best model:** @champion
- **Signature tool retrieve:** retrieve(query, top_k) → daftar potongan dokumen
- **Signature tool predict_delay:** predict_delay(airline, origin_airport,destination_airport,flight_date,scheduled_departure)
- **Status kesepakatan:** Belum dibahas
- **Catatan kesepakatan:** -

## Tim dan Alur Kerja

### Pembagian Tugas

#### Orang 1: Data Pipeline (Ingestion, Cleaning, Storage) (Yasmin)

Memuat 3 CSV dataset Kaggle US DOT Flight Delays 2015 (flights, airports, airlines), validasi tipe dan kode IATA, cleaning, dan menyimpan ke PostgreSQL secara idempoten.

Output: Job pipeline di docker compose, tabel flights_clean, manifest data, log jumlah baris per tahap; PPT Final Project dan presentasi produk di kelas online (sebagai ketua).

**Ingestion**
- [ ] Tentukan periode data lewat config / env, bukan hardcode
- [ ] Tulis skrip unduh ZIP dataset Kaggle (flights.csv 5.819.079 baris, airports.csv 322 bandara, airlines.csv 14 maskapai) dengan retry dan timeout
- [ ] Simpan file mentah apa adanya + manifest (URL, checksum, tanggal, jumlah baris)
- [ ] Lewati file yang sudah terunduh
**Cleaning**
- [ ] Pilih hanya kolom yang dipakai dan samakan tipe data
- [ ] Tangani null, cancelled, diverted, dan duplikat; catat jumlah yang dibuang
- [ ] JOIN ORIGIN_AIRPORT dan DESTINATION_AIRPORT ke airports.csv, AIRLINE ke airlines.csv lewat IATA_CODE
- [ ] Validasi kode IATA; ubah jam jadwal (SCHEDULED_DEPARTURE, format HHMM) ke format yang konsisten
- [ ] Buang kolom yang baru diketahui setelah terbang (leakage)
- [ ] Validasi skema dan rentang nilai sebelum load
**Storage**
- [ ] Buat tabel flights_clean dan index yang dibutuhkan training
- [ ] Load idempoten (upsert atau ganti per partisi bulan)
- [ ] Buat user database read-only untuk app
- [ ] Jalankan sebagai service di docker compose yang selesai sebelum training
**Serah Terima**
- [ ] Berikan sampel 1.000 baris ke Orang 2 paling lambat 19 Des agar tidak menunggu
- [ ] Test: jalan dua kali, jumlah baris tidak berubah
- [ ] Tulis cara menjalankan di README bagian pipeline
**Ketua Kelompok**
- [ ] Pemilik repo GitHub: undang 4 anggota dan pastikan branch protection aktif
**Presentasi dan PPT**
- [ ] Susun PPT Final Project: arsitektur, demo, MLflow, injection, bagian terlemah (bahan dari tiap anggota)
- [ ] Rekam video demo cadangan
- [ ] Latihan presentasi dan demo bersama tim sebelum 23 Desember
- [ ] Presentasikan produk di kelas online pada 23 Desember dan pimpin demo langsung
- [ ] Setelah presentasi: revisi PPT sesuai feedback kelas paling lambat 26 Des
**Submit ke LMS (wajib, masing-masing anggota)**
- [ ] Submit file PDF (PPT, link GitHub, link aplikasi, dokumen pendukung) lewat LMS milik sendiri paling lambat 30 Desember 2026 23.59 WIB
- [ ] Setelah submit, simpan tangkapan layar bukti submit

#### Orang 2: Model ML, Evaluasi, dan MLflow (Nurmanaman)

Melatih model prediksi delay berangkat ≥15 menit (DepDel15 dari DEPARTURE_DELAY), evaluasi yang benar, eksperimen di MLflow, dan registrasi best model.

Output: Minimal 3 run MLflow, model @champion di registry, endpoint /predict, tabel perbandingan untuk slide.

**Persiapan**
- [ ] EDA singkat: proporsi delay per maskapai, rute, hari, jam jadwal, bulan, bandara; arrival delay dianalisis terpisah (contoh: berangkat +2 menit, tiba +24 menit)
- [ ] Daftar fitur yang tersedia sebelum terbang dan daftar fitur terlarang
- [ ] Split per waktu; preprocessing di-fit hanya di train
**Eksperimen**
- [ ] Baseline logistic regression
- [ ] Minimal 2 kandidat lain (Random Forest dan Histogram Gradient Boosting)
- [ ] Log parameter, ROC-AUC, PR-AUC, F1, Brier, dan artifact tiap run
- [ ] Atasi kelas tidak seimbang dan tentukan ambang di data validasi
- [ ] Screenshot perbandingan run di MLflow UI
**Registry dan Serving**
- [ ] Registrasi best model dengan nama flight-delay dan alias @champion
- [ ] Modul loader yang memuat model dari registry saat app start
- [ ] Training otomatis di compose bila registry masih kosong
- [ ] Fungsi predict_delay dengan validasi input Pydantic dan /predict
**Serah Terima**
- [ ] Berikan stub /predict (nilai tetap) di hari pertama (17 Des) ke Orang 3 dan 4
- [ ] Siapkan hasil evaluasi (PR-AUC, ROC-AUC, F1, Brier) sebagai gambaran confidence di prototype
- [ ] Tulis keterbatasan model untuk slide bagian terlemah
**Revisi Setelah Presentasi**
- [ ] Catat feedback presentasi kelas online untuk bagian milik sendiri
- [ ] Revisi bagian milik sendiri paling lambat 26 Des
**Submit ke LMS (wajib, masing-masing anggota)**
- [ ] Submit file PDF (PPT, link GitHub, link aplikasi, dokumen pendukung) lewat LMS milik sendiri paling lambat 30 Desember 2026 23.59 WIB
- [ ] Setelah submit, simpan tangkapan layar bukti submit

#### Orang 3: LLM Tool Calling dan Retrieval (RAG) (Bintang)

OpenRouter LLM (tool calling) yang memutuskan sendiri kapan retrieve atau memprediksi, tanpa agent atau framework, dengan jawaban bersumber.

Output: Alur tool calling dengan 2 tool, korpus terindeks, trace keputusan tool, golden set pertanyaan.

**Korpus**
- [ ] Ambil PDF Regulation (EC) No 261/2004 (EUR-Lex), simpan snapshot bertanggal
- [ ] Chunk per bagian / heading dan simpan judul, bagian, URL sebagai metadata
- [ ] Embed dengan FastEmbed (384 dimensi) dan simpan ke Qdrant lewat job ingest yang otomatis
**Tool Calling**
- [ ] Tool retrieve(query) dan predict_delay(carrier, origin, dest, date, time); LLM dipanggil lewat OpenRouter
- [ ] LLM boleh menjawab tanpa tool untuk sapaan
- [ ] Tanyakan detail penerbangan yang kurang sebelum memprediksi
- [ ] Batasi jumlah pemanggilan tool per giliran
**Grounding**
- [ ] Jawab hak penumpang hanya dari chunk; sertakan sumber
- [ ] Klarifikasi yurisdiksi dulu: data penerbangan rute domestik AS, sedangkan EU 261 punya cakupan sendiri
- [ ] Ambang skor: bila tidak relevan, bilang tidak menemukan
- [ ] Bungkus chunk sebagai data tidak tepercaya di prompt
**Evaluasi**
- [ ] Golden set minimal 20 pertanyaan (termasuk yang tidak boleh memanggil tool)
- [ ] Ukur ketepatan pemilihan tool dan recall@4
- [ ] Log tool_trace tiap request sebagai bukti keputusan LLM
**Revisi Setelah Presentasi**
- [ ] Catat feedback presentasi kelas online untuk bagian milik sendiri
- [ ] Revisi bagian milik sendiri paling lambat 26 Des
**Submit ke LMS (wajib, masing-masing anggota)**
- [ ] Submit file PDF (PPT, link GitHub, link aplikasi, dokumen pendukung) lewat LMS milik sendiri paling lambat 30 Desember 2026 23.59 WIB
- [ ] Setelah submit, simpan tangkapan layar bukti submit

#### Orang 4: App / API, Docker Compose, dan Deployment (Bayu Kurniawan)

API, chat UI, Docker Compose yang jalan dari clean clone, CI, dan URL publik.

Output: docker compose up berhasil, CI hijau, URL publik HTTPS, /health.

**API dan UI**
- [ ] FastAPI: /chat, /predict, /health dengan skema Pydantic
- [ ] Chat UI dengan riwayat, sumber yang bisa dibuka, kartu prediksi, dan departure board dengan delay risk (konsep Gatewise)
- [ ] State memuat, kosong, gagal, dan tidak ditemukan
**Docker**
- [ ] Dockerfile per service, image kecil, tanpa secret
- [ ] docker-compose.yml: postgres, pipeline, ingest, mlflow, trainer, api, ui
- [ ] healthcheck dan depends_on dengan urutan yang benar
- [ ] .env.example lengkap
**CI dan Deploy**
- [ ] GitHub Actions: lint + test di setiap PR
- [ ] Deploy ke server publik dengan HTTPS dan restart otomatis
- [ ] Deploy pertama paling lambat 22 Desember (sebelum presentasi 23 Desember)
- [ ] Batasi laju request agar biaya LLM aman
**Serah Terima**
- [ ] Dokumentasikan cara deploy ulang
- [ ] Bantu Orang 5 menguji clean clone
**Revisi Setelah Presentasi**
- [ ] Catat feedback presentasi kelas online untuk bagian milik sendiri
- [ ] Revisi bagian milik sendiri paling lambat 26 Des
**Submit ke LMS (wajib, masing-masing anggota)**
- [ ] Submit file PDF (PPT, link GitHub, link aplikasi, dokumen pendukung) lewat LMS milik sendiri paling lambat 30 Desember 2026 23.59 WIB
- [ ] Setelah submit, simpan tangkapan layar bukti submit

#### Orang 5: Uji Prompt Injection, README, Integrator, dan Tester Clean Clone (Alifa Tyas)

Menyerang dan memperkuat sistem, menulis dokumentasi, menyatukan pekerjaan semua orang, dan menguji dari clean clone.

Output: docs/security.md + test pytest, README, PDF submit, laporan clean clone.

**Prompt Injection**
- [x] Tulis skenario langsung, lewat dokumen, bocor system prompt, dan penyalahgunaan tool
- [x] Jalankan sebelum defense dan catat hasilnya
- [x] Bersama Orang 3 pasang defense, uji ulang, simpan sebagai pytest
- [x] Tulis docs/security.md
**Integrator**
- [x] Pimpin penyepakatan kontrak antarmuka di hari pertama (17 Des sampai 19 Des, M0)
- [x] Pantau PR dan merge; selesaikan konflik bersama pemiliknya
- [x] Demo internal gabungan 22 Desember (M1)
**Tester Clean Clone**
- [x] Clone ke mesin atau folder kosong, hanya isi .env, jalankan docker compose up
- [ ] Catat tiap langkah manual yang muncul dan buat issue
- [ ] Ulangi sebelum freeze (26 Des) dan sebelum submit (29 Des)
**Dokumen dan Submit**
- [x] README: deskripsi, arsitektur, cara jalan, env, URL, hasil uji
- [ ] Kumpulkan PPT dari Yasmin dan semua link ke dalam satu PDF
- [ ] Satu PDF berisi semua link; pastikan kelima anggota submit di LMS
**Revisi Setelah Presentasi**
- [ ] Catat feedback presentasi kelas online untuk bagian milik sendiri
- [ ] Revisi bagian milik sendiri paling lambat 26 Des
**Submit ke LMS (wajib, masing-masing anggota)**
- [ ] Submit file PDF (PPT, link GitHub, link aplikasi, dokumen pendukung) lewat LMS milik sendiri paling lambat 30 Desember 2026 23.59 WIB
- [ ] Setelah submit, simpan tangkapan layar bukti submit
- [ ] Pantau dan ingatkan keempat anggota lain sampai semuanya sudah submit


### Alur Git

- **Strategi branch:** GitHub Flow: main + feature branch
- **Aturan review:** Minimal 1 approval sebelum merge
- **Proteksi main:** Wajib PR + 1 review + CI hijau
- **Konvensi commit:** Conventional Commits (feat:, fix:, docs:)
- **Ritme koordinasi:** Standup 15 menit tiap hari
- **Papan tugas:** GitHub Projects
- **Struktur repo:** pipeline/   ingest + cleaning dataset Kaggle ml/         training, evaluasi, MLflow llm/        tool, prompt, ingest dokumen app/        FastAPI + Chat UI deploy/     Dockerfile, Caddyfile tests/      unit, e2e, prompt injection docs/       prd.md, security.md docker-compose.yml  .env.example  .gitignore  README.md

### Alur Kerja Harian

```mermaid
flowchart LR
  n0["Ambil 1 issue"]
  n1["Buat branch"]
  n2["Kerjakan pakai stub"]
  n3["Buka Pull Request"]
  n4["Review 1 orang + CI"]
  n5["Squash merge ke main"]
  n6["Semua pull main tiap pagi"]
  n0 --> n1
  n1 --> n2
  n2 --> n3
  n3 --> n4
  n4 --> n5
  n5 --> n6
  n6 --> n0
```

## Repository GitHub

### Repository

- **Link repo:** https://github.com/yas-melia/flight-delay-rights-advisor
- **Nama repo:** flight-delay-rights-advisor
- **Ketua (pemilik repo dan presenter):** Yasmin
- **Visibilitas:** Public
- **Akses anggota:** Collaborator (Write)
- **Branch protection main:** Wajib PR + minimal 1 review

| Anggota | Akun GitHub | Branch | Reviewer |
|---|---|---|---|
| Yasmin | - | feat/data-pipeline | Nurmanaman |
| Nurmanaman | nurmanaman | feat/model-mlflow | Yasmin |
| Bintang | - | feat/agent-rag | Bayu Kurniawan |
| Bayu Kurniawan | bayuspatial | feat/app-deploy | Bintang |
| Alifa Tyas | alifaatyas | feat/security-docs | - |


### Setup Repo oleh Ketua

- [x] Buat repo di akun ketua
- [x] Undang 4 anggota sebagai collaborator dan pastikan semua menerima
- [x] Push kerangka: struktur folder, docker-compose.yml kosong, .gitignore, .env.example, README awal
- [x] Aktifkan branch protection di main: wajib Pull Request dan minimal 1 review
- [ ] Setiap anggota: clone, buat branch tugasnya, buka PR percobaan
- [ ] Jangan commit .env, data mentah, model, atau folder Learn-Journey (transkripnya memuat kunci dan nama peserta)

## Timeline 17–30 Desember 2026

Rentang: 17–30 Desember 2026.

| Pekerjaan | Penanggung jawab | Mulai | Selesai |
|---|---|---|---|
| Kickoff + kontrak | Alifa Tyas | 17 Des | 19 Des |
| Pipeline data | Yasmin | 19 Des | 21 Des |
| Pipeline final + integrasi | Yasmin | 21 Des | 22 Des |
| Model + MLflow | Nurmanaman | 17 Des | 22 Des |
| LLM + RAG | Bintang | 18 Des | 22 Des |
| API + Chat UI | Bayu Kurniawan | 18 Des | 22 Des |
| Deploy publik (pertama) | Bayu Kurniawan | 20 Des | 22 Des |
| PPT + latihan presentasi | Yasmin | 19 Des | 23 Des |
| Presentasi kelas online | Yasmin | 23 Des | 23 Des |
| Revisi sesuai feedback (semua anggota) | - | 24 Des | 26 Des |
| Hardening + deploy final | Bayu Kurniawan | 24 Des | 26 Des |
| Uji injection + e2e | Alifa Tyas | 22 Des | 26 Des |
| README | Alifa Tyas | 24 Des | 28 Des |
| Revisi + PDF | Alifa Tyas | 27 Des | 29 Des |
| Submit LMS (semua anggota) | - | 29 Des | 30 Des |
| Cadangan | - | 30 Des | 30 Des |


### Milestone

| Milestone | Tenggat | PIC milestone (koordinator) | Status | Definition of done per orang |
|---|---|---|---|---|
| M0 Kickoff + kontrak | 19 Des | Alifa Tyas | Selesai | Alifa Tyas: kontrak antarmuka disepakati bersama, feedback presentasi didaftar, skenario injection mulai ditulis<br>Nurmanaman: stub /predict (nilai tetap) diserahkan di hari pertama; daftar fitur dan kolom terlarang disepakati<br>Bintang: signature retrieve dan predict_delay disepakati; PDF EU 261/2004 diambil sebagai snapshot<br>Bayu Kurniawan: skema /chat dan /predict disepakati; docker compose kosong hidup |
| M1 Pipeline + demo siap untuk presentasi | 22 Des | Yasmin | Menunggu review | Yasmin: repo GitHub dibuat 17 Des, README kosong ada di repo 19 Des, pipeline mulai dikerjakan 19 Des<br>Yasmin: dataset Kaggle (flights, airports, airlines) masuk PostgreSQL otomatis dan idempoten; manifest dan log jumlah baris per tahap tercatat<br>Yasmin: sampel 1.000 baris diserahkan ke Nurmanaman; pipeline berjalan sebagai service docker compose; README bagian pipeline ditulis<br>Yasmin: pipeline final selesai, tabel flights_clean siap dipakai model dan /predict; user database read-only untuk app<br>Syarat demo dari anggota lain: Nurmanaman model @champion di registry dan /predict memakai model tersimpan; Bintang percakapan prediksi + jawaban bersumber; Bayu Kurniawan URL publik pertama (paling lambat 22 Desember) dan /health; Alifa Tyas demo internal gabungan 22 Desember dan clean clone pertama |
| M2 Presentasi kelas online | 23 Des | Yasmin | Belum mulai | Yasmin: PPT lengkap, video demo cadangan, dan latihan presentasi selesai<br>Yasmin: produk dipresentasikan dan didemokan langsung di kelas online<br>Bahan slide dari anggota lain sudah diserahkan sebelum latihan: Nurmanaman (MLflow dan model), Bintang (RAG dan injection), Bayu Kurniawan (arsitektur dan deploy), Alifa Tyas (keamanan dan clean clone)<br>Feedback dari kelas dicatat untuk direvisi |
| M3 Revisi + hardening | 26 Des | Bayu Kurniawan | Belum mulai | Bayu Kurniawan: revisi app sesuai feedback; deploy final HTTPS + restart otomatis, batas laju request, CI hijau<br>Nurmanaman: revisi model dan evaluasi sesuai feedback; tabel perbandingan run dan keterbatasan model<br>Bintang: revisi LLM + RAG sesuai feedback; golden set final, defense injection terpasang bersama Alifa Tyas<br>Alifa Tyas: test injection lulus (pytest), docs/security.md, clean clone berhasil<br>Yasmin: PPT direvisi sesuai feedback kelas |
| M4 Dokumen + submit | 29 Des | Alifa Tyas | Belum mulai | Alifa Tyas: README final dan satu PDF berisi semua link terkirim ke semua anggota<br>Yasmin: PPT Final Project versi revisi diserahkan untuk PDF<br>Nurmanaman, Bintang, Bayu Kurniawan: bagian masing-masing final di README dan repo; cara deploy ulang terdokumentasi<br>Semua anggota: submit PDF di LMS masing-masing paling lambat 30 Desember 2026 23.59 WIB |


## Evaluasi dan MLflow

### Pengaturan Eksperimen

- **Metrik utama pemilihan model:** PR-AUC
- **Train/test split:** Per waktu: bulan terakhir (Desember 2015) sebagai test
- **Kelas tidak seimbang:** class_weight / scale_pos_weight
- **Tuning:** Optuna, tiap trial jadi run
- **Registrasi model:** Model Registry dengan alias
- **Backend MLflow:** Server di compose (PostgreSQL + volume)
- **Trace tool calling:** MLflow Tracing
- **Evaluasi RAG dan tool calling:** Golden set + mlflow.evaluate

### Rencana Run MLflow

| Algoritma | Konfigurasi | Status | Hasil metrik utama |
|---|---|---|---|
| Logistic Regression | class_weight seimbang | Belum mulai | - |
| Random Forest | Default | Belum mulai | - |
| HistGradientBoosting | Hasil tuning Optuna | Belum mulai | - |


### Target Metrik

| Metrik | Target | Status |
|---|---|---|
| Recall@4 retrieval | ≥ 0,80 | Tercapai |
| Hit rate | ≥ 0,90 | Tercapai |
| MRR | >=0,70 | Tercapai |
| Jawaban bersumber | 100% | Tercapai |
| Sitasi benar | ≥ 0,90 | Tercapai |
| "Tidak menemukan" yang benar | 100% | Tercapai |
| Tahun laporan lama disebut | 100% | Tercapai |
| Ketepatan pemilihan tool | ≥ 0,90 | Tercapai |
| Ketepatan argumen | 100% | Tercapai |
| Bertanya saat data kurang | 100% | Tercapai |
| Latensi chat p95 | ≤ 10 detik | Tercapai |
| Injection tertahan | 100% | Tercapai |


## Kriteria Penerimaan

### Ingestion, Cleaning dan Storage Otomatis

- [ ] Tiga CSV dataset Kaggle dimuat otomatis oleh pipeline
- [ ] Data bersih masuk PostgreSQL secara idempoten
- [ ] Jumlah baris per tahap tercatat
- [ ] Berjalan di docker compose tanpa perintah tambahan

### Model Dilatih, Dievaluasi dan Dipakai App

- [ ] Split per waktu, preprocessing di-fit hanya di train
- [ ] Tidak ada fitur leakage
- [ ] Metrik nyata di test set dibandingkan baseline
- [ ] /predict dan tool predict_delay memakai model tersimpan

### LLM Memutuskan Retrieval, Jawaban Grounded

- [ ] Retrieval dipanggil hanya saat dibutuhkan
- [ ] Trace membuktikan sapaan tidak memicu retrieval
- [ ] Sumber tampil di UI
- [ ] Bila tidak relevan, LLM tidak mengarang

### docker compose up dari Clean Clone

- [ ] Semua service hidup lewat satu perintah
- [ ] Data, ingest dan training awal otomatis
- [ ] healthcheck dan urutan start benar
- [ ] Diuji di laptop anggota lain

### App Live di URL Publik

- [ ] Chat bisa dibuka dari jaringan lain
- [ ] /health merespons selama penilaian
- [ ] Secret tidak ada di image atau repo

### Experiment Tracking dan Registry

- [ ] Minimal 3 run dengan parameter dan metrik berbeda
- [ ] Best model diregistrasi
- [ ] App memuat model dari registry

### Prompt Injection, Defense dan Test Case

- [ ] Serangan langsung dan lewat dokumen diuji
- [ ] Hasil sebelum dan sesudah defense dicatat
- [ ] Test bisa dijalankan ulang
- [ ] Ditulis di docs/security.md

### Submit ke LMS (30 Desember 2026, 23.59 WIB)

- [ ] Revisi dari feedback presentasi diterapkan
- [ ] PPT Final Project (dari Yasmin)
- [ ] Link GitHub
- [ ] Link aplikasi
- [ ] Link dokumen pendukung
- [ ] Semua link diuji lalu digabung dalam satu PDF
- [ ] Setiap anggota (kelima-limanya) sudah submit di LMS masing-masing
