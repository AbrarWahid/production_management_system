# Fase 9 · Checkpoint 8D — Desain & Verifikasi Terisolasi RESTRICT Dokumen Finance & Operasional

Tidak ada migration, schema development, kode aplikasi, Finance, atau data yang diubah. Verifikasi: `tests/Concurrency/pgsql/finance-restrict-verify.php` (hanya `production_management_test`) → `evidence/phase-9/pgsql-finance-restrict-verify.json`, **20/20**.

## 1. Executive summary
Mengubah empat FK (`receipts.invoice_id`, `invoices.job_sheet_id`, `outbound_pos.job_sheet_id`, `delivery_orders.job_sheet_id`) dari CASCADE ke RESTRICT terbukti di PostgreSQL terisolasi: invoice berkuitansi dan Job Sheet yang memiliki invoice / PO Vendor / DO **tidak dapat dihapus** (SQLSTATE **23001**) lewat SQL maupun Eloquent; penghapusan hulu (PO customer, akun customer) yang rantainya berdokumen ikut ditolak; dokumen anak, invoice tanpa kuitansi, dan Job Sheet pending tanpa dokumen tetap dapat dihapus; insert/update normal tidak terdampak; seluruh harness concurrency/race/precision lulus dengan RESTRICT ter-commit; rollback mengembalikan katalog persis. **Rekomendasi: GO untuk checkpoint implementasi migration (test DB dulu)**, dengan dua penyesuaian harness yang dicatat di §9.

## 2. Inventaris FK (katalog; development = test)
| Constraint | Child → Parent | ON DELETE | ON UPDATE | MATCH | Deferrable | Validated | NOT NULL | Index pendukung | Orphan | Baris anak (dev) |
|---|---|---|---|---|---|---|---|---|---|---|
| `receipts_invoice_id_foreign` | receipts.invoice_id → invoices.id | CASCADE | NO ACTION | SIMPLE | tidak | ya | ya | `receipts_invoice_id_unique` | 0 | 0 |
| `invoices_job_sheet_id_foreign` | invoices.job_sheet_id → job_sheets.id | CASCADE | NO ACTION | SIMPLE | tidak | ya | ya | `invoices_job_sheet_id_unique` | 0 | 0 |
| `outbound_pos_job_sheet_id_foreign` | outbound_pos.job_sheet_id → job_sheets.id | CASCADE | NO ACTION | SIMPLE | tidak | ya | ya | **tidak ada** | 0 | 0 |
| `delivery_orders_job_sheet_id_foreign` | delivery_orders.job_sheet_id → job_sheets.id | CASCADE | NO ACTION | SIMPLE | tidak | ya | ya | **tidak ada** | 0 | 0 |
Development: 0 job_sheets/invoices/receipts/PO Vendor/DO. Test DB: fixture (1 Job Sheet, 1 DO).

## 3. Audit workflow
Tidak ada proses aplikasi yang menghapus induk bersama anaknya: tidak ada endpoint hapus invoice, kuitansi, PO Vendor, atau DO; `DpbJobSheetController::destroy` (CP8B) hanya menghapus Job Sheet pending **tanpa** dokumen; Quotation destroy hanya tanpa PO; Inquiry/akun dijaga R2/R4. Pembuatan invoice, kuitansi, PO Vendor, DO, pembayaran vendor, transisi PPC, penolakan/pembatalan hanya insert/update — tidak terpengaruh ON DELETE. Koreksi dokumen tidak memiliki jalur hapus di aplikasi (tetap keputusan bisnis, CP8A F7). Yang **bergantung pada CASCADE** hanya skrip uji: `cascade-audit.php` (sengaja memperlihatkan cascade) dan skenario G `vendor-restrict.php` (hapus Job Sheet berdokumen) — perlu disesuaikan bila test DB kelak dimigrasi. `fixture()` memakai `TRUNCATE … CASCADE` (tidak terpengaruh ON DELETE). SQLite (PHPUnit/E2E) tetap CASCADE.

