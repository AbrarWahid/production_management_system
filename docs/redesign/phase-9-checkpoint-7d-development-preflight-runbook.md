# Fase 9 · Checkpoint 7D — Preflight Development & Runbook Migration RESTRICT FK Vendor

Status: PREFLIGHT + DOKUMENTASI. Migration **tidak** dijalankan di development maupun produksi. Preflight read-only: `php tests/Preflight/vendor-restrict-dev-preflight.php` (menolak database selain `production_management`; semua query dalam transaksi `READ ONLY` yang di-rollback; tanpa kredensial) → `evidence/phase-9/dev-vendor-restrict-preflight.json`.

## 1. Executive summary
Seluruh 8 pemeriksaan teknis preflight lulus: hanya migration 7C yang pending, kedua FK masih CASCADE dan identik dengan baseline 7C, tidak ada orphan, tidak ada transaksi/lock lain, tabel sangat kecil. **Blocker: belum ada backup terkini** — satu-satunya dump (`pre-cp5b`, 2026-12-08 23:22) terbaca tetapi dibuat sebelum constraint unik CP5B, dan restore rehearsal belum dilakukan. Rekomendasi: **NO-GO sampai backup baru dibuat dan restore rehearsal lulus**, lalu GO dengan runbook di bawah.

## 2. Identitas database development
`production_management`, PostgreSQL 18.7 (Ubuntu 18.7-0ubuntu0.26.04.1), `APP_ENV=local`, default `lock_timeout = 0` dan `statement_timeout = 0` (tidak terbatas).

## 3. Status migration
30 file, 29 tercatat (batch terakhir 4), pending tepat satu: `2026_12_09_000000_restrict_vendor_foreign_keys_on_delete`; tidak ada migration tercatat tanpa file.

## 4. Definisi constraint (development)
| Constraint | Definisi | ON UPDATE | MATCH | Deferrable | Validated | Kolom NOT NULL | Cocok baseline 7C |
|---|---|---|---|---|---|---|---|
| `outbound_pos_vendor_id_foreign` | `FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE` | NO ACTION | SIMPLE | tidak | ya | ya | ya |
| `vendor_quotations_vendor_id_foreign` | sama | NO ACTION | SIMPLE | tidak | ya | ya | ya |

## 5. Orphan
`outbound_pos` tanpa vendor: 0 · `vendor_quotations` tanpa vendor: 0.

## 6. Statistik tabel
| Tabel | Baris | Ukuran total |
|---|---|---|
| vendors | 2 (0 direferensikan) | 32 kB |
| outbound_pos | 0 | 48 kB |
| vendor_quotations | 0 | 32 kB |
| job_sheets | 0 | 48 kB |
| delivery_orders | 0 | 48 kB |
| invoices | 0 | 56 kB |
| receipts | 0 | 40 kB |
Hash md5 per tabel tersimpan di evidence sebagai pembanding pascamigration. Aktivitas lain di database: 0 sesi; lock asing pada tabel target: 0; prepared transaction: 0.

## 7. Risiko lock
- Migration mengambil **ACCESS EXCLUSIVE** pada `outbound_pos`, `vendor_quotations`, dan `vendors` (CP7B): **baca dan tulis** ketiga tabel tertahan sampai transaksi selesai (ms untuk ukuran ini).
- `lock_timeout = '5s'` membatasi **lama menunggu setiap lock**, bukan durasi total migration; bila lock tidak didapat dalam 5 s → 55P03, transaksi batal tanpa perubahan (diverifikasi 5,01 s di test).
- Selama migration menunggu lock, query baru ke tabel itu ikut antre di belakangnya — itu sebabnya timeout pendek dan pemeriksaan transaksi panjang sebelum mulai.
- **Batalkan** bila ada transaksi > 60 s pada database, lock asing pada tabel target, atau 55P03 berulang. **Ulangi** setelah sesi penahan selesai (55P03 aman diulang; tidak ada perubahan parsial).

## 8. Backup readiness
Alat: `pg_dump`/`pg_restore` 18.7 (sama dengan server). Dump yang ada: `~/pms-backups/production_management-pre-cp5b-20261208-162248.dump` (mode 600, custom format, 162 entri TOC, 20 TABLE DATA, sha256 `b1dd468f493c77f3…`) — **terbaca tetapi usang** (tanpa `invoices_job_sheet_id_unique`/`receipts_invoice_id_unique`). Prosedur backup baru (menunggu persetujuan):
```
pg_dump -Fc -d production_management -f ~/pms-backups/production_management-pre-cp7d-$(date +%Y%m%d-%H%M%S).dump
chmod 600 <file>; pg_restore --list <file> | grep -E "vendor_id_foreign|_unique"   # harus memuat kedua FK + kedua unique CP5B
sha256sum <file>                                                                    # catat di laporan
```
Kredensial dari `~/.pgpass`/lingkungan, tidak dicetak; file disimpan di direktori `~/pms-backups` (700).

## 9. Restore readiness
Belum dilakukan (blocker). Rehearsal yang diusulkan pada database scratch terisolasi (bukan development, bukan `production_management_test` yang dipakai harness): `createdb production_management_restore_check` → `pg_restore -d production_management_restore_check --no-owner <file>` → bandingkan jumlah baris + hash tabel dan definisi constraint dengan preflight → `dropdb`. Recovery bila migration merusak schema: hentikan aplikasi, restore dump ke database baru, verifikasi, lalu tukar nama database — tidak pernah restore di atas database yang sedang dipakai.

