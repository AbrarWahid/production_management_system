# Fase 9 · Checkpoint 11E — Konkurensi Alokasi Nomor RFQ (E2)

## 1. Executive summary

Dua customer berbeda, atau customer dan public RFQ, kini dapat membuat Inquiry bersamaan tanpa konflik nomor RFQ. Keduanya berhasil dengan nomor berbeda dan tanpa HTTP 500. Format (`RFQyy.####`), aturan urutan, dan perilaku setelah penghapusan tidak berubah. Lampiran dari request yang gagal dihapus.

Mekanisme yang dipakai: unique index `inquiries_document_number_unique` yang sudah ada menjadi arbiter. Insert yang kalah dibatalkan di savepoint-nya, lalu nomor dibaca ulang dan dicoba lagi (maksimal 5 percobaan). Tidak ada migration, sequence, advisory lock, tabel counter, atau perubahan format.

Bukti:
- Feature test **7/7** (kode lama 3/7).
- Harness PostgreSQL **9/9** (kode lama 2/9, mereproduksi E2a/E2b 11A).
- Audit residual 11A: E2a dan E2b tidak lagi direproduksi.

## 2. Root cause E2

`Inquiry::generateDocumentNumber()` membaca baris RFQ terakhir per prefix tahun (`order by id desc limit 1 for update`) lalu menambah 1. Lock ini tidak menyerialkan alokasi:

- **Belum ada baris dengan prefix tahun berjalan:** tidak ada yang dikunci, sehingga dua request menghitung `0001` (E2a).
- **Ada baris:** request penunggu, setelah lock dilepas, memperoleh kembali **baris lama yang sama** (semantik `LIMIT … FOR UPDATE` di READ COMMITTED), sehingga menghitung nomor yang sama (E2b).
- **Lock customer 10F hanya per customer.** Customer berbeda dan public RFQ (tanpa lock customer) tidak saling mengantre.

Insert yang kalah gagal `23505` → HTTP 500. Lampiran sudah tersimpan dan tertinggal.

## 3. Inventaris generator & caller

| Jalur | Nomor RFQ | Transaksi sebelum 11E |
|---|---|---|
| `InquiryController::store` (customer) | hook `Inquiry::creating` → `generateDocumentNumber()` | transaksi + lock customer `FOR UPDATE` (10F); lampiran disimpan di dalam transaksi |
| `PublicInquiryController::store` (tamu; membuat/memakai akun lalu login) | hook yang sama | akun dibuat dan login di luar transaksi; lampiran disimpan sebelum transaksi; transaksi hanya untuk insert |
| `E2EBaselineSeeder` / `E2EDpScenarioSeeder` | mengisi `document_number` eksplisit (hook tidak menghasilkan nomor) | SQLite e2e/testing saja |
| `InquiryController::update`, `DpbInquiryController` | tidak mengubah `document_number` | — |

Namespace RFQ dipakai bersama oleh kedua jalur controller. Constraint `UNIQUE (document_number)` berlaku global (katalog development, read-only). Generator dokumen lain (Quotation, Job Sheet, DO, Invoice, PO Vendor) tidak disentuh.

## 4. Desain alokasi nomor

**Opsi yang dievaluasi:**

| Opsi | Alasan dipilih / ditolak |
|---|---|
| `FOR UPDATE` pada baris RFQ terakhir saja | ditolak; terbukti tidak cukup (11A) |
| Lock baris stabil yang sudah ada | tidak ada baris stabil bersama di schema (tidak ada tabel counter). Memakai baris tabel lain akan semu dan rapuh |
| `LOCK TABLE inquiries` | memblokir juga update feasibility/edit/hapus; PostgreSQL-only |
| `pg_advisory_xact_lock` per namespace | secara praktis lock global namespace RFQ; menurut batas checkpoint perlu persetujuan; tanpa padanan SQLite |
| Sequence / tabel counter | memerlukan migration |
| **Arbitrase unique index + retry terbatas pada savepoint** | **dipilih**: tanpa schema, tanpa advisory lock, format & aturan tetap, berjalan di PostgreSQL dan SQLite |

**Implementasi** — `Inquiry::createWithDocumentNumber(callable $create)`:

1. Setiap percobaan dijalankan dalam `DB::transaction`. Di dalam transaksi luar (jalur customer) ini menjadi **savepoint**; di jalur public menjadi transaksi sendiri.
2. Di dalamnya, insert memicu hook `creating` yang **tidak diubah**. Hook membaca nomor terakhir dan menghitung `+1`.
3. Bila insert gagal **hanya** karena nomor itu sudah dipakai, savepoint di-rollback dan percobaan berikutnya membaca nomor terbaru. Deteksinya: PostgreSQL `23505` dengan pesan memuat `"inquiries_document_number_unique"`, atau SQLite `23000` `UNIQUE constraint failed: inquiries.document_number`.
4. Error lain tidak dicoba ulang. Setelah 5 percobaan, `23505` asli dilempar.