## 4. Matriks pengujian PostgreSQL
Fase A — satu transaksi yang di-rollback, savepoint per skenario; rantai: Job Sheet completed/outhouse + PO Vendor completed & paid + DO + invoice paid + kuitansi.
| # | Skenario | Hasil |
|---|---|---|
| 1 / 1b | hapus invoice berkuitansi (SQL / Eloquent) | **23001**, tidak ada yang terhapus |
| 2 / 3 / 4 | hapus Job Sheet yang hanya punya invoice / PO Vendor / DO | **23001** |
| 5 / 5b | hapus Job Sheet completed dengan semua dokumen paid (SQL / Eloquent) | **23001** |
| 6 / 6b | hapus PO customer / akun customer (rantai berdokumen) | **23001** (CASCADE hulu terhenti di Job Sheet) |
| 7 / 8 | hapus kuitansi saja; invoice tanpa kuitansi | diizinkan |
| 9 | Job Sheet pending tanpa dokumen | diizinkan |
| 10 | insert invoice/kuitansi/PO Vendor/DO + update status | normal |
| 11 | update FK anak ke Job Sheet tidak ada | 23503 (tidak berubah) |
| 12 / 13 | controller destroy: Job Sheet completed / pending tanpa dokumen | pesan aplikasi CP8B / terhapus |
| A12 | rollback | 4 FK kembali CASCADE, data identik |
Fase B — DDL RESTRICT di-commit sementara di test DB, koneksi paralel nyata:
| # | Skenario | Hasil |
|---|---|---|
| B1 | insert invoice ditahan; DELETE Job Sheet paralel | menunggu lock lalu **23001**; invoice & Job Sheet tetap (CASCADE akan menghapus keduanya) |
| B2 | DELETE Job Sheet (tanpa dokumen) ditahan; request DO nyata | menunggu lalu "Job Sheet sudah tidak tersedia." (tanpa 500) |
| B3 | DELETE invoice (tanpa kuitansi) ditahan; insert kuitansi | menunggu lalu 23503, tanpa yatim (sama seperti CASCADE) |
| B4 | harness concurrency / delete race 8B / DO race 8C / precision dengan RESTRICT | 21/21 · 19/19 · 10/10 · 48/48 |
| B5 | CASCADE dipulihkan | seluruh katalog FK identik baseline |

## 5. Dampak RESTRICT
Satu-satunya perubahan perilaku: `DELETE` induk yang masih memiliki anak gagal 23001 alih-alih menghapus berantai. Tidak ada perubahan pada insert/update, SQLSTATE lain, atau respons aplikasi normal (aplikasi tidak pernah menghapus induk berdokumen).

## 6. Analisis concurrency
- ON DELETE tidak memengaruhi insert/update anak; pemeriksaan FK insert tetap mengambil key-share pada induk.
- Pemeriksaan RESTRICT saat hapus induk memindai tabel anak dan mengunci baris anak (key-share). Tanpa index pada `outbound_pos.job_sheet_id` dan `delivery_orders.job_sheet_id` itu seq scan — tidak signifikan untuk ukuran sekarang.
- Urutan lock aplikasi (CP8B/8C) tidak berubah: semua penulis Job Sheet mengunci Job Sheet dulu; destroy hanya menghapus Job Sheet tanpa anak. Penerbitan kuitansi mengunci invoice dulu. Tidak ada inversi baru; B1–B4 tanpa deadlock.
- Error 500 potensial: hanya bila ada kode yang menghapus induk berdokumen — tidak ada di aplikasi. Penghapusan langsung di DB kini gagal 23001 (aman) alih-alih menghapus.

