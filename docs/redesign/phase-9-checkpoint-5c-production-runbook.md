# Fase 9 · Checkpoint 5C — Runbook Migration Produksi (PERSIAPAN, BELUM DIJALANKAN)

**Status rilis: NO-GO** sampai seluruh checklist §8 terpenuhi dan ada persetujuan eksplisit.

Migration: `2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts` — menambah `invoices_job_sheet_id_unique` (`UNIQUE (job_sheet_id)`) dan `receipts_invoice_id_unique` (`UNIQUE (invoice_id)`). Tidak menulis data, tidak mengubah kolom/FK, tidak menyentuh `LegacyInvoiceCalculator`, `LegacyTerbilang`, rumus DP/DPP/PPN/diskon/ongkir/Grand Total, pembulatan, atau format cetak.

## 1. Status akses produksi
Workspace ini **tidak memiliki akses produksi**: hanya `.env` lokal yang menunjuk database pengembangan (`127.0.0.1` / `production_management` — nama ini adalah database **pengembangan**, jangan tertukar dengan produksi), tidak ada `.env.production`, konfigurasi deploy, atau koneksi tambahan. Tidak ada pemeriksaan produksi yang dilakukan; data pengembangan **tidak** dipakai sebagai pengganti. Seluruh langkah di bawah dijalankan oleh operator produksi yang berwenang.

## 2. Preflight read-only (operator)
Jalankan dalam sesi `psql` read-only: `BEGIN TRANSACTION READ ONLY;` … `ROLLBACK;`
```sql
-- 1. Identitas & versi
SELECT current_database(), inet_server_addr(), inet_server_port(), current_user, version();
-- 2. Status migration & batch
SELECT batch, count(*) FROM migrations GROUP BY batch ORDER BY batch;
SELECT * FROM migrations WHERE migration = '2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts'; -- harus 0 baris
-- 3. Struktur
SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns
 WHERE (table_name, column_name) IN (('invoices','job_sheet_id'),('receipts','invoice_id'));
SELECT conrelid::regclass, conname, pg_get_constraintdef(oid) FROM pg_constraint
 WHERE conrelid IN ('invoices'::regclass, 'receipts'::regclass) AND contype IN ('u','f','p');
SELECT tablename, indexname FROM pg_indexes WHERE tablename IN ('invoices','receipts');
-- 4. Ukuran & jumlah
SELECT relname, n_live_tup, pg_size_pretty(pg_total_relation_size(relid)) FROM pg_stat_user_tables WHERE relname IN ('invoices','receipts');
SELECT (SELECT count(*) FROM invoices) AS invoices, (SELECT count(*) FROM receipts) AS receipts;
-- 5. Duplikat (harus 0 baris)
SELECT job_sheet_id, count(*) FROM invoices GROUP BY 1 HAVING count(*) > 1;
SELECT invoice_id, count(*) FROM receipts GROUP BY 1 HAVING count(*) > 1;
-- 6. NULL & yatim (harus 0)
SELECT count(*) FROM invoices WHERE job_sheet_id IS NULL;
SELECT count(*) FROM receipts WHERE invoice_id IS NULL;
SELECT count(*) FROM invoices i LEFT JOIN job_sheets j ON j.id = i.job_sheet_id WHERE j.id IS NULL;
SELECT count(*) FROM receipts r LEFT JOIN invoices i ON i.id = r.invoice_id WHERE i.id IS NULL;
-- 7. Transaksi panjang / lock yang ada
SELECT pid, usename, state, now() - xact_start AS xact_age, left(query, 80)
 FROM pg_stat_activity WHERE datname = current_database() AND xact_start IS NOT NULL ORDER BY xact_age DESC;
SELECT l.relation::regclass, l.mode, l.granted, a.pid FROM pg_locks l JOIN pg_stat_activity a USING (pid)
 WHERE l.relation IN ('invoices'::regclass, 'receipts'::regclass);
```
Dari aplikasi produksi: `php artisan migrate:status` → **hanya** migration target yang Pending (migration lain Pending = konflik, NO-GO).
Hasil duplikat/NULL/yatim **tidak boleh diperbaiki otomatis** — catat ID dokumen saja (tanpa data customer), rekonsiliasi lewat proses Finance resmi, ulangi preflight.

