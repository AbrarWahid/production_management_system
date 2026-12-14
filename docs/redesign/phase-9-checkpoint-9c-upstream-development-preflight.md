# Fase 9 · Checkpoint 9C — Preflight Development & Recovery Readiness untuk Migration 9B (READ-ONLY)

Tidak ada migration, rollback, backup, restore, perubahan schema/data, atau perubahan kode aplikasi. Preflight: `tests/Preflight/upstream-restrict-dev-preflight.php` (hanya `production_management` + `APP_ENV=local`; seluruh query di transaksi `READ ONLY` yang di-rollback; tanpa kredensial) → `evidence/phase-9/dev-upstream-restrict-preflight.json`. Backup hanya dibaca dari file (`pg_restore --list`, `-s`, `-a -t migrations` ke stdout; tanpa koneksi database).

## 1. Executive summary
Preflight **17/17 lulus**: development tepat sesuai baseline 9B (32 file / 31 tercatat, hanya 9B pending, 8E batch 6, 7C batch 5; kelima FK hulu CASCADE dengan atribut baseline; enam FK RESTRICT utuh; unique 5B ada; 0 orphan; 0 sesi/lock/prepared xact). **Blocker: backup terakhir (`pre-cp8e`) usang** — dibuat sebelum 8E (empat FK dokumen CASCADE di dump; 30 migration, tanpa 8E). **NO-GO** sampai backup baru + restore rehearsal disetujui dan lulus.

## 2. Environment
APP_ENV=local; `production_management`; PostgreSQL 18.7, cluster `18/main`, `127.0.0.1:5432` (sama dengan konfigurasi aplikasi) — lokal, bukan produksi; transaksi preflight `read_only = on`; sesi lain 0, transaksi panjang 0, lock asing 0, prepared xact 0. Working tree bersih sebelum checkpoint (hanya file 9C baru).

## 3. Migration repository
32 file, 31 tercatat, batch terakhir 6. Pending **hanya** `2026_12_11_000000_restrict_upstream_foreign_keys_on_delete`. 8E batch 6, 7C batch 5. Tidak ada migration tercatat tanpa file; tidak ada duplikat.

## 4. FK inventory (development)
| Constraint | ON DELETE | ON UPDATE / MATCH / Deferrable / Validated / NOT NULL | Orphan | Sesuai harapan |
|---|---|---|---|---|
| `job_sheets_po_id_foreign` | CASCADE | NO ACTION / SIMPLE / tidak / ya / ya | 0 | ya (baseline 9B) |
| `purchase_orders_quotation_id_foreign` | CASCADE | sama | 0 | ya |
| `quotations_inquiry_id_foreign` | CASCADE | sama | 0 | ya |
| `vendor_quotations_inquiry_id_foreign` | CASCADE | sama | 0 | ya |
| `inquiries_customer_id_foreign` | CASCADE | sama | 0 | ya |
| `outbound_pos_vendor_id_foreign`, `vendor_quotations_vendor_id_foreign` | RESTRICT | sama | 0 | ya (7C) |
| `receipts_invoice_id_foreign`, `invoices_job_sheet_id_foreign`, `outbound_pos_job_sheet_id_foreign`, `delivery_orders_job_sheet_id_foreign` | RESTRICT | sama | 0 | ya (8E) |
Total 5 CASCADE / 6 RESTRICT; unique `invoices_job_sheet_id_unique`, `receipts_invoice_id_unique` ada.

## 5. Data integrity
Snapshot 20 tabel (jumlah + md5), 139 constraint, 38 index, 15 sequence (`last_value`) tersimpan di evidence sebagai pembanding pascamigration. Baris non-nol: users 11 (3 customer), vendors 2, sessions 4, migrations 31; seluruh tabel dokumen/hulu 0. Orphan 0 pada ke-11 relasi. Dibanding snapshot saat backup 8G: hanya `migrations` berbeda (30 → 31, baris 8E) — perubahan yang terjelaskan.

## 6. Backup readiness
| Item | `production_management-pre-cp8e-20261209-031248.dump` |
|---|---|
| Waktu / ukuran / mode | 2026-12-09 10:12:48 WIB / 54.397 byte / 600 (direktori 700) |
| SHA-256 / format | `a0bea0edf5ef8358646562227cf8d9f70070f91a3abce2589f9e3082bf4e2e10` (cocok) / custom `PGDMP` |
| TOC | terbaca; 149 entri, 20 TABLE DATA; unique 5B ada |
| FK di dump | hulu ×5 CASCADE; vendor ×2 RESTRICT; **dokumen ×4 CASCADE** (development: RESTRICT) |
| Migration di dump | **30**, 7C ada, **8E tidak ada**, batch maks 5 (development: 31, batch 6) |
| Data | identik dengan development kecuali baris migration 8E |
**Kesimpulan:** backup utuh tetapi **tidak mencerminkan schema development saat ini** (pra-8E). Restore darinya akan mengembalikan empat FK dokumen ke CASCADE dan menghapus catatan 8E → **backup baru diperlukan** sebelum 9B (tidak dibuat di checkpoint ini).