**Mengapa aman:** PostgreSQL membuat insert kedua dengan nomor sama **menunggu** transaksi pertama selesai (edge `transactionid` pada insert, terbukti di A2). Insert itu baru gagal setelah pemenang commit. Karena itu setiap percobaan yang gagal berarti satu RFQ lain sudah commit, dan pembacaan berikutnya pasti melihatnya.

Seluruh proses (lock unik → baca → hitung → insert → commit) dilindungi oleh constraint yang sudah ada. Nomor akhir adalah urutan commit. Batas 5 percobaan hanya habis bila ≥ 5 RFQ lain commit di sela satu request.

**Perilaku setelah penghapusan:** tidak berubah. Urutan tetap "baris terakhir (id terbesar) + 1", sehingga menghapus RFQ **terakhir** membebaskan nomornya untuk request berikut, sedangkan menghapus RFQ lama tidak (diuji, test M).

## 5. Kompatibilitas PostgreSQL & SQLite

- **PostgreSQL:** savepoint per percobaan. Lock baris terakhir yang diambil di dalam savepoint ikut dilepas saat rollback. Transaksi luar (lock customer 10F) tetap utuh. READ COMMITTED membuat percobaan berikutnya melihat commit terbaru.
- **SQLite (PHPUnit/E2E):** savepoint didukung. Kode error unik `23000`/19 dikenali. Konflik nyata tidak terjadi karena satu koneksi; jalur retry diuji dengan pelanggaran unik yang disimulasikan pada hook `creating` (feature test C/D/I).

## 6. Urutan lock

| Jalur | Urutan |
|---|---|
| Customer | `users(C) FOR UPDATE` (10F) → [lampiran] → savepoint: `inquiries(baris terakhir) FOR UPDATE` → insert (dapat menunggu entri unik transaksi lain) → rollback savepoint & ulang bila kalah |
| Public | [akun/login, lampiran] → transaksi: `inquiries(baris terakhir) FOR UPDATE` → insert → ulang bila kalah |

Tidak ada siklus: jalur lain yang mengunci baris Inquiry (feasibility, Quotation DPB, R2) tidak menunggu `users`, dan retry tidak memegang lock baru sebelum lock lamanya dilepas. Harness: tanpa `40P01`.

## 7. Keamanan lampiran

- **Customer:** path lampiran dicatat. Bila transaksi gagal karena exception apa pun (termasuk retry habis), **hanya** file request itu yang dihapus, lalu exception dilempar ulang.
- **Public:** sama, untuk lampiran yang disimpan sebelum insert.
- **Tetap aman:** lampiran request sukses, lampiran historis, dan file milik request lain tidak dihapus (diuji dengan `historis.pdf`).
- **Residual:** bila proses PHP mati sebelum cleanup, file baru dapat tertinggal. Pada public RFQ yang gagal, akun yang baru dibuat dan sesi login tetap ada (perilaku existing; tidak diubah).

## 8. Feature tests — `tests/Feature/RfqNumberAllocationTest.php`

**7/7, 53 asersi** (SQLite in-memory, `Storage::fake`).

| Test | Isi |
|---|---|
| A, B, E, H | Customer normal; satu customer beberapa Inquiry; customer lain di namespace yang sama → `0001/0002/0003`, format `RFQyy.####`; semua lampiran dirujuk |
| C | Nomor hilang ke pesaing dua kali → percobaan ke-3 berhasil, satu Inquiry, lampiran tetap |
| D | Public RFQ tetap jalan (akun, login, Inquiry `pending`, lampiran), berbagi namespace dan retry |
| I, J, L | Retry habis (5) → `QueryException` terlihat; tanpa Inquiry; hanya lampiran baru yang dihapus (customer & public); `historis.pdf` tetap |
| K | Error lain (`NOT NULL`) tidak dicoba ulang (1 percobaan), terlihat, lampiran dibersihkan |
| F, G | Tamu → login; staf → 403; validasi customer & public tidak berubah |
| M | Hapus RFQ terakhir → nomornya dipakai lagi; hapus RFQ lama → tidak (seperti sebelumnya) |

**Kode lama: 3/7.** Retry customer dan public gagal dengan HTTP 500; lampiran tertinggal saat error.

## 9. Konkurensi PostgreSQL deterministik — `tests/Concurrency/pgsql/rfq-number-race.php`

Lingkungan uji:
- Request HTTP sungguhan, masing-masing di proses dan koneksi terpisah (`residual-audit-worker.php`, kini juga mendukung request tamu untuk public RFQ).
- `production_management_test` PostgreSQL 18.7 privat dengan FK identik development (11 `RESTRICT` setelah 7C/8E/9B, dari schema test tanpa migrator).
- Lampiran ke direktori sekali pakai.
- Lock wait dibuktikan dengan edge `pg_stat_activity` + `pg_blocking_pids`, tanpa `sleep`.
- Jumlah percobaan per request dihitung dari query baca RFQ yang memulai setiap percobaan.

