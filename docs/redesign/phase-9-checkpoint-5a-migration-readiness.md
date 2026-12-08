# Fase 9 · Checkpoint 5A — Kesiapan Migration Unique Constraint Finance (AUDIT-ONLY)

Migration **belum** dijalankan di PostgreSQL pengembangan maupun produksi.

## Migration
`database/migrations/2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts.php` (dibuat CP2D, tidak diubah).
- `up()`: preflight duplikat `invoices.job_sheet_id` & `receipts.invoice_id` → `RuntimeException` tanpa mengubah data; lalu `invoices_job_sheet_id_unique` dan `receipts_invoice_id_unique`.
- `down()`: `dropUnique` kedua constraint (urutan terbalik). Tidak menyentuh data, FK, atau kolom.
- SQL yang dihasilkan Laravel (PostgresGrammar): `alter table "invoices" add constraint "invoices_job_sheet_id_unique" unique ("job_sheet_id")` (dan padanannya untuk receipts). Grammar PostgreSQL `transactions = true` → seluruh migration berjalan dalam **satu transaksi DDL** (all-or-nothing).
- Kesesuaian bisnis: `JobSheet::invoice()` dan `Invoice::receipt()` = `hasOne`; controller sudah memastikan satu dokumen per induk (CP2B/2D).

## Schema sebelum migration (PostgreSQL pengembangan, read-only, PG 18.7)
| Kolom | Tipe | Nullable | FK | Index |
|---|---|---|---|---|
| `invoices.job_sheet_id` | bigint | NO | `invoices_job_sheet_id_foreign` → `job_sheets(id)` ON DELETE CASCADE | **tidak ada** (hanya `invoices_pkey`, `invoices_invoice_number_unique`) |
| `receipts.invoice_id` | bigint | NO | `receipts_invoice_id_foreign` → `invoices(id)` ON DELETE CASCADE | **tidak ada** (hanya `receipts_pkey`) |
Status migration: 28 migration tercatat; migration ini **Pending**.

## Pemeriksaan data pengembangan (read-only)
Invoice 0, kuitansi 0; duplikat `job_sheet_id` 0; duplikat `invoice_id` 0; NULL 0; invoice yatim (tanpa Job Sheet) 0; kuitansi yatim (tanpa invoice) 0. Tidak ada data yang bertentangan.

## Validasi di `production_management_test` — 8/8 (`php tests/Concurrency/pgsql/unique-check.php`)
Constraint aktif (`UNIQUE (job_sheet_id)`, `UNIQUE (invoice_id)`); invoice & kuitansi kedua ditolak database (SQLSTATE 23505); transaksi gagal tidak meninggalkan perubahan parsial; rollback menghapus tepat dua constraint tanpa mengubah data (71 ms); migrate ulang 20 ms; migration berhenti saat ada duplikat dan data tetap utuh; database uji dikembalikan ke kondisi termigrasi. Bukti: `evidence/phase-9/pgsql-unique-check.json`.

## Risiko
| Risiko | Penilaian | Mitigasi |
|---|---|---|
| Duplikat di data produksi | belum diketahui (tidak ada akses) | preflight query; migration berhenti sendiri tanpa mengubah data |
| Lock: `ALTER TABLE … ADD CONSTRAINT UNIQUE` mengambil **ACCESS EXCLUSIVE** pada `invoices`/`receipts` (baca & tulis tertahan) selama index dibangun, ditahan sampai commit | tabel kecil → milidetik; risiko utama adalah **antre di belakang transaksi panjang** | jalankan saat sepi; `SET lock_timeout = '5s'` agar gagal cepat, bukan memblokir aplikasi |
| Aplikasi menulis saat migration | tertahan sesaat, lalu lanjut | jendela pemeliharaan singkat di produksi |
| Rollback | `down()` hanya drop constraint | teruji di database uji |
| FK cascade vendor/rantai dokumen | tidak terkait migration ini | tetap dicatat terpisah |

## Rencana penerapan — PostgreSQL pengembangan (`production_management`)
1. `pg_dump -Fc production_management > backup-dev-$(date +%F).dump` (simpan di luar repo).
2. Preflight read-only: `SELECT job_sheet_id FROM invoices GROUP BY 1 HAVING count(*)>1;` dan `SELECT invoice_id FROM receipts GROUP BY 1 HAVING count(*)>1;` → harus 0 baris.
3. `php artisan migrate:status` → hanya migration ini yang Pending.
4. `php artisan migrate --path=database/migrations/2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts.php` (tanpa jendela khusus; data 0 baris).
5. Verifikasi: `pg_constraint` memuat kedua constraint; `migrate:status` = Ran; `php artisan test` + smoke.
6. Rollback bila perlu: `php artisan migrate:rollback --path=<file migration>`.

## Rencana penerapan — produksi
1. **Persetujuan & jadwal** jendela pemeliharaan singkat (jam sepi Finance); umumkan ke Finance.
2. **Backup penuh terverifikasi** (`pg_dump -Fc` + uji `pg_restore --list`), catat waktu.
3. **Preflight read-only** dua query duplikat + NULL + yatim. **Berhenti** bila ada hasil: rekonsiliasi manual lewat proses Finance resmi (tidak ada penghapusan otomatis), lalu ulangi preflight.
4. `php artisan migrate:status` → pastikan tidak ada migration lain yang Pending tak terduga; **berhenti** bila ada.
5. Cek transaksi panjang: `SELECT pid, now()-xact_start FROM pg_stat_activity WHERE state <> 'idle' ORDER BY 2 DESC;` — tunggu/berhenti bila ada transaksi lama pada tabel Finance.
6. Jalankan dengan batas lock: `PGOPTIONS='-c lock_timeout=5s' php artisan migrate --force --path=<file migration>`. Bila timeout → tidak ada perubahan (transaksi DDL di-rollback); ulangi di waktu lain.
7. **Verifikasi pascamigration:** kedua constraint ada; `migrate:status` = Ran; jumlah baris `invoices`/`receipts` sama dengan sebelum; uji asap: buka daftar invoice/kuitansi, cetak satu invoice dan satu kuitansi.
8. **Kriteria penghentian:** duplikat/NULL/yatim pada preflight, migration lain Pending, lock timeout berulang, error aplikasi setelah migration.
9. **Rollback:** `php artisan migrate:rollback --force --path=<file migration>` (hanya drop constraint). **Recovery** dari backup hanya bila terjadi kerusakan data (tidak diharapkan; migration tidak menulis data).

## Keputusan yang diperlukan
1. Persetujuan menjalankan migration di PostgreSQL pengembangan.
2. Persetujuan jadwal + jendela pemeliharaan produksi dan pihak yang menjalankan preflight/backup.
3. Nilai `lock_timeout` produksi (usulan 5 detik).
