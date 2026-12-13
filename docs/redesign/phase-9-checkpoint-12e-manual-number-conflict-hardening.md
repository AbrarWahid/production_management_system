# Fase 9 · Checkpoint 12E — Konflik Nomor Manual PO Vendor & Edit Nomor Quotation

## 1. Executive summary

Risiko 12A D dan E **terbukti** pada PostgreSQL terisolasi lewat request HTTP sungguhan. Nomor yang lolos validasi `unique` lalu diambil request lain sebelum ditulis menghasilkan HTTP 500 `23505` pada tiga jalur:

- PO Vendor create;
- PO Vendor update;
- edit nomor Quotation DPB.

Sekarang konflik itu menjadi **error validasi yang sama dengan aturan `unique` normal** ("The po number / quotation number has already been taken."), dengan redirect ke form dan input tetap terisi. Nomor tidak diubah otomatis dan tidak di-retry.

Pemetaan hanya berlaku untuk constraint nomor yang tepat. Error lain, termasuk `23505` dari constraint lain, tetap terlihat.

Bukti:
- Harness **7/7** (kode lama 4/7).
- Feature test **6/6** (kode lama 3/6).

Tidak ada migration, perubahan schema, format, workflow, Finance, atau UI.

## 2. Root cause

Ketiga endpoint memvalidasi `unique` **sebelum** menulis:

| Endpoint | Pola lama |
|---|---|
| `LogistikOutboundPoController::store` | validasi lalu transaksi (lock Job Sheet → insert PO Vendor → Job Sheet `in_progress`) |
| `LogistikOutboundPoController::update` | validasi lalu `update()` langsung, tanpa transaksi/lock |
| `DpbQuotationController::update` | validasi lalu transaksi 11B (lock Quotation) |

Validasi tidak melihat insert/update pesaing yang belum commit, dan lock yang ada bersifat per dokumen. Akibatnya request yang kalah gagal di unique index (`23505`) dan menghasilkan 500.

## 3. Nama constraint

Diambil dari katalog development (read-only):
- `outbound_pos_po_number_unique UNIQUE (po_number)`
- `quotations_quotation_number_unique UNIQUE (quotation_number)`

Keduanya ada, sehingga tidak ada blocker dan tidak perlu migration.

## 4. Reproduksi kode lama — `tests/Concurrency/pgsql/manual-number-race.php`

Lingkungan uji: request HTTP sungguhan di proses dan koneksi terpisah, PostgreSQL 18.7 privat dengan 11 FK `RESTRICT`. Lock wait dibuktikan via `pg_stat_activity` + `pg_blocking_pids`.

| Skenario | Interleaving | Kode lama | Kode baru |
|---|---|---|---|
| A — PO Vendor create, 2 Job Sheet, nomor sama | request 1 dijeda setelah insert; request 2 **menunggu** entri unik (`transactionid` pada `insert into "outbound_pos"`) | request 2: **500 `23505` outbound_pos_po_number_unique** | request 2: 302 ke form, error `po_number`; Job Sheet 2 tetap `pending`, tanpa PO Vendor; tepat 1 PO bernomor itu |
| B — PO Vendor update, 2 PO, nomor sama | request 1 dijeda setelah query validasinya; request 2 commit nomor itu (update tanpa transaksi, jadi tidak ada tunggu lock) | request 1: **500 `23505`** | request 1: error validasi; PO-nya tidak berubah |
| C — edit Quotation, 2 Quotation pending/rejected, nomor sama | request 1 dijeda setelah UPDATE; request 2 **menunggu** (`transactionid` pada `update "quotations"`) | request 2: **500 `23505` quotations_quotation_number_unique** | request 2: error `quotation_number`; Quotation 2 (produk, total, status) tidak berubah |
| D1/D2 — trigger `23505` constraint lain (`cp12e_other_unique`) pada outbound_pos / quotations | — | 500 | **tetap 500** dengan SQLSTATE dan constraint asli, tanpa error validasi palsu |
| K — Quotation approved | — | ditolak (11B) | ditolak (11B) |
| Z | tanpa `40P01`; trigger uji terhapus | | |

**Kode lama 4/7, kode baru 7/7.** Evidence: `pgsql-manual-number-race.json`, `pgsql-manual-number-race-old-code.json`.

## 5. Perubahan per endpoint

Helper baru `App\Support\ManualNumberConflict::guard()` menjalankan operasi tulis. Bila gagal **hanya** karena constraint nomor yang diberikan (memakai `DocumentNumberRetry::isConflict` dari 12D: PG `23505` + nama constraint, atau SQLite `23000` + `tabel.kolom`), helper menjalankan ulang **aturan `unique` milik request itu sendiri**. PostgreSQL baru melapor `23505` setelah pemenang commit, sehingga validator menghasilkan `ValidationException` yang identik dengan validasi normal: pesan, redirect `back()`, dan input lama. Selain itu, exception asli dilempar ulang.

