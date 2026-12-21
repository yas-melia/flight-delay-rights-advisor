# Serah terima data Gatewise

## Nurmanaman

Gunakan reports/sample_1000.csv untuk mengecek loader. File ini dibuat dari
beberapa batch acak dengan seed 42. Distribusinya tidak mewakili populasi.
Untuk eksperimen gunakan PostgreSQL dengan akun gatewise_reader.

```sql
SELECT month, day_of_week, scheduled_departure, airline, origin_airport,
       destination_airport, distance, dep_del15
FROM flights_clean
WHERE flight_date >= DATE '2015-01-01' AND flight_date < DATE '2015-12-01';
```

Untuk test, ambil 1 sampai 31 Desember 2015. Konfirmasikan nama label dep_del15
dan cara mendapatkan distance di /predict sebelum mengunci kontrak.

## Bayu dan Alifa

Gunakan satu docker-compose.yml di root. Pertahankan nama postgres dan pipeline,
healthcheck, volume pgdata dan dependensi trainer dari README. Jangan masukkan
password admin ke API. Sediakan DB dan kredensial MLflow terpisah.
Uji juga clone tanpa CSV lokal karena unduhan Kaggle dapat meminta autentikasi.
Catat hasil docker compose ps -a, log pipeline, jumlah dua kali load dan status CI.

## Catatan demo Yasmin

1. Tunjukkan tiga sumber CSV dan jumlah baris pada manifest.
2. Jelaskan penyaringan penerbangan batal, dialihkan dan kode bandara tak dikenal.
   Contoh kode asal 14747 di Oktober tidak ditemukan pada referensi IATA.
3. Tunjukkan ambang 15 menit. Delay 14 menghasilkan 0 dan delay 15 menghasilkan 1.
   Nilai delay asli hanya dipakai untuk membuat label.
4. Perlihatkan tabel per bulan dan dua hasil count. Jelaskan bahwa satu transaksi
   mengganti periode terpilih sehingga pengulangan tidak menambah baris.
5. Teruskan ke demo MLflow, prediksi, RAG dan uji injection oleh tim.
   Sebutkan keterbatasan cakupan Oktober saat membahas kelemahan model.
