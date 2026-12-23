# Model & MLflow — Prediksi Keterlambatan Keberangkatan

Folder ini berisi **"otak"** dari aplikasi Flight Delay Rights Advisor: sebuah
model Machine Learning yang bisa menebak apakah sebuah penerbangan akan
**berangkat terlambat minimal 15 menit**.

Bahasa sederhana cara membayangkannya:

> Model ini seperti **buku catatan pola** yang dibuat dari 5 juta penerbangan
> tahun 2015. Dari catatan itu, ia belajar bahwa kombinasi maskapai tertentu,
> bandara tertentu, jam tertentu, dan hari tertentu punya kecenderungan
> terlambat. Saat diberi detail sebuah penerbangan baru, ia memberi tahu
> "ini berisiko terlambat atau tidak".

Hasil akhirnya bukan sekadar angka, tapi **satu model jadi** yang disimpan,
diberi nama, lalu dipakai oleh aplikasi untuk memberi peringatan dini kepada
penumpang.

---

## 1. Apa hasil dari proses ini?

Ada tiga hal yang dihasilkan:

| Hasil               | Artinya                                                                                    | Di mana                                  |
| ------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------- |
| **Angka peluang**   | Misal `0.5298` = sekitar 53% kemungkinan terlambat                                         | dikirim ke pemakai saat prediksi         |
| **Keputusan**       | `delayed_ge_15 = true` artinya "ya, diprediksi terlambat ≥15 menit"                        | dibandingkan dengan nilai ambang (batas) |
| **Model tersimpan** | Berkas model yang dipakai aplikasi, bernama `flight-delay` dengan label `champion` (juara) | MLflow Model Registry                    |

Jadi, "hasil ML" = **model yang siap dipakai**, bukan tabel angka.

### Untuk proses apa nanti?

Model dipakai oleh aplikasi sebagai **pemberi peringatan dini**:

```
Penumpang masukkan detail penerbangan
            │
            ▼
   aplikasi memanggil  POST /predict
            │
            ▼
   model menjawab: peluang terlambat + ya/tidak
            │
            ▼
   kalau berisiko tinggi → aplikasi memberi tahu hak penumpang
   (mis. klaim kompensasi / penggantian)
```

Intinya: model menebak risiko, aplikasi yang mengambil tindakan.

---

## 2. Alur besar (dari data sampai bisa dipakai)

```
1. pipeline    → membersihkan data mentah dari Kaggle → tabel flights_clean (PostgreSQL)
2. mlflow      → "buku besar" tempat semua percobaan dicatat
3. ml-train    → melatih 3 model, mencatat hasilnya ke mlflow, memilih juara
4. registry    → menyimpan juara dengan nama flight-delay + label champion
5. api         → memuat model juara saat menyala, melayani /predict
```

Semua langkah ini otomatis berurutan lewat Docker Compose. Anda tidak perlu
menjalankannya satu-satu.

---

## 3. Cara menjalankan

Prasyarat (sama seperti proyek utama):

- Docker Desktop sudah menyala.
- Sudah ada file `.env` berisi password (lihat `.env.example`).
- Data mentah (`flights.csv`, `airports.csv`, `airlines.csv`) ada di folder
  yang ditunjuk `RAW_DIR` (default `./data`).

Dari **root repo** (folder yang ada `docker-compose.yml`):

```powershell
docker compose up --build -d
docker compose logs -f ml-train
```

Yang akan terjadi, berurutan:

1. `pipeline` membersihkan data dan mengisi tabel `flights_clean`.
   Selesai saat statusnya **`Exited (0)`**.
2. `mlflow` menyala sebagai "buku besar" percobaan.
3. `ml-train` menunggu pipeline selesai, lalu **melatih 3 model**, dan berhenti
   dengan `Exited (0)` setelah selesai.
4. `api` menyala setelah training selesai dan siap menerima prediksi.

Cek status semua layanan:

```powershell
docker compose ps -a
```