## 3. Backup (operator, setelah otorisasi)
1. Penanggung jawab backup ditetapkan; catat nama, waktu mulai/selesai.
2. Ruang: `df -h <lokasi backup>` ≥ 3 × ukuran database (`SELECT pg_size_pretty(pg_database_size(current_database()));`).
3. `pg_dump -Fc -h <host> -U <user> -d <db_produksi> -f <lokasi_aman>/pms-prod-pre-unique-$(date +%Y%m%d-%H%M%S).dump` dengan `pg_dump` versi ≥ server; password lewat `~/.pgpass`/variabel lingkungan, tidak diketik di argumen.
4. Verifikasi: exit 0; `pg_restore --list <file>` exit 0 dan memuat `TABLE DATA public invoices` & `receipts`; catat ukuran dan SHA-256.
5. Uji pulih pada server non-produksi yang disetujui (`createdb pms_restore_check && pg_restore -d pms_restore_check <file>`), bandingkan jumlah baris `invoices`/`receipts`, lalu hapus database uji pulih itu. Jangan menyalin dump ke lingkungan yang tidak disetujui.
6. Simpan dump terenkripsi/akses terbatas (mode 600); jangan hapus backup lama.

## 4. Penilaian locking
- `ALTER TABLE … ADD CONSTRAINT … UNIQUE` mengambil **ACCESS EXCLUSIVE** pada `invoices` lalu `receipts` (semua baca/tulis tertahan), membangun index unik, dan menahan lock sampai **commit** transaksi migration (PostgreSQL menjalankan migration Laravel dalam satu transaksi DDL).
- Durasi bergantung ukuran tabel produksi yang **belum diketahui** — estimasi belum dapat ditentukan sampai preflight §2.4. Angka pengembangan (42,58 ms, 0 baris) **bukan** estimasi produksi.
- Risiko utama: **lock queue** — bila ada transaksi lain yang memegang lock di tabel tersebut, `ALTER` menunggu, dan semua request baru ikut antre di belakangnya. `lock_timeout = 5s` membatasi tunggu ini: setelah 5 detik migration gagal dan seluruh transaksi DDL di-rollback tanpa perubahan.
- Dampak ke aplikasi: request invoice/kuitansi tertahan selama build index (singkat untuk tabel kecil) atau maksimal 5 detik saat timeout; tidak ada kehilangan data.
- **Batal (NO-GO hari itu)** bila: ada transaksi > 60 detik di database, ukuran tabel di luar perkiraan (mis. > 1 juta baris → rencanakan ulang dengan `CREATE UNIQUE INDEX CONCURRENTLY` sebagai perubahan terpisah yang perlu ditinjau), atau timeout terjadi 2 kali.

## 5. Runbook eksekusi (hanya setelah GO tertulis)
1. Konfirmasi persetujuan operator & jendela pemeliharaan; umumkan ke Finance; hentikan sementara proses Finance yang sedang menerbitkan invoice/kuitansi.
2. Backup §3 selesai & terverifikasi.
3. Preflight §2 lengkap, semua hasil bersih; catat `invoices`/`receipts` count dan `migrate:status`.
4. Cek sesi §2.7 tepat sebelum eksekusi.
5. Dry run: `php artisan migrate --pretend --path=database/migrations/2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts.php` → hanya 2 query preflight + 2 `ALTER TABLE … ADD CONSTRAINT … UNIQUE`.
6. Eksekusi terarah: `PGOPTIONS='-c lock_timeout=5s' php artisan migrate --force --path=database/migrations/2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts.php`. Jangan pakai `migrate` tanpa `--path`, `migrate:fresh`, `db:seed`. Gagal/timeout → **jangan retry otomatis**; catat pesan, kembali ke §4.
7. Verifikasi (read-only): `migrate:status` = Ran + catat **batch**; kedua constraint ada di `pg_constraint` dengan definisi tepat; FK & index lain tidak berubah; count `invoices`/`receipts` sama dengan langkah 3.
8. Smoke test: login Finance → daftar Invoice & Kuitansi tampil; buka cetak satu invoice dan satu kuitansi lama (tampil sama); login customer → daftar tagihan tampil. Jangan membuat dokumen uji di produksi.
9. Monitoring 30–60 menit: log aplikasi (`storage/logs`), error 5xx, dan `pg_stat_activity` untuk lock tertahan.
10. Tutup jendela pemeliharaan; dokumentasikan hasil.

