# Fase 9 · Checkpoint 8H — Penerapan Migration 8E di Development

Persetujuan: terbatas, terapkan migration 8E pada development `production_management` saja setelah preflight dan backup lulus. Pelaksanaan: `tests/Preflight/finance-restrict-dev-apply.php` (berhenti tanpa migrate bila prasyarat gagal; satu kali, `--path`, tanpa `--force`; tanpa retry/rollback otomatis; smoke in-process tanpa tulis) → `evidence/phase-9/dev-finance-restrict-apply.json`. **33/33 lulus.**

## 1. Executive summary
Migration 8E diterapkan sekali pada development (batch **6**, 33,05 ms). Keempat FK dokumen kini `ON DELETE RESTRICT` dengan seluruh atribut lain identik; FK vendor tetap RESTRICT; unique 5B, constraint lain, index, kolom, dan seluruh data identik (hanya +1 baris `migrations`). Smoke test 200/403/302 sesuai peran, tanpa tulis ke database. Tidak ada rollback. Produksi tidak disentuh.

## 2. Preflight
`finance-restrict-dev-preflight.php` 15/15 sebelum penerapan; prasyarat diulang di skrip penerapan: APP_ENV=local, `production_management`, PostgreSQL 18.7 lokal (`127.0.0.1:5432`), 31 file / 30 tercatat / hanya 8E pending, keempat FK CASCADE (atribut baseline), FK vendor RESTRICT ×2, unique 5B ada, 0 orphan, 0 sesi lain.

## 3. Verifikasi backup
`~/pms-backups/production_management-pre-cp8e-20261209-031248.dump` ada, SHA-256 `a0bea0ed…bf4e2e10` cocok, mode 600 (direktori 700), `pg_restore --list` berhasil. Data development identik dengan snapshot saat backup 8G (20 tabel, jumlah + md5 dibandingkan dengan evidence commit `fcd7af0`) → backup masih mencerminkan baseline; tidak dibuat backup baru.

## 4. Snapshot sebelum
Disimpan di evidence: repository migration (30), seluruh constraint (definisi + atribut), seluruh index, kolom, dan jumlah + md5 ke-20 tabel.

## 5–7. Perintah, output, batch
| Item | Nilai |
|---|---|
| Perintah | `php artisan migrate --path=database/migrations/2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete.php` |
| Mulai / selesai | 2026-12-09 03:15:59 UTC / 03:16:00 UTC |
| Exit code | 0 |
| Output | `INFO Running migrations. 2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete … 33.05ms DONE` |
| Durasi (termasuk bootstrap migrator) | 83 ms |
| Batch | 6 (sebelumnya batch terakhir 5) |
| Error | tidak ada |

## 8. Definisi FK sesudah
| Constraint | Sesudah |
|---|---|
| `receipts_invoice_id_foreign` | `FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE RESTRICT` |
| `invoices_job_sheet_id_foreign` | `FOREIGN KEY (job_sheet_id) REFERENCES job_sheets(id) ON DELETE RESTRICT` |
| `outbound_pos_job_sheet_id_foreign` | `FOREIGN KEY (job_sheet_id) REFERENCES job_sheets(id) ON DELETE RESTRICT` |
| `delivery_orders_job_sheet_id_foreign` | `FOREIGN KEY (job_sheet_id) REFERENCES job_sheets(id) ON DELETE RESTRICT` |
Nama, tabel, ON UPDATE NO ACTION, MATCH SIMPLE, NOT DEFERRABLE, validated: identik. Kolom (termasuk NOT NULL) identik. Total FK development: 6 RESTRICT (4 dokumen + 2 vendor), 5 CASCADE (users→inquiries, inquiries→quotations, inquiries→vendor_quotations, quotations→purchase_orders, purchase_orders→job_sheets).

## 9. Perbandingan data
Jumlah baris + md5 ke-19 tabel non-`migrations` identik; `migrations` 30 → 31 (baris 8E). Tidak ada migration lain tercatat; 0 pending; 0 orphan; tidak ada perubahan kode di `app/`, `resources/`, `routes/`, `database/migrations/`.

## 10–11. FK vendor & unique constraints
`outbound_pos_vendor_id_foreign`, `vendor_quotations_vendor_id_foreign`: tetap RESTRICT. `invoices_job_sheet_id_unique`, `receipts_invoice_id_unique`: tetap ada. Seluruh constraint selain keempat FK target identik byte demi byte; index identik.

## 12. Smoke test (HTTP in-process, session/cache di memori)
| Halaman | Peran | Status |
|---|---|---|
| Dashboard | staff Finance / customer | 200 / 200 |
| Finance Invoice / Kuitansi / Pembayaran Vendor | staff Finance | 200 / 200 / 200 |
| Logistik Delivery Order / PO Vendor | staff Logistik | 200 / 200 |
| PPC Job Sheet / DPB Job Sheet | staff PPC / staff DPB | 200 / 200 |
| Customer Invoice | customer | 200 |
| Logistik → Finance Invoice; customer → Logistik DO | — | 403 / 403 |
| Tamu → Finance Invoice | — | 302 (login) |
Snapshot data sesudah smoke identik (tidak ada tulis). Perilaku RESTRICT tidak diuji dengan data di development; buktinya dari test DB (8D 20/20, 8E 30/30).

## 13. Regression (test DB terisolasi / SQLite)
| Suite | Hasil | Baseline 8E |
|---|---|---|
| Laravel | 393/393 (3.320 asersi) | 393/393 |
| PostgreSQL concurrency / unique / precision / integration | 21/21 · 8/8 · 48/48 · 16/16 | sama |
| Delete race 8B / DO race 8C | 19/19 · 10/10 | sama |
| Vendor RESTRICT / Finance RESTRICT 8D / Migration 8E | 19/19 · 20/20 · 30/30 | sama |
| Build | lulus | lulus |
| Playwright | tidak dijalankan; baseline terakhir 577 lulus, 38 skipped | — |
Test DB tetap baseline (11 FK CASCADE, 8E tidak tercatat); harness yang mengubah schema/data hanya memakai `production_management_test`.

## 14. Risiko residual
- Preflight 8F kini (sesuai rancangan) gagal pada `only_8e_pending`/`four_fks_cascade_baseline` — kondisi yang diharapkan setelah penerapan; skrip penerapan 8H berhenti di prasyarat bila dijalankan ulang.
- Development kini berbeda dari test DB (CASCADE, baseline harness) dan SQLite (CASCADE).
- Lima FK hulu masih CASCADE; penghapusan hulu kini berhenti di Job Sheet berdokumen (23001), tetapi Job Sheet/PO/quotation/inquiry tanpa dokumen hilir masih terhapus berantai bila dihapus langsung di DB.
- Dokumen anak masih dapat dihapus langsung di DB (CP8A F7); belum ada index pada `outbound_pos.job_sheet_id` / `delivery_orders.job_sheet_id`.
- Rollback (bila kelak diperlukan): `php artisan migrate:rollback --path=database/migrations/2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete.php --batch=6`, lalu verifikasi — mengaktifkan kembali penghapusan berantai dokumen Finance.

## 15–16. Status
Development: migration 8E diterapkan (batch 6), sehat — 31 migration, 0 pending, 0 sesi lain. Produksi: tidak diakses.