> **Catatan otomatis:** kalau model juara (`champion`) **sudah ada** di registry,
> langkah training akan **dilewati** supaya tidak bolak-balik melatih. Jadi
> menjalankan ulang Compose tidak akan menghabiskan waktu percuma.

---

## 4. Cara melihat hasil percobaan (MLflow UI)

Buka di browser:

```
http://localhost:5000
```

- Buka experiment bernama **`flight-delay-dep15`**.
- Akan terlihat **3 percobaan (run)**:
  - `logistic_regression` (baseline)
  - `random_forest`
  - `hist_gradient_boosting`
- Centang ketiganya lalu klik **Compare** untuk melihat tabel perbandingan
  metrik dan grafik paralel.
- Untuk melihat versi juara: menu **Models** di kiri → klik `flight-delay` →
  lihat label alias **`champion`**.

Selain di web, ringkasan juga ditulis ke folder `reports/`:

| Berkas                        | Isi                                             |
| ----------------------------- | ----------------------------------------------- |
| `reports/runs_comparison.md`  | tabel perbandingan metrik semua model           |
| `reports/runs_comparison.png` | grafik batang perbandingan                      |
| `reports/diagnostics_*.png`   | kurva ROC & PR tiap model                       |
| `reports/features.md`         | daftar fitur yang boleh dipakai & yang dilarang |
| `reports/eda/*`               | grafik & tabel EDA (proporsi delay)             |

### Hasil yang sudah didapat (contoh nyata)

Perbandingan di data validasi (November 2015):

| Model                  | ROC-AUC | PR-AUC | F1     | Brier  | Ambang |
| ---------------------- | ------- | ------ | ------ | ------ | ------ |
| logistic_regression    | 0.6359  | 0.2155 | 0.3111 | 0.2449 | 0.50   |
| random_forest          | 0.6362  | 0.2150 | 0.3100 | 0.2226 | 0.47   |
| hist_gradient_boosting | 0.6389  | 0.2147 | 0.3119 | 0.2438 | 0.51   |

**Juara = `logistic_regression`** (PR-AUC tertinggi), diuji ulang di Desember:
ROC-AUC 0.6327, PR-AUC 0.2896, F1 0.3833, Brier 0.2418.

---

## 5. Cara mencoba prediksi

Setelah `api` menyala, tes dulu statusnya:

```powershell
Invoke-WebRequest -UseBasicParsing http://localhost:8000/health
```

Lalu kirim contoh penerbangan:

```powershell
$body = '{"month":12,"day_of_week":5,"scheduled_departure":"15:05","airline":"EV","origin_airport":"DFW","destination_airport":"PIA","distance":672}'
Invoke-WebRequest -Method Post -Uri http://localhost:8000/predict -ContentType "application/json" -Body $body
```

Contoh jawaban:

```json
{ "probability": 0.5298, "threshold": 0.5, "delayed_ge_15": true, "label": 1 }
```

Artinya: peluang terlambat ≈ 53%, dan karena melewati ambang 0.5, model
memutuskan **terlambat ≥15 menit**.

Kalau ada isian yang salah (mis. `month` di luar 1–12 atau jam bukan format
`HH:MM`), permintaan akan **ditolak otomatis** dengan pesan kesalahan —
ini bagian validasi input.

---

## 6. Isi folder ini

| Berkas                | Tugasnya (versi sederhana)                                   |
| --------------------- | ------------------------------------------------------------ |
| `src/config.py`       | pengaturan terpusat: target, daftar fitur, batas waktu split |
| `src/db.py`           | mengambil data bersih dari PostgreSQL                        |
| `src/features.py`     | menyiapkan data agar siap "dicerna" model                    |
| `src/eda.py`          | membuat ringkasan & grafik proporsi delay                    |
| `src/train.py`        | melatih 3 model, mencatat ke MLflow, memilih juara           |
| `src/run_training.py` | pintu masuk: tunggu MLflow → EDA → training                  |
| `src/registry.py`     | menyimpan juara & memberi label `champion`                   |
| `src/model_loader.py` | memuat model juara dari registry                             |
| `src/schemas.py`      | aturan input (validasi) untuk prediksi                       |
| `src/predict.py`      | fungsi inti yang menghitung prediksi                         |
| `src/app.py`          | layanan web: `/health` dan `/predict`                        |
| `Dockerfile`          | resep membuat "kotak" (container) untuk folder ini           |
| `requirements.txt`    | daftar bahan/library yang dipakai                            |

