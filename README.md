# Gatewise

Data pipeline membersihkan tiga CSV Kaggle US DOT Flight Delays 2015 dan
menyimpan hasilnya ke tabel `flights_clean` di PostgreSQL.

## Menjalankan pipeline

1. Buka Docker Desktop.
2. Jalankan `Copy-Item .env.example .env` dan isi kedua password.
3. Simpan `flights.csv`, `airports.csv` dan `airlines.csv` di folder yang
   ditunjuk oleh `RAW_DIR`. Default-nya `./data`. Jika file belum tersedia,
   pipeline mencoba mengambilnya dari Kaggle.
4. Dari root repo, jalankan:

```powershell
docker compose up --build -d
docker compose logs -f pipeline
docker compose ps -a
```

Pipeline selesai saat statusnya `Exited (0)`. Laporan dan sampel 1.000 baris
tersimpan di `reports/`. Untuk mengecek idempotensi, catat jumlah baris sebelum
dan setelah menjalankan ulang pipeline dengan periode yang sama.

```powershell
docker compose exec postgres psql -U postgres -d gatewise -c "SELECT count(*) FROM flights_clean"
docker compose run --rm pipeline
docker compose exec postgres psql -U postgres -d gatewise -c "SELECT count(*) FROM flights_clean"
```

## Chat LLM dan RAG

`docker compose up` juga menyalakan Qdrant dan mengindeks aturan US DOT serta EU 261/2004. Isi
`OPENROUTER_API_KEY` di `.env`, lalu mulai percakapan di terminal:

```powershell
docker compose run --rm chat
```

Detailnya ada di [llm/README.md](llm/README.md).

## Data untuk training

Gunakan Januari sampai November 2015 untuk training dan Desember untuk test.
Oktober tersaring karena dataset memakai ID bandara numerik yang tidak tersedia
di referensi IATA. Target `dep_del15` bernilai 1 jika keberangkatan terlambat
minimal 15 menit. `flight_date` dipakai untuk split dan `flight_number` untuk
identitas penerbangan.

Di jaringan Compose, trainer terhubung ke `postgres:5432`, database `gatewise`,
user `gatewise_reader`, dengan password `APP_PASSWORD`. Trainer perlu menunggu
`pipeline` dengan kondisi `service_completed_successfully`.

Untuk training di luar Compose, ekspor data bersih dan buka file
`reports/flights_clean.csv.gz` dengan Pandas.

```powershell
Get-Content -Raw pipeline/export_clean.py | docker compose run --rm --no-deps -T pipeline python -
```
