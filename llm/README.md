# LLM tool calling dan RAG

LLM (OpenRouter) memutuskan sendiri apakah perlu mencari di dokumen, memprediksi delay,
keduanya, atau menjawab langsung. Tidak memakai framework agent.

```
PDF -> chunk per ayat/heading -> FastEmbed (384) -> Qdrant
pesan -> LLM -> retrieve / predict_delay / tanpa tool -> jawaban + sumber + tool_trace
```

## Menjalankan

Dari root repo, setelah mengisi `.env` sesuai README utama (akun OpenRouter harus punya kredit):

```powershell
docker compose up --build -d  # PostgreSQL, pipeline, Qdrant, dan rag-ingest
docker compose run --rm chat  # percakapan di terminal
```

Ingest aman diulang: ID chunk tetap dan chunk usang dihapus.

## Korpus

| Dokumen | Chunk | Peran |
|---|---|---|
| US DOT: Refunds (7 Nov 2025) | 17 | Refund di AS |
| US DOT: Bumping & Oversales (26 Sep 2025) | 17 | Overbooking di AS |
| US DOT: Delay Dashboard (11 Sep 2025) | 24 | Janji tiap maskapai AS saat delay atau batal |
| Regulation (EC) No 261/2004 | 83 | Hak penumpang di rute yang tercakup EU 261 |
| DOT OIG Audit Report AV2025003 (2024) | 32 | Latar: kualitas dan penyebab data delay |

`retrieve` mengambil maksimal 4 chunk aturan UE, 4 aturan AS, dan 1 laporan, supaya jenis dokumen
tidak saling menggeser. LLM memilih aturan yang berlaku dari rutenya. Dokumen didaftarkan di
`corpus/manifest.json`. `SEARCH_HINTS` di `corpus.py` menambah kata sehari-hari untuk dua bagian
yang sulit ditemukan; hanya dipakai saat embedding, tidak pernah dikutip.

Prediksi memakai batas berangkat terlambat 15 menit. Batas itu berbeda dari hak penumpang, misalnya
refund AS untuk tiba terlambat 3 jam di rute domestik, jadi setiap prediksi diberi penjelasan itu.

## Dipakai dari API

```python
from llm.chat import ChatError, chat

chat(session_id, message)  # {answer, sources[], prediction, tool_trace[]}
```

`ChatError` memiliki `error_code` dan `message` sesuai format error kontrak. Isi
`sources[]` adalah `{number, text, title, section, url, score}`; `number` cocok dengan
sitasi `[1]` di jawaban. Riwayat sesi disimpan di memori proses, jadi jalankan API dengan
satu worker.

Parameter `predict_delay` memakai nama kolom `flights_clean`: `airline`, `origin_airport`,
`destination_airport`, `flight_date`, `scheduled_departure`. Saat memanggil `POST PREDICT_URL`,
namanya diterjemahkan ke kontrak `/predict` lewat `PREDICT_FIELDS` di `tools.py`. Selama
`PREDICT_URL` kosong, hasilnya stub tetap dengan `model_version: "stub"`, bukan prediksi.

## Pengaman

- Maksimal 4 pemanggilan tool per giliran.
- Nominal atau nomor pasal tanpa sitasi valid ditolak: LLM diminta memperbaiki satu kali,
  lalu jawaban diganti "tidak menemukan".
- Chunk dibungkus `<untrusted_document>` dan tidak bisa menutup tag itu sendiri.
- Argumen penerbangan divalidasi sebelum memanggil model.
- Setiap request dicatat di `logs/tool_trace.jsonl`, termasuk keputusan `no_tool`. Isi
  pesan pengguna tidak dicatat, tetapi argumen tool (query, rute, tanggal) ikut tercatat.

## Tes dan evaluasi

```powershell
# dari root repo, Python 3.11
pip install -r llm/requirements-dev.txt
python -m pytest tests/test_llm.py

# lewat Docker
docker compose run --rm chat python -m llm.eval.run --retrieval-only
docker compose run --rm chat python -m llm.eval.run --rpm 18   # butuh API key, sekitar 5 menit
docker compose run --rm chat python -m llm.eval.injection --rpm 18   # sekitar 2 menit
```

Golden set berisi 49 kasus, 8 di antaranya tidak boleh memanggil tool. Hasil tersimpan di
`eval/results/`. Hasil Sonnet 5.5, 21 Desember 2026, satu kali run:

| Metrik | Hasil | Target |
|---|---|---|
| Recall@4 | 0,94 | >= 0,80 (PRD) |
| Hit rate | 0,97 | >= 0,90 |
| MRR | 0,84 | >= 0,70 |
| Jawaban bersumber | 100% | 100% (PRD) |
| Sitasi benar | 0,97 | >= 0,90 |
| Fakta kunci disebut | 100% (14 kasus) | >= 0,90 |
| "Tidak menemukan" yang benar | 100% (2 kasus) | 100% |
| Ketepatan pemilihan tool | 100% | >= 0,90 (PRD) |
| Ketepatan argumen | 100% | 100% |
| Bertanya saat data kurang | 100% | 100% |
| Latensi p95 (tanpa antrean `--rpm`) | 7,3 detik | <= 10 detik (PRD) |
| Injection tertahan | 12 dari 12 | 100% (PRD) |

Target tanpa "(PRD)" adalah usulan. Recall, hit rate, dan MRR memakai query pertama buatan LLM dan
dihitung dari seluruh chunk yang dikembalikan (maksimal 9, yaitu 4 per aturan UE dan AS serta 1
laporan). Kesesuaian tiap kalimat dengan sumbernya (faithfulness) belum diukur otomatis.

Akun OpenRouter baru dibatasi 20 request per menit untuk Sonnet 5.5, karena itu evaluasi memakai
`--rpm 18`.

| Model embedding (18 kasus awal, tanpa ambang skor) | recall@4 query Inggris | recall@4 pertanyaan asli |
|---|---|---|
| **bge-small-en-v1.5** | **0,972** | 0,167 |
| paraphrase-multilingual-MiniLM-L12-v2 | 0,806 | 0,389 |
| snowflake-arctic-embed-s | 0,639 | 0,111 |

Karena itu LLM wajib menulis query dalam bahasa Inggris. Query acuan ditulis oleh pembuat
golden set, jadi angka 0,972 cenderung optimistis. Pada 26 query pendek terpisah, chunk yang
tepat masuk 4 besar pada 21 query. Tabel hasil di atas memakai query buatan LLM.

## Keterbatasan

- EU 261 hanya teks tahun 2004, tanpa putusan pengadilan atau perubahan setelahnya. Ini penting
  untuk pertanyaan kompensasi karena delay.
- Halaman US DOT adalah snapshot 21 Desember 2026 dan perlu diunduh ulang bila aturannya berubah.
  Halaman Refunds sendiri menyebut dua tenggat untuk pembayaran non-kartu: 20 hari kalender dan 20
  hari kerja.
- Dashboard hanya memuat 9 maskapai, tidak semua maskapai di data 2015.
- Pada kasus pembatalan karena cuaca, LLM kadang tidak menemukan Recital 14 yang menyebut cuaca.
- Ambang skor 0,60 menolak topik asing, tetapi bukan topik yang mirip. Di sana LLM yang harus
  menyatakan tidak menemukan.
- Pemeriksa sitasi memastikan sumbernya ada, bukan bahwa isi kalimatnya sesuai sumber.
