# Fase 9 · Checkpoint 8F — Preflight Development & Recovery Readiness untuk Migration 8E (READ-ONLY)

Tidak ada migration, rollback, backup, restore, atau tulis apa pun ke database development. Preflight: `tests/Preflight/finance-restrict-dev-preflight.php` (menolak selain `production_management` + `APP_ENV=local`; seluruh query di transaksi `READ ONLY` yang di-rollback; tanpa kredensial) → `evidence/phase-9/dev-finance-restrict-preflight.json` (termasuk snapshot jumlah baris + md5 ke-20 tabel). Inventaris backup hanya membaca file dump (`pg_restore --list`, `pg_restore -s/-a -f -` ke stdout; tanpa koneksi database).

## 1. Executive summary
Preflight **15/15 lulus**: development tepat sesuai baseline 8E (31 file / 30 tercatat, hanya 8E pending, keempat FK CASCADE dengan atribut baseline, FK vendor RESTRICT, unique 5B ada, 0 orphan, 0 sesi/lock lain). **Blocker: semua backup yang ada usang** — ketiganya dibuat sebelum migration 7C (FK vendor masih CASCADE di dump, baris migration 7C tidak ada). **NO-GO** sampai backup baru dibuat dan restore rehearsal lulus (butuh persetujuan terpisah).

## 2. Environment
| Item | Nilai |
|---|---|
| APP_ENV | local |
| Database | `production_management` |
| Instance | PostgreSQL 18.7, cluster `18/main`, `127.0.0.1:5432` (konfigurasi aplikasi sama) — lokal, bukan produksi |
| Transaksi preflight | `transaction_read_only = on` |
| Sesi lain / transaksi panjang / lock asing / prepared xact | 0 / 0 / 0 / 0 |
| Working tree | bersih sebelum checkpoint; hanya file 8F baru |

## 3. Migration repository
31 file, 30 tercatat, batch terakhir **5** (berisi 7C). Pending **hanya** `2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete`. Tidak ada migration tercatat tanpa file, tidak ada duplikat. Perintah yang **nanti** dipakai (tidak dijalankan): `php artisan migrate --path=database/migrations/2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete.php`.

## 4. FK inventory (development)
| Constraint | Child.kolom → Parent.kolom | ON DELETE | ON UPDATE | MATCH | Deferrable | Validated | NOT NULL | Baseline 8E |
|---|---|---|---|---|---|---|---|---|
| `receipts_invoice_id_foreign` | receipts.invoice_id → invoices.id | CASCADE | NO ACTION | SIMPLE | tidak | ya | ya | sesuai |
| `invoices_job_sheet_id_foreign` | invoices.job_sheet_id → job_sheets.id | CASCADE | NO ACTION | SIMPLE | tidak | ya | ya | sesuai |
| `outbound_pos_job_sheet_id_foreign` | outbound_pos.job_sheet_id → job_sheets.id | CASCADE | NO ACTION | SIMPLE | tidak | ya | ya | sesuai |
| `delivery_orders_job_sheet_id_foreign` | delivery_orders.job_sheet_id → job_sheets.id | CASCADE | NO ACTION | SIMPLE | tidak | ya | ya | sesuai |
FK vendor `outbound_pos_vendor_id_foreign`, `vendor_quotations_vendor_id_foreign`: RESTRICT (CP7F). Unique `invoices_job_sheet_id_unique`, `receipts_invoice_id_unique`: ada. Total FK: 9 CASCADE, 2 RESTRICT.

## 5. Data integrity
| Tabel | Baris | | Tabel | Baris |
|---|---|---|---|---|
| vendors | 2 | | invoices | 0 |
| vendor_quotations | 0 | | receipts | 0 |
| outbound_pos | 0 | | users (customer) | 11 (3) |
| job_sheets | 0 | | inquiries | 0 |
| delivery_orders | 0 | | quotations / purchase_orders | 0 / 0 |
Orphan pada keempat relasi: 0. Tabel lain berisi data: migrations 30, sessions 4. Snapshot md5 seluruh 20 tabel tersimpan di evidence sebagai pembanding pascamigration.

## 6. Backup inventory (`~/pms-backups`, direktori 700, file 600, format custom `PGDMP`)
| File | Waktu | Ukuran | SHA-256 | TOC | 8 constraint relevan | FK vendor di dump | Migration di dump |
|---|---|---|---|---|---|---|---|
| `…pre-cp5b-20261208-162248.dump` | 2026-12-08 23:22 | 53.624 | `b1dd468f…c4cef` | 147 entri, 20 DATA | 6/8 (tanpa unique 5B) | CASCADE | 28, batch maks 3 |
| `…pre-cp7e-20261209-012237.dump` | 2026-12-09 08:22 | 54.364 | `8014570e…dab9c75` | 149, 20 | 8/8 | CASCADE | 29, batch maks 4, tanpa 7C |
| `…pre-cp7f-20261209-013056.dump` | 2026-12-09 08:30 | 54.364 | `ac8b5a43…13b4a0ec` | 149, 20 | 8/8 | CASCADE | 29, batch maks 4, tanpa 7C |
**Kesimpulan:** tidak ada backup yang mencerminkan development saat ini (FK vendor RESTRICT + migration 7C di batch 5). Backup 7E dan 7F terbaca dan utuh, tetapi **usang** untuk penerapan 8E → **backup baru diperlukan** (tidak dibuat di checkpoint ini).

