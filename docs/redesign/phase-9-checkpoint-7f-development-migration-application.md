# Fase 9 · Checkpoint 7F — Penerapan Migration RESTRICT FK Vendor di Development

## Persetujuan
Persetujuan eksplisit pengguna setelah pemeriksaan pra-penerapan: **"Setuju + backup baru"** (backup pre-7F baru, lalu `migrate --path` untuk 7C saja). Pelaksanaan: `tests/Preflight/vendor-restrict-dev-apply.php` (berhenti tanpa migrate bila prasyarat gagal; tidak ada rollback otomatis; kredensial tidak dicetak) → `evidence/phase-9/dev-vendor-restrict-apply.json`. **27/27 pemeriksaan lulus.**

## Identitas database
`production_management`, PostgreSQL 18.7, `APP_ENV=local`. Produksi tidak diakses.

## Preflight (sebelum)
Pra-penerapan read-only (sebelum persetujuan): preflight 8/8; pending hanya 7C; kedua FK CASCADE sesuai baseline; unique CP5B ada; 0 sesi/lock lain; backup 7E ada, mode 600, SHA-256 cocok; jumlah baris semua tabel sama dengan 7E (isi tidak dapat dibandingkan dengan md5 karena 7E tidak menyimpan hash → backup baru). Prasyarat diulang di skrip penerapan: semua lulus.

## Backup
| Item | Nilai |
|---|---|
| File | `~/pms-backups/production_management-pre-cp7f-20261209-013056.dump` (dari snapshot yang diekspor) |
| exit / stderr | 0 / kosong |
| Ukuran / mode | 54.364 byte / 600 |
| SHA-256 | `ac8b5a437c71e8decb5e7e480e184769a803d402cf77f74ccc6a103c13b4a0ec` |
| TOC | 149 entri, 20 TABLE DATA; memuat kedua FK vendor dan kedua unique CP5B |
Backup lama (pre-cp5b, pre-cp7e) tidak disentuh.

## Perintah
`php artisan migrate --path=database/migrations/2026_12_09_000000_restrict_vendor_foreign_keys_on_delete.php` → exit 0, "11.62ms DONE" (transaksi migration + `SET LOCAL lock_timeout = '5s'` dari migration 7C).

## Constraint
| Constraint | Sebelum | Sesudah |
|---|---|---|
| `outbound_pos_vendor_id_foreign` | `… ON DELETE CASCADE` | `FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT` |
| `vendor_quotations_vendor_id_foreign` | `… ON DELETE CASCADE` | `… ON DELETE RESTRICT` |
Nama, ON UPDATE NO ACTION, MATCH SIMPLE, NOT DEFERRABLE, validated: identik. Seluruh constraint lain (termasuk `invoices_job_sheet_id_unique`, `receipts_invoice_id_unique`): identik.

## Migration repository
29 → 30; `2026_12_09_000000_restrict_vendor_foreign_keys_on_delete` tercatat satu kali di **batch 5** (batch terakhir sebelumnya 4); tidak ada migration lain yang dijalankan; pending = 0.

## Perbandingan data
Jumlah baris + md5 seluruh 20 tabel identik sebelum dan sesudah, kecuali `migrations` (+1 baris 7C). Identik lagi setelah smoke test dan probe.

## Smoke test (HTTP in-process, session/cache di memori — tanpa tulis ke database)
| Halaman / otorisasi | Peran | Hasil |
|---|---|---|
| Logistik · PO Vendor (daftar; pemilihan vendor ada di form PO — tidak ada halaman daftar vendor terpisah) | staff_logistik | 200 |
| Finance · Pembayaran Vendor | staff_finance | 200 |
| DPB · Job Sheet | staff_dpb | 200 |
| DPB · Inquiry (daftar; development tidak memiliki inquiry untuk halaman detail) | staff_dpb | 200 |
| Finance → PO Vendor Logistik / Customer → Pembayaran Vendor / Logistik → Job Sheet DPB | — | 403 / 403 / 403 |
| Tamu → PO Vendor | — | 302 (login) |
Probe penolakan dalam transaksi yang di-rollback (id eksplisit 900000001, tanpa memakai sequence): vendor + inquiry + VQ + quotation + PO + Job Sheet selesai + PO Vendor selesai & dibayar → `DELETE vendors` ditolak **23001**, PO Vendor tetap ada; setelah rollback tidak ada baris uji tertinggal dan semua sequence tidak bergerak. Vendor development yang nyata tidak dihapus.

