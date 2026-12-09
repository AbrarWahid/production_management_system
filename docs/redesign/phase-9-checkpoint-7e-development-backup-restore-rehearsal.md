# Fase 9 · Checkpoint 7E — Backup Development & Restore Rehearsal

Skrip: `tests/Preflight/backup-restore-rehearsal.php` (evidence `evidence/phase-9/dev-backup-restore-rehearsal.json`), `tests/Concurrency/pgsql/rollback-path-audit.php` (evidence `pgsql-rollback-path-audit.json`). Migration 7C **tidak** dijalankan di development, produksi, maupun scratch. Tidak ada kredensial di laporan atau evidence.

## 1. Executive summary
Backup development terbaru **valid dan terbukti dapat dipulihkan**: dump dibuat dari snapshot transaksi yang sama dengan snapshot pembanding, `pg_restore` ke database scratch lulus tanpa error, dan seluruh 20 tabel identik (jumlah baris + md5), termasuk repository migration. Dua FAIL di run pertama adalah **false positive checker** (dijelaskan di §8 dan §6); sesuai aturan, scratch tidak dihapus otomatis — dihapus setelah persetujuan Anda. Audit rollback menemukan risiko pada `migrate:rollback --path` saja; runbook 7D sudah diperbaiki (tambahkan `--batch`).

## 2. Database sumber
`production_management`, PostgreSQL 18.7, `APP_ENV=local`. Preflight read-only sebelum dan sesudah: 8/8 checks, 29 migration, pending hanya 7C, kedua FK vendor CASCADE, kedua unique CP5B ada, tanpa sesi/lock lain. Snapshot sumber diambil dalam `REPEATABLE READ READ ONLY` dan diekspor (`pg_export_snapshot`) ke `pg_dump --snapshot` → pembandingan konsisten meski database berubah selama backup.

## 3–5. Backup
| Item | Nilai |
|---|---|
| File | `~/pms-backups/production_management-pre-cp7e-20261209-012237.dump` (baru; backup lama tidak ditimpa) |
| Format / exit / stderr | custom (`pg_dump -Fc`) / 0 / kosong |
| Ukuran | 54.364 byte |
| Mode | 600 (direktori 700) |
| SHA-256 | `8014570ed868f6bf2f0b1f9267120a5f4173671668a0768a9b3374d1dfab9c75` |

## 6. Pemeriksaan TOC (`pg_restore --list`, exit 0)
149 entri, 20 TABLE DATA; 12 tabel penting (vendors, vendor_quotations, outbound_pos, job_sheets, delivery_orders, invoices, receipts, migrations, users, inquiries, quotations, purchase_orders) masing-masing punya TABLE + TABLE DATA; memuat `outbound_pos_vendor_id_foreign`, `vendor_quotations_vendor_id_foreign`, `invoices_job_sheet_id_unique`, `receipts_invoice_id_unique`. Cek kata sandi run 1 FAIL karena pencocokan substring mengenai **nama identifier** (0 kemunculan sebagai token mandiri; kemunculan di file dump hanyalah nama kolom schema, bukan kredensial). Checker diperbaiki menjadi pencocokan token mandiri. Catatan keamanan: kata sandi database development tergolong lemah — disarankan diganti di luar checkpoint ini.

## 7. Restore
`createdb production_management_restore_check` (sebelumnya tidak ada; diberi komentar penanda `CP7E restore rehearsal 2026-12-09T01:22:37+00:00`) → `pg_restore --no-owner --exit-on-error --single-transaction` → exit 0, tanpa error SQL.

## 8. Perbandingan schema
Tabel 20/20, kolom 174, index 38, sequence 15 (termasuk `last_value`): identik. Constraint 139/139: 138 identik teks; 1 berbeda teks — `outbound_pos_payment_status_check`:
- sumber: `CHECK (((payment_status)::text = ANY ((ARRAY['unpaid'::character varying, 'paid'::character varying])::text[])))`
- restore: `CHECK (((payment_status)::text = ANY (ARRAY[('unpaid'::character varying)::text, ('paid'::character varying)::text])))`
Re-parse teks sumber di scratch menghasilkan **persis** teks hasil restore (normalisasi PostgreSQL saat membaca ulang ekspresi), dan tabel kebenaran identik (`unpaid`/`paid` → true, `lunas` → false, NULL → NULL). Bukan kegagalan restore. Checker diperbaiki: selisih constraint diterima hanya bila re-parse teks sumber = teks restore.

## 9. Perbandingan data
Seluruh 20 tabel identik (jumlah + md5 terurut), antara lain vendors 2, users 11, sessions 4, migrations 29; vendor_quotations, outbound_pos, job_sheets, delivery_orders, invoices, receipts masing-masing 0. Repository migration identik; 7C tidak tercatat; FK vendor CASCADE; unique CP5B ada.

## 10. Database scratch
Tidak dihapus otomatis (2 FAIL checker). Setelah persetujuan Anda: target diverifikasi `production_management_restore_check`, penanda CP7E cocok, 0 koneksi aktif → `DROP DATABASE` → tidak ada lagi (tersisa `production_management`, `production_management_test`).

## 11. Database development
Tidak berubah: preflight sesudah 8/8, 29 migration, pending hanya 7C, FK CASCADE/CASCADE, jumlah baris sama.

## 12. Audit perintah rollback (`--path`)
Laravel 13 `Migrator::rollback`: memilih migration dari repository (batch terakhir, atau `--step`/`--batch`), lalu `down()` hanya untuk file di `--path`; lainnya dicetak "Migration not found" dan dilewati. Diuji di `production_management_test` (5/5):
| Skenario | Hasil |
|---|---|
| S1 7C sendiri di batch terakhir | hanya 7C di-rollback |
| S2 7C sebatch dengan 5B | hanya 7C di-rollback; 5B tetap tercatat, unique tetap |
| S3 migration lain berjalan setelah 7C | `--path` saja: exit 0, "Migration not found", **tidak ada yang di-rollback** (FK tetap RESTRICT) |
| S3 + `--batch=<batch 7C>` | hanya 7C di-rollback |
Tidak ada risiko me-rollback migration lain dengan `--path`; risikonya **no-op diam-diam**. Runbook 7D §11 diperbarui: rollback memakai `--path` + `--batch=<batch 7C>` dan verifikasi tabel `migrations` + katalog sesudahnya. Test DB dikembalikan ke baseline (7C tidak tercatat, CASCADE, unique 5B ada; nomor batch 5B di test DB kini 4).

## 13. Blocker tersisa
Hanya persetujuan eksplisit menjalankan migration 7C di development (dan, terpisah, preflight + backup produksi).

## 14. Rekomendasi
Development: **GO secara teknis** untuk migration 7C mengikuti runbook 7D (dengan perbaikan rollback), menunggu persetujuan eksplisit. Ambil backup baru tepat sebelum penerapan bila ada perubahan data sejak backup ini. Produksi: **NO-GO** sampai preflight dan backup produksi sendiri.

## Pengujian
Preflight development sebelum & sesudah (8/8); backup & TOC; restore & perbandingan (run 1: 26/28, 2 FAIL false positive dijelaskan di atas); audit rollback 5/5. Laravel penuh tidak diulang (tidak ada perubahan kode aplikasi; baseline 367/367).