| Skenario | Bukti tunggu | Hasil |
|---|---|---|
| A (= E2b 11A) — 2 customer, RFQ sudah ada | request kedua menunggu baris yang dikunci request pertama | keduanya 302; `0001` (seed), `0002`, `0003`; request kedua 2 percobaan; tanpa file tak dirujuk |
| A2 — 2 customer, belum ada RFQ tahun ini | insert kedua menunggu entri unik insert pertama | keduanya 302; `0001`, `0002`; request kedua 2 percobaan |
| E (= E2a 11A) — request pertama dijeda setelah baca, kedua selesai lebih dulu | — | keduanya 302; pertama kehilangan `0001`, retry → `0002` |
| B — customer yang sama | request kedua menunggu lock `users` (10F) | keduanya 302; nomor berbeda; 1 percobaan (tanpa retry) |
| C — public RFQ + customer | public menunggu baris yang dikunci customer | keduanya 302; 3 nomor unik; pemilik benar (seed, customer, akun publik baru) |
| D1 — trigger `23514` (customer) | — | 500 SQLSTATE asli; 1 percobaan; tanpa Inquiry; lampiran baru dihapus; historis tetap |
| D2 — trigger `23505` nomor RFQ terus-menerus | — | 5 percobaan lalu 500 `23505`; tanpa Inquiry; lampiran dihapus |
| D3 — trigger `23514` (public) | — | 500; tanpa Inquiry; lampiran dihapus |
| Z | tanpa `40P01`, tanpa Inquiry yatim, trigger uji terhapus | |

**Kode baru 9/9** (`pgsql-rfq-number-race.json`).

**Kode lama 2/9** (`pgsql-rfq-number-race-old-code.json`):
- A, A2, C, E: HTTP 500 `23505` dan lampiran yatim.
- D1–D3: lampiran yatim.
- Hanya B dan Z lulus.

## 10. Regression

| Suite | Hasil |
|---|---|
| Feature test baru | 7/7 |
| Laravel penuh | 476/476, 3.832 asersi (setelah import tak terpakai dihapus, test Inquiry diulang: 17/17) |
| PostgreSQL concurrency / precision / integration | 21/21 · 48/48 · 16/16 |
| Inquiry 10F / Quotation 10C / Approval 10B / Job Sheet 10D / DO 8C / Delete 8B | 3/3 · 8/8 · 8/8 · 8/8 · 10/10 · 19/19 |
| Feasibility 10E / Quotation edit 11B / Invoice payment 11C / PO conflict 11D | 5/5 · 5/5 · 8/8 · 6/6 |
| Upstream RESTRICT 9A / Migration verification 9B | 29/29 · 36/36 |
| Audit residual 11A | E1, E2a, E2b, E4, E5, E7 **tidak lagi direproduksi**; E3, E6 tetap (di luar cakupan) |
| Build | lulus |
| Playwright smoke / print / quality | 55/55 · 5/5 · 431/431 (termasuk Inquiry customer & dialog RFQ publik) |
| Playwright mutation | 26/26 |

Suite PostgreSQL dijalankan berurutan pada salinan aplikasi dan instance sekali pakai. Template cetak, `app/Support/Legacy*`, controller Finance, dan migration tidak berubah (`git diff` kosong). Print 5/5 terhadap baseline 0 piksel. Ringkasan: `evidence/phase-9/11e-regression.json`.

## 11. Verifikasi development

Hanya `php tests/Preflight/upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data identik dengan snapshot.

Query read-only: `UNIQUE (document_number)` ada; 0 Inquiry, 0 nomor duplikat. Tidak ada request tulis.

## 12. Risiko residual

- Retry terbatas 5. Bila lebih dari 5 RFQ lain commit di sela satu request (kontensi sangat tinggi), request itu tetap gagal `23505` → 500 (terlihat, tanpa data parsial, lampiran dibersihkan).
- Nomor mengikuti urutan commit, bukan urutan klik. Celah nomor tidak timbul dari retry (insert yang gagal tidak memakai nomor).
- Pemakaian ulang nomor RFQ terakhir setelah penghapusan tetap seperti sebelumnya (keputusan bisnis 11A P7).
- Public RFQ yang gagal tetap meninggalkan akun dan sesi login yang baru dibuat (11A P5).
- File baru dapat tertinggal bila proses PHP mati sebelum cleanup.
- Alternatif pessimistic, yaitu advisory lock per namespace atau tabel counter, memerlukan persetujuan atau migration dan tidak diterapkan.

## 13. Status E3 dan E6

- **E3** (nomor Quotation DPB bentrok antar Inquiry): belum diperbaiki; audit residual masih mereproduksinya. Generator Quotation, Job Sheet, DO, dan Invoice memakai pola serupa (11A P2).
- **E6** (feasibility berubah setelah PO → Job Sheet `execution_type` tidak valid): belum diperbaiki; memerlukan keputusan bisnis (11A §5).

## 14. Status production

Tidak diakses. Tidak ada migration, rollback, push, atau deploy.

## 15. Commit lokal

Commit "fix(inquiry): retry RFQ numbers lost to concurrent customers (CP11E)" (basis `31b3c6b`). Hash dicatat di laporan akhir.