## Regression (hasil aktual)
| Suite | Hasil | Baseline |
|---|---|---|
| Laravel | 367/367 (3.235 asersi) | 367/367 |
| PostgreSQL concurrency / unique / precision / integration | 21/21 · 8/8 · 48/48 · 16/16 | sama |
| Verifikasi migration RESTRICT (test DB) | 19/19; test DB tetap baseline (7C tidak tercatat, CASCADE) | 19/19 |
| Playwright | tidak diulang (tidak ada perubahan aplikasi); baseline 577 lulus, 38 skipped | — |

## Insiden
Tidak ada.

## Rollback
Tidak dilakukan / tidak diperlukan. Bila kelak diperlukan: baca batch 7C (5), `php artisan migrate:rollback --path=database/migrations/2026_12_09_000000_restrict_vendor_foreign_keys_on_delete.php --batch=5`, lalu verifikasi baris 7C hilang, kedua FK CASCADE, data identik (runbook 7D §11). Rollback mengaktifkan kembali penghapusan berantai vendor.

## Risiko residual
- Preflight 7D (`vendor-restrict-dev-preflight.php`) kini melaporkan `only_7c_pending`/`cp7c_not_recorded`/`matches_7c_baseline` = false — itu kondisi yang diharapkan setelah penerapan, bukan kegagalan. Skrip penerapan 7F berhenti di prasyarat bila dijalankan ulang (aman).
- Development kini berbeda dari database test (`production_management_test` tetap CASCADE sebagai baseline harness) dan dari SQLite (tetap CASCADE).
- CASCADE lain tetap (Job Sheet → PO Vendor/DO/invoice/kuitansi; inquiry → VQ; rantai users/inquiries/quotations/PO); belum ada index `vendor_id`.
- Produksi: belum diterapkan — butuh preflight, backup, dan persetujuan produksi sendiri.

## Addendum — instruksi 7F kedua (persetujuan eksplisit diulang)
Migration 7C **sudah diterapkan** pada putaran sebelumnya (batch 5, commit `2229f34`), sehingga **tidak dijalankan ulang**. Preflight 7D kini (sesuai rancangan) menolak karena 7C tidak lagi pending — bukan anomali. Sebagai gantinya dijalankan verifikasi pascapenerapan `tests/Preflight/vendor-restrict-dev-probe.php` (evidence `dev-vendor-restrict-probe.json`), **10/10**:
- 7C tercatat satu kali (batch 5), 30 migration, tidak ada pending; kedua FK `ON DELETE RESTRICT` dengan NO ACTION / SIMPLE / NOT DEFERRABLE / validated; unique CP5B ada.
- Probe dalam satu transaksi yang di-rollback (id eksplisit, savepoint per kasus): vendor tanpa relasi → terhapus; hanya Vendor Quotation → **23001**; hanya Outbound PO → **23001**; keduanya dengan PO selesai & dibayar → **23001**; PO & VQ probe tetap utuh.
- Setelah rollback: seluruh 20 tabel identik (baris + md5) dan semua sequence tidak bergerak; vendors 2, migrations 30.
- Backup: pre-cp7e SHA-256 `8014570e…dab9c75` dan pre-cp7f SHA-256 `ac8b5a43…13b4a0ec` cocok, mode 600, `pg_restore --list` berhasil, keduanya memuat kedua FK vendor + kedua unique CP5B. Backup 7F diambil tepat sebelum penerapan (snapshot terekspor) karena isi data sejak 7E tidak dapat dibuktikan identik dengan md5 (hanya jumlah baris).
- Halaman "Vendor Logistics" terpisah tidak ada; pemilihan vendor ada di form PO Vendor. Detail Inquiry DPB tidak dapat diuji karena development tidak memiliki inquiry; daftar Inquiry 200.
Regression setelah penerapan (putaran sebelumnya, kode identik): Laravel 367/367; concurrency 21/21; unique 8/8; precision 48/48; integration 16/16; verifikasi RESTRICT (test DB) 19/19. Playwright tidak dijalankan ulang.