## 6. Rollback & recovery
Semantik Laravel 13.44.1 (`Migrator::rollback`): kandidat = batch terakhir (atau `--step`/`--batch`), lalu `--path` menyaring — file di luar path dilewati sebagai "Migration not found" dan **tidak** dijalankan. Batch produksi akan berbeda dari pengembangan (pengembangan batch 4, database uji batch 2), maka:
1. Baca batch target: `SELECT batch FROM migrations WHERE migration = '2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts';`
2. `php artisan migrate:rollback --pretend --path=<file migration> --batch=<B>` → harus **hanya** `alter table "receipts" drop constraint "receipts_invoice_id_unique"` dan `alter table "invoices" drop constraint "invoices_job_sheet_id_unique"` (terverifikasi di database uji). Bila tampil hal lain → STOP.
3. `php artisan migrate:rollback --force --path=<file migration> --batch=<B>`; verifikasi constraint hilang & count tidak berubah.
- **Alternatif manual (perlu ditinjau DBA sebelum dipakai):** `BEGIN; ALTER TABLE receipts DROP CONSTRAINT receipts_invoice_id_unique; ALTER TABLE invoices DROP CONSTRAINT invoices_job_sheet_id_unique; DELETE FROM migrations WHERE migration = '2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts'; COMMIT;`
- **Recovery:** `pg_restore` dari backup §3 hanya bila terjadi kerusakan data (tidak diharapkan; migration tidak menulis data), dengan persetujuan terpisah.

## 7. Integritas Finance
Migration hanya menambah constraint. Rumus Finance Polman, `LegacyInvoiceCalculator`, `LegacyTerbilang`, dan lima dokumen cetak tidak berubah (terakhir diubah `b53c7f3` / `efb0baf`; 14 paritas rumus + 41 paritas terbilang lulus).

## 8. Checklist GO/NO-GO (semua harus ✅ untuk GO)
| # | Kriteria | Status saat ini |
|---|---|---|
| 1 | Identitas database produksi terverifikasi (host, port, nama, versi) | ❌ belum (tidak ada akses) |
| 2 | Backup valid + uji pulih | ❌ belum |
| 3 | 0 duplikat `job_sheet_id` / `invoice_id` | ❌ belum diperiksa |
| 4 | 0 NULL & 0 relasi yatim | ❌ belum diperiksa |
| 5 | Hanya migration target yang Pending | ❌ belum diperiksa |
| 6 | Ukuran tabel diketahui & risiko lock dapat diterima | ❌ belum diketahui |
| 7 | Tidak ada transaksi panjang saat eksekusi | ❌ diperiksa saat eksekusi |
| 8 | Operator & penanggung jawab backup ditetapkan | ❌ belum |
| 9 | Jendela pemeliharaan disetujui & Finance diberi tahu | ❌ belum |
| 10 | Rollback terarah (`--path` + `--batch`) & recovery tersedia | ✅ prosedur siap & teruji di database uji |
| 11 | Kode yang dirilis = commit yang diuji (Laravel 235, Playwright 575, PG 21/21 & 8/8) | ✅ siap (belum di-push/deploy) |
**Keputusan saat ini: NO-GO.**
