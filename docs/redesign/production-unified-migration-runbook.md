# Runbook Terpadu Deployment Production — Migration 5B · 7C · 8E · 9B

> **Status: belum dijalankan.** Dokumen ini disiapkan di Checkpoint 12B. Setiap langkah production dijalankan **hanya** oleh operator yang berwenang, setelah change disetujui dan GO/NO-GO checklist (`production-go-no-go-checklist.md`) seluruhnya terpenuhi. Workspace pengembangan tidak memiliki akses production.

## 0. Ringkasan migration

| Urutan | Migration (Laravel) | Isi | Lock / durasi | Gagal aman? |
|---|---|---|---|---|
| 1 | `2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts` (5B) | cek duplikat `invoices.job_sheet_id` dan `receipts.invoice_id` (melempar `RuntimeException` bila ada), lalu `invoices_job_sheet_id_unique` dan `receipts_invoice_id_unique` | `ALTER TABLE … ADD CONSTRAINT … UNIQUE` (membangun index unik; **ACCESS EXCLUSIVE** pada invoices dan receipts, baca dan tulis tertahan selama index dibangun); tanpa `lock_timeout` bawaan → wajib `PGOPTIONS='-c lock_timeout=5s'` | ya, transaksi DDL di-rollback |
| 2 | `2026_12_09_000000_restrict_vendor_foreign_keys_on_delete` (7C) | `outbound_pos_vendor_id_foreign`, `vendor_quotations_vendor_id_foreign` → `ON DELETE RESTRICT` | `SET LOCAL lock_timeout = '5s'` bawaan; `ALTER TABLE … DROP CONSTRAINT …, ADD CONSTRAINT …` = **ACCESS EXCLUSIVE** pada anak dan induk; validasi langsung (scan anak) | ya (55P03/23503 → rollback) |
| 3 | `2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete` (8E) | `receipts_invoice_id_foreign`, `invoices_job_sheet_id_foreign`, `outbound_pos_job_sheet_id_foreign`, `delivery_orders_job_sheet_id_foreign` → RESTRICT | sama; tabel: receipts, invoices, outbound_pos, delivery_orders, job_sheets | ya |
| 4 | `2026_12_11_000000_restrict_upstream_foreign_keys_on_delete` (9B) | `job_sheets_po_id_foreign`, `purchase_orders_quotation_id_foreign`, `quotations_inquiry_id_foreign`, `vendor_quotations_inquiry_id_foreign`, `inquiries_customer_id_foreign` → RESTRICT | sama; **termasuk `users`** sehingga login/semua request tertahan selama transaksi | ya |

- **Urutan:** urutan timestamp sama dengan urutan Laravel (`migrations.batch` berikutnya). Tidak ada dependensi DDL antar keempatnya. Index unik 5B pada `receipts.invoice_id` mendukung pemeriksaan RESTRICT 8E.
- **Transaksi:** setiap migration berjalan dalam transaksi Laravel (PostgreSQL mendukung DDL transaksional). Migration 7C/8E/9B menolak berjalan di luar transaksi atau di driver selain `pgsql`, dan memeriksa definisi FK lama sebelum mengubahnya.
- **`down()`:** mengembalikan definisi sebelumnya (unique dihapus; FK kembali `ON DELETE CASCADE`).
- **Prasyarat aplikasi:** jalankan hanya bersama rilis kode Fase 9 (commit `32085a4` atau sesudahnya yang disetujui). Kode tersebut diuji dengan keempat migration aktif. Kombinasi kode baru + schema lama tidak diuji tersendiri, jadi perlakukan kode dan migration sebagai **satu jendela**.

## 1. Pra-deployment

1. **Persetujuan change:** nomor change, pemilik, operator, approver rollback, dan jendela waktu tercatat (decision register 12B §9).
2. **Maintenance window:** umumkan ke pengguna. Durasi minimal = waktu rehearsal (langkah 5) + verifikasi + cadangan untuk restore.
3. **Preflight read-only, H-1 dan ulang di awal jendela:**
   ```
   PGOPTIONS='-c default_transaction_read_only=on' \
   psql -X -v ON_ERROR_STOP=1 -h <host> -p <port> -U <read_only_role> -d <database> \
        -f tests/Preflight/production-readonly-preflight.sql > preflight-<ts>.txt
   ```
   **Syarat GO:**
   - target benar (§1 output);
   - migration pending = hanya keempat di atas (atau sudah ran);
   - duplikat 5B = 0;
   - orphan = 0 untuk FK yang akan divalidasi;
   - hasil feasibility (Q1–Q10) dicatat;
   - tidak ada transaksi panjang (> 5 menit).
4. **Backup:** lihat §6 dokumen 12B. Backup berhasil **belum** membuktikan restore berhasil.
5. **Restore rehearsal:** pulihkan ke database scratch terisolasi. Di sana jalankan preflight dan **keempat migration**, lalu catat durasi tiap migration (dasar `statement_timeout`) dan jalankan `production-readonly-verify.sql` (harus `SUMMARY PASS`).
6. **Hentikan tulis:**
   - aktifkan mode maintenance aplikasi (`php artisan down` atau mekanisme yang disetujui);
   - hentikan queue worker/cron yang menulis;
   - pastikan tidak ada sesi aplikasi aktif (preflight §1: sesi per state).
