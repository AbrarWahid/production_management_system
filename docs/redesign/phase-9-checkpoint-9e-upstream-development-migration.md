# Fase 9 · Checkpoint 9E — Penerapan Migration 9B di Development

Persetujuan: terbatas, terapkan migration 9B pada development `production_management` saja. Pelaksanaan: `tests/Preflight/upstream-restrict-dev-apply.php` (berhenti tanpa migrate bila prasyarat gagal; satu kali, `--path`, tanpa `--force`; tanpa retry/rollback otomatis; smoke in-process tanpa tulis) → `evidence/phase-9/dev-upstream-restrict-apply.json`.

## 1. Executive summary
Migration 9B diterapkan sekali (batch **7**, 34,59 ms). Kelima FK hulu kini RESTRICT; **seluruh 11 FK RESTRICT**. Data bisnis, kolom, index, unique 5B, dan constraint lain identik. Hasil skrip: **35/36** — satu-satunya FAIL adalah pemeriksaan sequence yang terlalu ketat: `migrations_id_seq` 38 → 39 karena baris migration 9B (id 39) yang memang diizinkan; tidak ada sequence lain yang berubah. Smoke 200/403/302 sesuai peran tanpa tulis. Tidak ada rollback; produksi tidak disentuh.

## 2. Preflight
`upstream-restrict-dev-preflight.php` 17/17; diulang di skrip: APP_ENV=local, `production_management`, PostgreSQL 18.7 lokal, 0 sesi/prepared xact, 32 file / 31 tercatat / hanya 9B pending, FK hulu CASCADE ×5 (atribut baseline), enam FK lain RESTRICT, unique 5B ada, 0 orphan.

## 3. Backup verification
`~/pms-backups/production_management-pre-cp9b-20261209-034823.dump`: ada, SHA-256 `09a8a8a7…d20b1780` cocok, mode 600, terbaca. Isi dump: 31 migration (7C & 8E ada, 9B tidak), hulu CASCADE ×5, enam lain RESTRICT. Data development identik dengan snapshot 9D (commit `6f95031`; 20 tabel, jumlah + md5); constraint, index, sequence, repository juga identik → backup masih sesuai; tidak dibuat backup baru.

## 4. Snapshot sebelum
Repository (31), 139 constraint (termasuk 11 FK), 38 index, kolom, 15 sequence, jumlah + md5 ke-20 tabel, orphan 0 — tersimpan di evidence.

## 5–7. Perintah, hasil, batch
| Item | Nilai |
|---|---|
| Perintah | `php artisan migrate --path=database/migrations/2026_12_11_000000_restrict_upstream_foreign_keys_on_delete.php` |
| Mulai / selesai (UTC) | 2026-12-09T03:51:37Z / 2026-12-09T03:51:37Z |
| Exit code / error | 0 / tidak ada |
| Output | `INFO Running migrations. 2026_12_11_000000_restrict_upstream_foreign_keys_on_delete … 34.59ms DONE` |
| Durasi total (termasuk bootstrap migrator) | 88 ms |
| Batch | 7 (sebelumnya batch terakhir 6) |

## 8. FK sebelum / sesudah
| Constraint | Sebelum | Sesudah |
|---|---|---|
| `job_sheets_po_id_foreign` | `… REFERENCES purchase_orders(id) ON DELETE CASCADE` | `… ON DELETE RESTRICT` |
| `purchase_orders_quotation_id_foreign` | `… REFERENCES quotations(id) ON DELETE CASCADE` | `… ON DELETE RESTRICT` |
| `quotations_inquiry_id_foreign` | `… REFERENCES inquiries(id) ON DELETE CASCADE` | `… ON DELETE RESTRICT` |
| `vendor_quotations_inquiry_id_foreign` | `… REFERENCES inquiries(id) ON DELETE CASCADE` | `… ON DELETE RESTRICT` |
| `inquiries_customer_id_foreign` | `… REFERENCES users(id) ON DELETE CASCADE` | `… ON DELETE RESTRICT` |
Nama, ON UPDATE NO ACTION, MATCH SIMPLE, NOT DEFERRABLE, validated, NOT NULL: identik. Enam FK lain (vendor ×2, dokumen ×4) identik byte demi byte. Total development: **11 RESTRICT, 0 CASCADE**.

## 9–10. Data, constraint, index, sequence
Jumlah + md5 ke-19 tabel non-`migrations` identik; `migrations` 31 → 32 (baris 9B, id 39). Kolom identik; 38 index identik; unique 5B dan seluruh constraint selain lima FK target identik; 0 orphan; 0 pending; tidak ada migration lain; tidak ada perubahan di `app/`, `resources/`, `routes/`, `database/migrations/`. Sequence: hanya `migrations_id_seq` 38 → 39 (akibat langsung baris 9B yang diizinkan; pemeriksaan skrip "sequence identik" terlalu ketat dan tercatat FAIL); 14 sequence lain identik.

## 11. Smoke test (HTTP in-process, session/cache di memori)
| Halaman | Peran | Status |
|---|---|---|
| Login | tamu | 200 |
| Dashboard | customer / staff DPB | 200 / 200 |
| Customer Inquiry / Quotation / Invoice | customer | 200 / 200 / 200 |
| DPB Inquiry / Quotation | staff DPB | 200 / 200 |
| PPC Job Sheet / Logistik DO / Finance Invoice | staff PPC / Logistik / Finance | 200 / 200 / 200 |
| customer → DPB Inquiry; DPB → Finance Invoice | — | 403 / 403 |
| tamu → DPB Quotation | — | 302 |
Snapshot data sesudah smoke identik (tanpa tulis). Perilaku RESTRICT dibuktikan di test DB (9A 29/29, 9B 36/36), bukan dengan data development.

## 12. Regression (test DB / SQLite)
| Suite | Hasil |
|---|---|
| Laravel | 394/394 (3.327 asersi) |
| PostgreSQL concurrency / unique / precision / integration | 21/21 · 8/8 · 48/48 · 16/16 |
| Delete race 8B / DO race 8C | 19/19 · 10/10 |
| Vendor RESTRICT / Finance RESTRICT 8D / Migration 8E | 19/19 · 20/20 · 30/30 |
| Upstream RESTRICT 9A / Migration 9B | 29/29 · 36/36 |
| Build | lulus |
| Playwright | tidak dijalankan; baseline terakhir 577 lulus, 38 skipped |
Test DB tetap baseline (11 CASCADE); harness destruktif hanya memakai `production_management_test`.

## 13. Risiko residual
- Lima defect HTTP 500 race induk-dihapus-dulu (CP9B §11) tetap ada (tanpa data yatim).
- Preflight 9C kini (sesuai rancangan) gagal pada `only_9b_pending`/`five_upstream_cascade_baseline`; skrip penerapan 9E berhenti di prasyarat bila dijalankan ulang.
- Development (11 RESTRICT) berbeda dari test DB (CASCADE, baseline harness) dan SQLite (CASCADE).
- Dokumen anak masih dapat dihapus langsung di DB (CP8A F7); belum ada index pada kolom FK selain yang unik.
- Rollback bila kelak diperlukan & disetujui: `php artisan migrate:rollback --path=database/migrations/2026_12_11_000000_restrict_upstream_foreign_keys_on_delete.php --batch=7`, lalu verifikasi — mengaktifkan kembali penghapusan berantai hulu.

## 14–15. Status
Development: migration 9B diterapkan (batch 7), sehat — 32 migration, 0 pending, 11 FK RESTRICT, 0 sesi lain. Produksi: tidak diakses.
