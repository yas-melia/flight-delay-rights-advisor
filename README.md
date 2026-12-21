# Gatewise | Flight Delay + Passenger Rights Advisor

Branch Yasmin mencakup postgres dan pipeline. Bayu menggabungkan service lain.
PDF hak penumpang masuk alur RAG milik Bintang, terpisah dari tabel ML.

## Menjalankan pipeline di Windows

1. Pasang Docker Desktop dengan Linux containers. Buka dan tunggu engine siap.
2. Buka PowerShell di folder repo yang berisi docker-compose.yml.
3. Jalankan `docker compose version`. Untuk clone baru buat konfigurasi sekali dengan
   `Copy-Item .env.example .env` lalu isi dua password acak berbeda.
   Di laptop Yasmin .env sudah dibuat dengan RAW_DIR=../data untuk memakai CSV asli.
   Default clone baru ./data. Jika CSV belum ada, job mencoba ZIP Kaggle tiga kali.
   Bila unduhan ditolak, ambil dari https://www.kaggle.com/datasets/usdot/flight-delays
   dan taruh flights.csv, airports.csv, airlines.csv langsung di RAW_DIR.
4. Jalankan perintah berikut. Build pertama memerlukan internet.

```powershell
docker compose up --build -d
docker compose logs -f pipeline
```

Tunggu pipeline selesai dengan kode 0. Ctrl+C keluar dari tampilan log.
Cek hasil dan jalankan ulang dengan periode sama.

```powershell
docker compose ps -a
docker compose exec postgres psql -U postgres -d gatewise -c "SELECT month,count(*) FROM flights_clean GROUP BY month ORDER BY month"
docker compose exec postgres psql -U postgres -d gatewise -c "SELECT count(*) FROM flights_clean"
docker compose run --rm pipeline
docker compose exec postgres psql -U postgres -d gatewise -c "SELECT count(*) FROM flights_clean"
```

Kedua total harus sama. Lihat reports/manifest.json untuk jumlah per tahap,
waktu pemeriksaan UTC, URL sumber dan SHA-256. Tanggal unduh asli CSV lokal tidak diketahui.
reports/sample_1000.csv hanya untuk uji integrasi. Untuk pratinjau tanpa DB,
pasang pipeline/requirements.txt dan jalankan `python pipeline/run.py --preview`
dengan RAW_DIR di environment shell. Mode ini menulis preview.json dan sampel,
melewati Pandera, deduplikasi global dan PostgreSQL.

`docker compose down` menghentikan service. Volume pgdata tetap ada.
Hindari opsi -v karena menghapus data. Password awal postgres berlaku saat
volume dibuat pertama kali. Simpan .env lokal dan gunakan rahasia berbeda di VM.

## Kontrak usulan untuk Nurmanaman dan Bayu

PostgreSQL menyimpan tabel di volume lokal masing-masing. Antar-container
gunakan host postgres, port 5432, database gatewise, user gatewise_reader
dan APP_PASSWORD dari environment. Port DB tidak dipublikasikan.
Trainer perlu menunggu sukses pipeline. Tambahkan di bawah service trainer:

```yaml
depends_on:
  pipeline:
    condition: service_completed_successfully
```

- X = month, day_of_week (Senin=1), scheduled_departure (HH:MM lokal),
  airline, origin_airport, destination_airport, distance (mil).
- y = dep_del15, bernilai 1 jika departure_delay >= 15 menit.
  Kolom delay mentah dan informasi aktual tidak disimpan.
- flight_date untuk split waktu, flight_number untuk identitas saja.
  Pisahkan Desember 2015 sebagai test. Jangan latih dari sampel.
- /predict memetakan carrier, origin, dest ke airline, origin_airport,
  destination_airport. Turunkan bulan dan hari dari date, gunakan time lokal.
  Karena input tidak memuat distance, sepakati lookup median jarak per rute
  dari train dan penanganan rute baru bersama tim ML.
- START_MONTH dan END_MONTH inklusif dalam 2015. Setiap run mengganti hanya
  rentang itu dalam satu transaksi. Bulan di luar rentang tetap ada.
  Baris identik dihapus. Konflik pada kunci penerbangan dengan nilai berbeda
  menggagalkan transaksi agar label tidak dipilih sembarang.
- CSV lokal memiliki kode numerik seperti 14747 di Oktober. Referensi airports
  hanya menyediakan IATA. Sebanyak 482.878 baris gugur pada join asal setelah
  filter pembatalan dan pengalihan. Oktober tidak terwakili. Jangan menebak
  pemetaan. Gunakan referensi ID bandara 2015 terverifikasi untuk memulihkannya.

## GitHub untuk ketua

Repo https://github.com/yas-melia/flight-delay-rights-advisor sudah ada.
Setiap orang clone repo yang sama, lalu buat branch masing-masing dari main.
Folder ml, llm, app, deploy, tests dan docs diisi oleh PIC terkait.
Jangan unggah .env, data, model, Learn-Journey atau laporan lokal.

1. Minta username empat anggota. Di Settings > Collaborators undang mereka
   dengan akses tulis dan cek penerimaan.
2. Untuk mengirim commit lokal Yasmin jalankan `git push -u origin feat/data-pipeline`.
   Buka Pull Request ke main, pilih Nurmanaman sebagai reviewer.
3. Setelah workflow pertama muncul, di Settings > Rules > Rulesets buat aturan
   aktif untuk main. Wajibkan PR, satu approval dan status pipeline-test
   hijau sebelum merge. Cek juga aturan CI tim saat Bayu menambah workflow.
4. Setelah merge, minta Alifa menguji clone baru. Bagikan sampel ke Nurmanaman
   secara terpisah. Untuk perubahan berikutnya cek git status dan git diff,
   lalu stage file spesifik dan commit dengan awalan feat:, fix: atau docs:.

CI menguji dua kali load fixture kecil dalam database pipeline_test.
Verifikasi dataset penuh dengan perintah di atas sebelum demo.

## Ekspor untuk anggota tim tanpa Docker

Setelah pipeline sukses, jalankan dari PowerShell di root repo:

```powershell
Get-Content -Raw pipeline/export_clean.py | docker compose run --rm --no-deps -T pipeline python -
```

Kirim reports/flights_clean.csv.gz dan reports/manifest.json melalui folder
privat tim jika diizinkan oleh ketentuan dataset. Jangan kirim .env.
Di Python, buka langsung file terkompresi dalam batch agar hemat memori:

```python
import pandas as pd

for batch in pd.read_csv("flights_clean.csv.gz", chunksize=100_000,
                         parse_dates=["flight_date"]):
    train = batch[batch.month < 12]
    test = batch[batch.month == 12]
    # Kumpulkan atau proses tiap bagian sesuai kebutuhan model.
```

Urutan baris tidak dijamin. Gunakan flight_date untuk pemisahan waktu.