7. **Backup terakhir** setelah tulis berhenti (dengan checksum).
8. **GO/NO-GO** sesuai checklist. Satu poin gagal = NO-GO.

## 2. Eksekusi

1. **Verifikasi target** dengan read-only (`SELECT current_database(), current_user, version()`), pastikan cocok dengan change. Jangan memakai `.env` lokal.
2. **Deploy kode rilis** (tanpa `migrate`) sesuai prosedur deploy yang disetujui.
3. **Migration satu per satu, dengan evidence:**
   ```
   PGOPTIONS='-c lock_timeout=5s -c statement_timeout=<disetujui>' php artisan migrate --force \
       --path=database/migrations/2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts.php
   # ulangi untuk 2026_12_09_…, 2026_12_10_…, 2026_12_11_… (urutan ini)
   ```
   - Jangan memakai `migrate` tanpa `--path`, `migrate:fresh`, `migrate:refresh`, atau `db:seed`.
   - Simpan output tiap perintah, timestamp mulai/selesai, dan `php artisan migrate:status`.
4. **Pantau lock** dari sesi read-only terpisah selama migration:
   ```sql
   SELECT pid, state, wait_event_type, wait_event, now() - xact_start AS xact_age, pg_blocking_pids(pid)
     FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid();
   ```
5. **Stop condition (berhenti, jangan lanjut ke migration berikutnya):**
   - `55P03` (lock timeout) atau `57014` (statement timeout): transaksi sudah di-rollback otomatis, tanpa perubahan. Retry **satu kali** setelah sesi penahan diidentifikasi dan selesai. Gagal lagi → NO-GO, akhiri jendela.
   - `RuntimeException` duplikat dari 5B atau `23503`/`23505` saat validasi: data tidak sesuai preflight. Stop; tidak ada perubahan untuk migration itu. Kembali ke analisis data, tanpa koreksi otomatis.
   - Error lain apa pun: stop, simpan output, lanjut ke §4.

## 3. Pasca-migration

1. **Verifikasi:**
   ```
   PGOPTIONS='-c default_transaction_read_only=on' psql -X -v ON_ERROR_STOP=1 … -f tests/Preflight/production-readonly-verify.sql
   ```
   - Wajib `SUMMARY PASS`.
   - `WARN` (V03/V10/V11) dicatat untuk keputusan bisnis, tetapi tidak memblokir.
2. **`php artisan migrate:status`:** keempat migration `Ran`, tidak ada yang pending.
3. **Smoke aplikasi manual (akun uji yang disetujui, tanpa membuat data bisnis palsu):**
   - login setiap peran;
   - daftar Inquiry, Quotation, PO, Job Sheet;
   - PPC Kanban, Logistik DO, Finance Invoice & Kuitansi.
4. **Dokumen Finance/cetak:** buka cetak Invoice, Kuitansi, Quotation, Job Sheet, dan DO yang **sudah ada**. Bandingkan nomor, nominal, dan terbilang dengan arsip sebelum deployment. Template tidak berubah di Fase 9.
5. **Monitoring 24–72 jam** (lihat 12B §8).
6. Matikan maintenance mode hanya setelah langkah 1–4 lulus.

## 4. Recovery

| Situasi | Tindakan | Catatan |
|---|---|---|
| Migration gagal (lock/statement timeout, duplikat, orphan) | tidak ada yang perlu di-rollback untuk migration itu. Migration sebelumnya yang sudah `Ran` tetap konsisten. Putuskan: lanjut di jendela lain, atau rollback schema migration yang sudah ran | jangan retry berulang |
| Deployment parsial (mis. 5B & 7C ran, 8E gagal) | schema tetap valid. Aplikasi Fase 9 bekerja dengan campuran ini, karena guard aplikasi tidak bergantung pada RESTRICT. Lanjutkan di jendela berikut atau rollback schema | verifikasi akan FAIL pada FK yang belum diubah; itu yang diharapkan |
| Regresi aplikasi | **rollback aplikasi**: deploy rilis sebelumnya. Perhatian: kode pra-Fase-9 + FK RESTRICT membuat sebagian penghapusan berakhir 23503 (500), bukan menghapus kaskade. Utamakan **roll-forward** perbaikan, atau rollback schema bersamaan | putusan oleh rollback authority |
| Rollback schema | `php artisan migrate:rollback --path=<file>` **satu per satu, urutan terbalik** (9B → 8E → 7C → 5B), masing-masing dengan `PGOPTIONS='-c lock_timeout=5s'` | `down()` mengembalikan CASCADE: data kembali dapat terhapus berantai. Jangan pakai `migrate:rollback` tanpa `--path`, karena akan me-rollback seluruh batch terakhir, termasuk migration lain bila ada |
| Kerusakan atau kehilangan data | **restore database** dari backup langkah 1.7 ke instance baru, verifikasi, lalu alihkan. Data yang masuk setelah backup hilang | keputusan rollback authority; restore bukan langkah rutin |

Bedakan dengan jelas: **rollback aplikasi** (kode) ≠ **rollback schema** (`down()`) ≠ **restore database** (data). Ketiganya diputuskan terpisah.