## 7. Desain migration (belum dibuat)
Satu migration PostgreSQL (`$withinTransaction`), pola CP7C:
1. Guard driver: `pgsql` → DDL; `sqlite` → no-op terdokumentasi; driver lain → exception. Tolak bila tidak di dalam transaksi.
2. `SET LOCAL lock_timeout = '5s'`.
3. Urutan: `receipts`, `invoices`, `outbound_pos`, `delivery_orders`. Per tabel: verifikasi definisi tepat `FOREIGN KEY (<col>) REFERENCES <parent>(id) ON DELETE CASCADE`, NOT DEFERRABLE, validated; lalu `ALTER TABLE <t> DROP CONSTRAINT <name>, ADD CONSTRAINT <name> FOREIGN KEY (<col>) REFERENCES <parent>(id) ON DELETE RESTRICT`.
4. Nama, kolom, ON UPDATE NO ACTION, MATCH SIMPLE, NOT DEFERRABLE dipertahankan; tanpa perubahan index/data/constraint lain.
5. Verifikasi pascamigration: `pg_get_constraintdef` keempatnya RESTRICT; atribut lain & constraint lain identik; jumlah baris + md5 identik; migration tercatat satu kali.
Lock saat migration: ACCESS EXCLUSIVE pada `receipts`, `invoices`, `outbound_pos`, `delivery_orders`, dan `job_sheets` (tabel induk) — baca/tulis tertahan selama transaksi (ms untuk ukuran ini); `lock_timeout` membatasi waktu **menunggu** lock (55P03, aman diulang).

## 8. Strategi rollback
`down()` simetris (RESTRICT → CASCADE, verifikasi definisi dulu, atomik). Jalankan dengan `--path` **dan** `--batch=<batch migration>` (temuan CP7E), lalu verifikasi baris migration hilang, keempat FK CASCADE, data identik. Rollback mengaktifkan kembali penghapusan berantai dokumen Finance — hanya sementara.

## 9. Risiko residual
| Risiko | Tingkat | Catatan |
|---|---|---|
| Kehilangan dokumen (sesudah migration) | rendah | hulu juga terlindungi bila rantai berdokumen; dokumen anak masih dapat dihapus langsung di DB (CP8A F7) |
| Gangguan workflow | rendah | tidak ada jalur aplikasi yang menghapus induk berdokumen |
| Deadlock | rendah | tidak ada perubahan urutan lock; B1–B4 bersih |
| Lock saat migration | sedang-rendah | ACCESS EXCLUSIVE 5 tabel; jendela pemeliharaan + `lock_timeout` |
| SQLite vs PostgreSQL | sedang | PHPUnit/E2E tetap CASCADE; perlindungan hanya diuji di harness PostgreSQL |
| Rollback | sedang | mengembalikan risiko cascade; pakai `--batch` |
| Dokumen historis | tidak ada | tidak ada perubahan data |
| Harness test | perlu tindakan | `cascade-audit.php` dan skenario G `vendor-restrict.php` mengasumsikan CASCADE — sesuaikan bila test DB dimigrasi |
Belum ada index pada `outbound_pos.job_sheet_id` / `delivery_orders.job_sheet_id` (tidak ditambah di checkpoint ini).

## 10. Rekomendasi
**GO** untuk checkpoint berikutnya: membuat migration (§7) dan verifikasinya di test DB melalui migrator Laravel (pola CP7C), lalu preflight/backup/runbook development terpisah (pola CP7D–7F). **NO-GO** untuk development/produksi sampai checkpoint tersebut disetujui.

## 11–13. Status & regression
Development: tidak berubah (inventaris FK read-only identik sebelum/sesudah). Produksi: tidak diakses. Test DB: kembali ke baseline (11 FK CASCADE; user/vendor uji dihapus).
| Suite | Hasil | Baseline |
|---|---|---|
| Verifikasi RESTRICT (baru) | 20/20 | — |
| Laravel | 392/392 (3.314 asersi) | 392/392 |
| PostgreSQL concurrency / unique / precision / integration | 21/21 · 8/8 · 48/48 · 16/16 | sama |
| Delete race 8B / DO race 8C | 19/19 · 10/10 | sama |
| Vendor RESTRICT (test DB) | 19/19 | 19/19 |
| Playwright | tidak diulang (tidak ada perubahan aplikasi); baseline 577 lulus, 38 skipped | — |