## 10. Runbook penerapan (setelah persetujuan)
1. `php tests/Preflight/vendor-restrict-dev-preflight.php` → semua `checks` true; konfirmasi `db = production_management`.
2. Konfirmasi backup baru + `pg_restore --list` + sha256 (bagian 8) dan restore rehearsal lulus.
3. Konfirmasi tidak ada transaksi panjang/lock asing (bagian `activity`/`locks_on_target_tables` kosong).
4. Konfirmasi kedua FK masih CASCADE (`matches_7c_baseline` true).
5. Jalankan **hanya** migration 7C: `php artisan migrate --path=database/migrations/2026_12_09_000000_restrict_vendor_foreign_keys_on_delete.php` (tambahkan `--force` hanya di lingkungan production). `--path` membatasi ke file itu walau ada migration lain pending; **jangan** jalankan `php artisan migrate` tanpa `--path`. **Jangan** memakai `--pretend`: migration ini sengaja gagal di mode pretend (tidak ada transaksi) — diverifikasi di test, tanpa perubahan.
6. Verifikasi: `pg_get_constraintdef` kedua constraint = `… ON DELETE RESTRICT`, atribut lain sama (jalankan ulang preflight: `matches_7c_baseline` menjadi false hanya karena RESTRICT; definisi lain dicek manual).
7. Verifikasi jumlah baris + md5 tujuh tabel identik dengan evidence preflight.
8. Verifikasi `migrations`: baris `2026_12_09_000000_…` tercatat di batch baru (5); pending = [].
9. Smoke test (bagian 12).
10. Catat hasil, waktu, sha256 backup di laporan checkpoint.

## 11. Runbook rollback
- **Kapan:** constraint tidak menjadi RESTRICT dengan benar, aplikasi gagal karena constraint (tidak diharapkan — aplikasi tidak menghapus vendor), atau keputusan bisnis membatalkan.
- **Cara (diperbarui CP7E):** baca dulu batch 7C: `select batch from migrations where migration = '2026_12_09_000000_restrict_vendor_foreign_keys_on_delete'`, lalu `php artisan migrate:rollback --path=database/migrations/2026_12_09_000000_restrict_vendor_foreign_keys_on_delete.php --batch=<batch itu>`. `--path` saja **tidak cukup**: Laravel memilih batch terakhir lalu hanya menjalankan `down()` untuk file di `--path`; bila migration lain sudah berjalan sesudah 7C, perintah itu berakhir exit 0 dengan "Migration not found" dan **tidak me-rollback apa pun** (dibuktikan `tests/Concurrency/pgsql/rollback-path-audit.php`). Migration lain di batch yang sama dilewati (tetap tercatat). Selalu verifikasi sesudahnya: baris 7C hilang dari `migrations` dan kedua FK CASCADE. `down()` mengecek definisi RESTRICT lalu mengembalikan CASCADE secara atomik.
- **Bukti:** migration tidak lagi tercatat; kedua definisi kembali persis baseline; jumlah baris + md5 identik.
- **Risiko:** rollback **mengaktifkan kembali** penghapusan berantai PO Vendor dan rekomendasi vendor — bukan kondisi aman; hanya sementara.
- **Bila rollback gagal** (55P03: ulangi setelah sesi penahan selesai; definisi tak terduga: hentikan, jangan ubah manual) → eskalasi ke operator DB; pemulihan dari backup sesuai bagian 9. Rollback tidak menyelesaikan kerusakan data (yang memang tidak diharapkan karena migration tidak menyentuh data).

## 12. Smoke test pascamigration
Katalog: kedua `… ON DELETE RESTRICT`. Aplikasi: login staf Logistik → daftar/form PO Vendor, Finance → Pembayaran Vendor, DPB → detail inquiry (200). Perilaku: development tidak memiliki vendor yang direferensikan, sehingga uji tolak (23001) butuh data sementara dalam `BEGIN … ROLLBACK` — **hanya dengan persetujuan terpisah**; bukti perilaku sudah ada dari harness test (19/19).

## 13. Blocker
1. Backup development terkini belum dibuat (butuh persetujuan).
2. Restore rehearsal belum dilakukan (butuh persetujuan membuat database scratch).
3. Persetujuan eksplisit penerapan migration di development.

## 14. Go / No-Go
**NO-GO** saat ini (blocker 1–2). Secara teknis siap: preflight 8/8, migration terverifikasi 19/19 di test. Produksi: NO-GO terpisah — perlu preflight produksi sendiri; hasil development tidak berlaku otomatis.

## Pengujian (hasil aktual CP7D)
| Suite | Hasil |
|---|---|
| Preflight development (read-only) | 8/8 checks true, dijalankan dua kali; development tidak berubah (29 migration, CASCADE/CASCADE) |
| Laravel | 367/367 (3.235 asersi) |
| PostgreSQL concurrency / unique / precision / integration | 21/21 · 8/8 · 48/48 · 16/16 |
| Verifikasi migration 7C di test | 19/19 (lock_timeout 5,01 s); test DB kembali ke baseline |
| `--pretend` di test | gagal aman, tanpa perubahan |
Baseline sebelumnya: Laravel 367/367; Playwright 577 lulus, 38 skipped (tidak diulang — tidak ada perubahan aplikasi).