## 7. Lock analysis
| Tabel | Baris | Ukuran | Index |
|---|---|---|---|
| job_sheets | 0 | 48 kB | pkey, `job_sheet_number_unique` |
| purchase_orders | 0 | 48 kB | pkey, `po_number_unique` |
| quotations | 0 | 48 kB | pkey, `quotation_number_unique` |
| vendor_quotations | 0 | 32 kB | pkey |
| inquiries | 0 | 48 kB | pkey, `document_number_unique` |
| users | 11 | 48 kB | pkey, `email_unique` |
Tidak ada index pada kolom FK hulu (po_id, quotation_id, inquiry_id ×2, customer_id). Migration mengambil **ACCESS EXCLUSIVE** pada keenam tabel (anak + induk, termasuk `users`) sampai transaksi selesai: baca/tulis — termasuk login (baca `users`) dan seluruh workflow DPB/customer — tertahan selama itu (di test: ms). `lock_timeout = '5s'` membatasi **waktu menunggu setiap lock**, bukan durasi total: bila sesi lain memegang lock (mis. sesi login yang membaca `users` dalam transaksi), migration gagal 55P03 setelah ±5 s tanpa perubahan dan aman diulang; selama menunggu, query baru ke tabel itu ikut antre. Saat ini 0 sesi/lock → layak; jalankan saat tidak ada pengguna aktif.

## 8. Recovery runbook (checkpoint berikutnya, setelah persetujuan — tidak dijalankan)
1. Preflight ulang: `php tests/Preflight/upstream-restrict-dev-preflight.php` → 17/17.
2. Backup baru `pg_dump -Fc` dari snapshot terekspor → `~/pms-backups/production_management-pre-cp9b-<timestamp>.dump`, mode 600.
3. Verifikasi backup: exit 0, TOC, FK hulu CASCADE ×5 + vendor & dokumen RESTRICT ×6 di dump, 31 migration (7C, 8E ada; 9B tidak), unique 5B, SHA-256.
4. Scratch restore rehearsal ke database baru (mis. `production_management_restore_check_9c`), perbandingan schema/data/constraint (dengan normalisasi teks CHECK yang sudah dikenal), hapus scratch setelah evidence.
5. Snapshot sebelum (repository, seluruh constraint, index, kolom, jumlah + md5).
6. `php artisan migrate --path=database/migrations/2026_12_11_000000_restrict_upstream_foreign_keys_on_delete.php` — tanpa `--force`, tanpa `migrate` umum, tanpa `--pretend`, satu kali.
7. Verifikasi kelima FK hulu RESTRICT, atribut lain identik.
8. Verifikasi enam FK RESTRICT lama, unique 5B, constraint & index lain identik.
9. Data identik (kecuali +1 baris `migrations`); 9B tercatat sekali di batch 7; 0 pending; 0 orphan.
10. Smoke test non-destruktif (HTTP in-process, session/cache di memori): dashboard, DPB inquiry/quotation/job sheet, customer quotation/invoice, Finance, Logistik → 200; lintas peran 403; tamu 302; snapshot tak berubah.
11. Regression pada test DB/SQLite (Laravel, PostgreSQL harness, 8B/8C/8D/8E/9A/9B).
12. Rollback bila perlu dan disetujui: `php artisan migrate:rollback --path=database/migrations/2026_12_11_000000_restrict_upstream_foreign_keys_on_delete.php --batch=<batch 9B>`, verifikasi kelima FK CASCADE dan enam lainnya tetap RESTRICT.
13. STOP setelah verifikasi; laporkan.

## 9. Risiko residual
Lima defect HTTP 500 pada race induk-dihapus-dulu (CP9B §11) tetap ada; ACCESS EXCLUSIVE pada `users` menahan login sejenak; belum ada index pada kolom FK hulu; SQLite tetap CASCADE; rollback mengaktifkan kembali penghapusan berantai hulu; backup hanya lokal.

## 10. GO / NO-GO
**NO-GO** sekarang — blocker: (1) backup baru pasca-8E belum ada, (2) restore rehearsal belum dilakukan, (3) persetujuan eksplisit penerapan 9B di development. Secara teknis siap (preflight 17/17; migration terverifikasi 36/36 di test).

## 11–12. Status
Development: tidak berubah (hanya query read-only). Produksi: tidak diakses.
