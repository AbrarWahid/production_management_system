# Fase 9 · Checkpoint 5B — Migration Unique Constraint Finance di PostgreSQL Pengembangan

**Status: BERHASIL (pengembangan saja). Produksi belum disentuh.**

## Lingkungan terverifikasi
`APP_ENV=local`, koneksi `pgsql`, host `127.0.0.1`, port `5432`, database `production_management` (server melaporkan database & alamat yang sama), role lokal pemilik database, PostgreSQL 18.7. Test Laravel memakai SQLite `:memory:` (phpunit.xml), Playwright `database/e2e.sqlite`, harness PostgreSQL `production_management_test`.

## Backup
`~/pms-backups/production_management-pre-cp5b-20261208-162248.dump` (di luar repo, mode 600) — `pg_dump -Fc` 18.7 exit 0 (219 ms), 53.624 byte, `pg_restore --list` exit 0: 147 entri TOC, 20 tabel + 20 data tabel termasuk `invoices` & `receipts`. SHA-256 `b1dd468f493c77f3335a8943d4b8561d7c5b149c54390af5b1b2e45afd0c4cef`.

## Preflight (read-only, tepat sebelum migration)
Invoice 0, kuitansi 0; duplikat `job_sheet_id`/`invoice_id` 0; NULL 0; yatim 0; constraint target belum ada; sesi lain pada database 0; satu-satunya migration Pending = target; batch tertinggi 3. `PGOPTIONS='-c lock_timeout=5s'` terverifikasi (`SHOW lock_timeout` = 5s).

## Eksekusi
1. `php artisan migrate --pretend --path=database/migrations/2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts.php` → hanya 2 query preflight + 2 `ALTER TABLE … ADD CONSTRAINT … UNIQUE`.
2. Cek identitas (`local` + `production_management`) lalu `PGOPTIONS='-c lock_timeout=5s' php artisan migrate --force --path=<file di atas>` → **DONE 42,58 ms** (wall 327 ms), exit 0. Tanpa seeder, tanpa reset, tanpa retry.

## Verifikasi pascamigration
- `migrate:status`: target **Ran**, batch **4** (sendirian di batch-nya).
- Constraint ditambah: `invoices_job_sheet_id_unique` = `UNIQUE (job_sheet_id)`, `receipts_invoice_id_unique` = `UNIQUE (invoice_id)`; index ditambah: dua index pendukung dengan nama sama. Tidak ada constraint/index yang hilang, 0 perubahan kolom, 11 foreign key identik.
- Jumlah baris semua tabel sama; satu-satunya perubahan `migrations` 28 → 29.

## Rollback (tidak dijalankan di pengembangan)
Target sendirian di batch 4 → `php artisan migrate:rollback --path=<file migration>` (atau `--step=1`) hanya menjalankan `down()` migration ini, yang hanya `dropUnique` kedua constraint. Prosedur teruji di `production_management_test` (`unique-check.php` 8/8). Pemulihan penuh bila perlu: `pg_restore` dari backup di atas.