---

## 7. Fitur: yang boleh vs yang dilarang

Ini penting supaya model tidak "curang".

**Boleh dipakai** (semuanya diketahui **sebelum** pesawat berangkat):
`airline`, `origin_airport`, `destination_airport`, `month`, `day_of_week`,
`scheduled_hour` (jam jadwal), `distance`.

**Dilarang** (membocorkan jawaban / baru diketahui **setelah** penerbangan):
`dep_del15` (jawabannya sendiri), `departure_delay`, `arrival_delay`,
`arr_del15`, `cancelled`, `diverted`, `flight_number`, `flight_date`.

Contoh kenapa ini penting: `departure_delay` adalah sumber langsung dari
jawaban. Kalau dipakai, model seolah "mencontek" dan tidak berguna saat
menerka penerbangan yang belum terjadi.

---

## 8. Cara membagi data (supaya jujur)

Data dibagi **menurut waktu**, bukan acak, agar mirip dunia nyata:

| Bagian   | Bulan 2015        | Dipakai untuk                    |
| -------- | ----------------- | -------------------------------- |
| Train    | Januari–September | melatih model                    |
| Validasi | November          | memilih batas/ambang keputusan   |
| Test     | Desember          | uji akhir (belum pernah dilihat) |

**Oktober sengaja dibuang** karena dataset memakai ID bandara numerik yang
tidak cocok dengan referensi kode IATA.

Nilai **ambang** (batas menentukan "terlambat/tidak") dipilih dari data
**validasi**, bukan dari test — supaya hasil uji akhir tetap bersih dan jujur.

---

## 9. Istilah singkat

- **ROC-AUC / PR-AUC** — angka 0–1 yang mengukur seberapa jago model memisahkan
  "terlambat" dan "tidak terlambat". Semakin tinggi semakin baik. PR-AUC lebih
  penting di sini karena penerbangan terlambat lebih sedikit jumlahnya.
- **F1** — keseimbangan antara "tepat menebak terlambat" dan "berhasil menemukan
  yang terlambat".
- **Brier** — mengukur seberapa cocok angka peluang dengan kenyataan. Semakin
  **kecil** semakin baik.
- **Kelas tidak seimbang** — jumlah penerbangan tepat waktu jauh lebih banyak
  daripada yang terlambat (±81% vs ±19%), sehingga model diberi bobot khusus
  agar tidak mengabaikan yang minoritas.
- **Ambang (threshold)** — garis pemisah. Peluang ≥ ambang dianggap "terlambat".
- **Champion / alias** — julukan untuk model juara, sehingga aplikasi cukup
  memanggil "yang juara" tanpa perlu tahu nomor versinya.

---

## 10. Kalau ada masalah

| Gejala                            | Kemungkinan penyebab & solusi                                                                                          |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `api` bilang `model_unavailable`  | Model juara belum ada. Lihat log `ml-train`; pastikan sudah `Exited (0)`.                                              |
| Ingin melatih ulang paksa         | Jalankan: `docker compose run --rm ml-train python -m src.run_training` (tanpa opsi skip).                             |
| MLflow UI tidak terbuka           | Pastikan container `mlflow` sehat: `docker compose ps` lalu buka `http://localhost:5000`.                              |
| Prediksi ditolak (error validasi) | Periksa format input: `month` 1–12, `day_of_week` 1–7, jam `HH:MM`, kode maskapai 2 huruf, bandara 3 huruf, jarak > 0. |