## 7. Lock analysis
Tabel yang terkena: receipts (0 baris, 40 kB), invoices (0, 56 kB), outbound_pos (0, 48 kB), delivery_orders (0, 48 kB), job_sheets (0, 48 kB). Index: pkey + unique pada masing-masing; `receipts_invoice_id_unique` dan `invoices_job_sheet_id_unique` mendukung FK; **tidak ada** index pada `outbound_pos.job_sheet_id` dan `delivery_orders.job_sheet_id`. Migration mengambil **ACCESS EXCLUSIVE** pada kelima tabel (anak + induk) sampai transaksi selesai — baca dan tulis tertahan; validasi FK pada tabel kosong ~milidetik (8E di test: 11,94 ms). `lock_timeout = '5s'` membatasi **waktu menunggu setiap lock**, bukan durasi total migration: bila lock tidak didapat dalam 5 s → 55P03, transaksi batal tanpa perubahan, aman diulang setelah sesi penahan selesai. Saat ini 0 transaksi aktif / 0 lock asing → layak.

## 8. Runbook penerapan (checkpoint berikutnya, setelah persetujuan)
1. **Preflight ulang:** `php tests/Preflight/finance-restrict-dev-preflight.php` → 15/15; konfirmasi `production_management`, APP_ENV=local, 0 sesi lain.
2. **Backup baru:** `pg_dump -Fc` dari snapshot terekspor (pola `vendor-restrict-dev-apply.php` CP7F) ke `~/pms-backups/production_management-pre-cp8e-<timestamp>.dump`, mode 600; verifikasi exit 0, `pg_restore --list`, memuat keempat FK dokumen + FK vendor (RESTRICT) + unique 5B, baris migration 7C, catat SHA-256.
3. **Restore rehearsal:** ke database scratch baru (mis. `production_management_restore_check`, belum ada sebelumnya) — pola `tests/Preflight/backup-restore-rehearsal.php`; schema + data identik (dengan normalisasi constraint yang sudah dikenal), hapus scratch setelah evidence tersimpan.
4. **Snapshot sebelum:** jumlah + md5 seluruh tabel, katalog FK, repository migration.
5. **Migration:** `php artisan migrate --path=database/migrations/2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete.php` — **jangan** `migrate` tanpa `--path`, **jangan** `--pretend` (migration sengaja gagal di luar transaksi).
6. **Verifikasi:** keempat FK `… ON DELETE RESTRICT`, atribut lain identik; migration tercatat satu kali di batch 6; tidak ada migration lain.
7. **FK vendor tetap RESTRICT; unique 5B ada; constraint lain identik.**
8. **Data:** jumlah + md5 identik kecuali +1 baris `migrations`.
9. **Smoke test** (HTTP in-process, session/cache di memori, tanpa tulis): Finance invoice/kuitansi/pembayaran vendor, Logistik PO Vendor/DO, PPC kanban, DPB Job Sheet (200) + otorisasi lintas peran (403) + tamu (302). Probe penolakan 23001 **hanya bila disetujui** (development kosong; probe memerlukan data sementara dalam transaksi yang di-rollback).
10. **Regression:** Laravel penuh, PostgreSQL concurrency/unique/precision/integration, delete race 8B, DO race 8C, vendor RESTRICT, finance RESTRICT 8D/8E (test DB).
11. **Rollback** (§9) hanya bila diperlukan dan disetujui.
12. **STOP** setelah verifikasi; laporkan.

## 9. Rollback strategy
Baca batch 8E (`select batch from migrations where migration = '2026_12_10_000000_…'`), lalu `php artisan migrate:rollback --path=database/migrations/2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete.php --batch=<batch>`. `--path` saja dapat menjadi no-op diam-diam bila migration lain berjalan sesudahnya (CP7E). Verifikasi: baris 8E hilang, keempat FK CASCADE persis baseline, FK vendor tetap RESTRICT, data identik. Rollback mengaktifkan kembali penghapusan berantai dokumen Finance — hanya sementara. Bila gagal (55P03: ulangi setelah sesi penahan selesai; definisi tak terduga: hentikan tanpa perubahan manual) → eskalasi; pemulihan dari backup baru ke database baru, tidak pernah di atas database yang sedang dipakai.

## 10. GO / NO-GO
**NO-GO** sekarang — blocker: (1) backup baru belum ada, (2) restore rehearsal backup baru belum dilakukan, (3) persetujuan eksplisit penerapan 8E di development. Secara teknis siap (preflight 15/15; migration terverifikasi 30/30 di test).

## 11–12. Status database
Development: tidak berubah (hanya query read-only). Produksi: tidak diakses. Test DB: tidak disentuh di checkpoint ini.