| Endpoint | Yang dibungkus | Aturan yang diulang |
|---|---|---|
| PO Vendor store | seluruh transaksi existing (lock Job Sheet, guard, insert, status Job Sheet). Rollback berarti Job Sheet tidak berubah | `unique:outbound_pos,po_number` |
| PO Vendor update | `update()` existing (tanpa transaksi, seperti sebelumnya) | `unique:outbound_pos,po_number,{id}` |
| Quotation DPB update | `guardTotalOverflow` + transaksi 11B (lock baris, status/PO guard, update). Pemetaan dilakukan **setelah** transaksi rollback | `unique:quotations,quotation_number,{id}` |

- **Penangkapan variabel:** closure biasa dipakai (bukan `fn`), agar `$error`/`$result` tetap tertangkap by reference. Ini kesalahan yang sama yang pernah terjadi di 11B.
- **Yang tidak berubah:** urutan validasi, otorisasi, guard status, nominal (11D), dan verifikasi produk/total. Validasi `unique` normal tetap berjalan lebih dulu.

## 6. Feature tests — `tests/Feature/ManualNumberConflictTest.php`

**6/6, 34 asersi** (SQLite).

Konflik disimulasikan dengan pesaing yang commit tepat setelah query validasi `unique` request itu, lewat `DB::listen` di luar transaksi request.

| Test | Isi |
|---|---|
| A, B, E | create/update PO Vendor dan edit Quotation normal (status Job Sheet `in_progress`, total 750,00) |
| C, H, I | create PO Vendor dengan nomor yang diambil setelah validasi → error `po_number`, input tetap, Job Sheet tidak berubah, 0 PO untuk Job Sheet itu |
| D, H, I | update PO Vendor → error validasi, baris PO identik |
| F, H, I | edit Quotation → error `quotation_number`, kembali ke form edit, baris Quotation identik |
| G | pelanggaran unik lain (`outbound_pos.job_sheet_id`, `quotations.inquiry_id`) tidak dipetakan dan tetap terlihat; tanpa perubahan |
| K, L | Quotation approved immutable (11B); Ketua Logistik / Finance / Ketua DPB → 403; validasi `unique` normal tetap lebih dulu |

**Kode lama: 3/6.** C dan F menghasilkan 500; D tidak menghasilkan error validasi.

J (file request) tidak berlaku: ketiga endpoint tidak menerima file.

## 7. Bukti konkurensi PostgreSQL

Lihat §4. Spesifikasi checkpoint (dua request lolos validasi → satu commit → yang lain kena unique → error validasi, tanpa 500, tanpa perubahan parsial) terpenuhi:
- A dan C: dengan edge lock.
- B: dengan jeda setelah validasi, karena update PO Vendor memang tanpa transaksi.

## 8. Lifecycle file

Tidak ada upload pada PO Vendor (create/update) maupun edit Quotation, sehingga tidak ada file yang dapat tertinggal.

## 9. Regression

| Suite | Hasil |
|---|---|
| Feature test baru | 6/6 |
| Laravel penuh | 515/515, 4.237 asersi |
| PG concurrency / precision / integration | 21/21 · 48/48 · 16/16 |
| Vendor/upstream RESTRICT (delete-race 8B, 9A, 9B) | 19/19 · 29/29 · 36/36 |
| Quotation 10C / 11B / 11F / approval 10B | 8/8 · 5/5 · 7/7 · 8/8 |
| PO conflict + amount 11D / DocumentNumberRetry 12D | 6/6 · 13/13 |
| Job Sheet 10D / DO 8C / feasibility 10E, 11H / Inquiry 10F, 12C / RFQ 11E / invoice payment 11C | semua lulus |
| Audit residual 11A | E1–E7 tidak direproduksi |
| Playwright smoke / print / quality / mutation | 57/57 · 5/5 · 448/448 · 26/26 |
| Build / visual | tanpa perubahan frontend; visual tidak dijalankan |

Ringkasan ada di `evidence/phase-9/12e-regression.json`.

## 10. Verifikasi development

`upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data identik. Tidak ada request tulis ke development.

## 11. Risiko residual

- **`LogistikOutboundPoController::update` tetap tanpa transaksi/lock dan tanpa guard status** (perilaku lama). PO Vendor yang sudah `completed` masih dapat diedit nomor/nominalnya, dan dua edit pada PO yang sama bersifat *last write wins*. Ini lebih luas dari konflik nomor dan memerlukan keputusan workflow, sehingga **tidak diubah** dan dicatat untuk checkpoint terpisah.
- Retry/serialisasi tidak berlaku untuk nomor manual, sesuai prinsip checkpoint: pengguna memilih nomor lain.
- `forwarding_instructions` DO (12D) dan unique relasi 1:1 (12G) tetap terbuka.

## 12. Status production

Tidak diakses. Tidak ada migration, push, atau deploy. Status tetap **NO-GO** (12A/12B).

## 13. Commit lokal

Commit "fix: map concurrent vendor PO and quotation number conflicts to validation errors (CP12E)" (basis `24ed0da`).
