# Fase 9 · Checkpoint 7B — Desain & Verifikasi Migration RESTRICT FK Vendor

Tidak ada migration permanen, kode aplikasi, model, route, UI, atau data yang diubah. DDL hanya dijalankan sementara di PostgreSQL terisolasi `production_management_test` dan dikembalikan ke CASCADE (terverifikasi). Skrip: `tests/Concurrency/pgsql/vendor-restrict.php`; bukti: `evidence/phase-9/pgsql-vendor-restrict.json`.

## 1. Constraint sebelum / sesudah (katalog `pg_constraint`)
| Atribut | Baseline (dev & test) | Sesudah RESTRICT | Sesudah rollback |
|---|---|---|---|
| `outbound_pos_vendor_id_foreign` | `FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE` | `… ON DELETE RESTRICT` | identik baseline |
| `vendor_quotations_vendor_id_foreign` | `… ON DELETE CASCADE` | `… ON DELETE RESTRICT` | identik baseline |
| ON UPDATE / MATCH | NO ACTION / SIMPLE | sama | sama |
| Deferrable / validated | tidak / ya | sama | sama |
| Kolom | `vendor_id` NOT NULL → `vendors.id` | sama | sama |
| Index pada `vendor_id` | **tidak ada** (Laravel `foreignId` di PostgreSQL tidak membuat index) | sama | sama |
Perbandingan otomatis: hanya `confdeltype` (c → r) yang berubah; rollback `==` baseline untuk semua atribut. Dependensi migration: dibuat di `2026_07_21_031255_create_vendor_quotations_table` dan `…031259_create_outbound_pos_table`; tidak ada migration lain yang menyentuh constraint ini.

## 2–4. Matriks pengujian (setiap kasus dalam savepoint yang di-rollback)
| Kasus | Hasil | SQLSTATE |
|---|---|---|
| A. Vendor tanpa relasi | **terhapus** | — |
| B. Hanya `vendor_quotations` | **ditolak** | **23001** (restrict_violation) |
| C. Hanya `outbound_pos` | ditolak | 23001 |
| D. Keduanya | ditolak | 23001 |
| E. PO selesai & dibayar (SQL dan `Vendor::delete()`) | ditolak; PO, status bayar, Job Sheet, DO, invoice utuh | 23001 |
| F. Hapus PO Vendor langsung | berhasil (tidak ada FK ke `outbound_pos`); Job Sheet & vendor tetap | — |
| G. Hapus Job Sheet | berhasil; CASCADE lain tetap: PO Vendor, DO, invoice ikut terhapus (3→2, 1→0, 1→0); vendor tetap | — (tidak diubah) |
| H. Ganti vendor PO C → A, lalu hapus C | berhasil (C tak lagi direferensikan) | — |
| H. Ganti vendor PO ke id tidak ada | ditolak | 23503 |
| H. Ubah `vendors.id` yang direferensikan | ditolak (ON UPDATE NO ACTION tetap) | 23503 |
| I. Rollback ke CASCADE | identik baseline | — |
| J. Gagal di ALTER kedua (nama constraint salah) | seluruh transaksi batal; katalog tetap baseline | 42704 |
| `lock_timeout = 2s` saat transaksi lain membaca `outbound_pos` | migration gagal cepat setelah 2,0 s; katalog tetap baseline | 55P03 |
Data: hash md5 + jumlah baris tujuh tabel identik sebelum migration, sesudah migration, sesudah matriks, dan di akhir.

**Temuan SQLSTATE:** `ON DELETE RESTRICT` menghasilkan **23001**, bukan 23503. Varian `ON DELETE NO ACTION` (diuji, di-rollback) menghasilkan **23503**. Keduanya menolak penghapusan; NO ACTION diperiksa di akhir pernyataan (dan dapat dibuat deferrable), RESTRICT seketika. Laravel: `restrictOnDelete()` = RESTRICT (23001), `noActionOnDelete()` = NO ACTION (23503).

## 5–6. Rollback & atomicity
DDL kedua constraint dijalankan dalam satu transaksi; PostgreSQL DDL transaksional → kegagalan di tengah (J) atau timeout lock membatalkan keduanya, tidak ada kondisi setengah-termigrasi. Rollback = DDL yang sama dengan `ON DELETE CASCADE`.

## 7. Rancangan migration Laravel (belum dibuat)
```php
return new class extends Migration {
    // PostgreSQL migrations run inside one transaction by default ($withinTransaction = true).
    public function up(): void
    {
        DB::statement("SET LOCAL lock_timeout = '5s'");
        DB::statement('ALTER TABLE outbound_pos DROP CONSTRAINT outbound_pos_vendor_id_foreign, ADD CONSTRAINT outbound_pos_vendor_id_foreign FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT');
        DB::statement('ALTER TABLE vendor_quotations DROP CONSTRAINT vendor_quotations_vendor_id_foreign, ADD CONSTRAINT vendor_quotations_vendor_id_foreign FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT');
    }

    public function down(): void
    {
        DB::statement("SET LOCAL lock_timeout = '5s'");
        // same statements with ON DELETE CASCADE
    }
};
```
Nama constraint dipertahankan; DROP + ADD dalam satu `ALTER TABLE` per tabel. Untuk SQLite (test/E2E) DDL ini tidak berlaku → migration perlu guard `DB::getDriverName() === 'pgsql'` (SQLite memakai definisi tabel asli; perilaku hapus vendor tidak diuji di SQLite).

## 8. Risiko lock PostgreSQL
Lock yang tercatat dalam transaksi migration: **ACCESS EXCLUSIVE** pada `outbound_pos`, `vendor_quotations`, **dan `vendors`** (DROP CONSTRAINT menghapus trigger FK di tabel induk), plus SHARE ROW EXCLUSIVE. Selama transaksi, **baca dan tulis** ketiga tabel tertahan; ADD CONSTRAINT memvalidasi seluruh baris (tabel kecil → milidetik). Transaksi lain yang sedang terbuka (bahkan hanya membaca) memblokir migration; tanpa `lock_timeout` migration menunggu dan semua query baru ke tabel itu ikut antre. `lock_timeout` 5 s membuat migration gagal cepat (55P03) dan aman diulang. Alternatif `NOT VALID` + `VALIDATE CONSTRAINT` tidak mengurangi ACCESS EXCLUSIVE dari DROP; tidak diperlukan untuk ukuran data ini.

## 9. Preflight
1. Backup (`pg_dump -Fc`) dan uji restore, seperti CP5C.
2. Katalog: kedua constraint ada dengan definisi baseline persis (nama, kolom, CASCADE, NOT DEFERRABLE, validated).
3. `select count(*) from outbound_pos o left join vendors v on v.id = o.vendor_id where v.id is null` = 0 (dan sama untuk `vendor_quotations`) — harus 0 karena FK sudah valid.
4. Jendela pemeliharaan / beban rendah; cek `pg_stat_activity` untuk transaksi lama.
5. Pascamigration: `pg_get_constraintdef` = `… ON DELETE RESTRICT` untuk keduanya; jumlah baris tidak berubah; uji hapus vendor berelasi di dalam `BEGIN … ROLLBACK` → 23001.
6. Rollback: `php artisan migrate:rollback --step=1` (down → CASCADE), lalu verifikasi katalog.

## 10. Rekomendasi implementasi (CP7C, menunggu persetujuan)
Buat migration di atas (guard pgsql, `lock_timeout`), harness isolasi sebagai test persyaratan (23001), uji di `production_management_test`, lalu runbook pengembangan/produksi terpisah. Keputusan: pertahankan RESTRICT (23001, sesuai persetujuan) atau NO ACTION (23503); bila suatu saat ada endpoint hapus vendor, handler harus mengenali SQLSTATE yang dipilih.

## 11. Risiko residual
CASCADE lain tetap (Job Sheet → PO Vendor/DO/invoice/kuitansi; inquiry → vendor_quotations; rantai users/inquiries/quotations/POs); tidak ada index pada `vendor_id` (pemeriksaan RESTRICT memindai tabel anak — tidak signifikan pada ukuran sekarang); hasil test bukan bukti aman di produksi (beban, transaksi lama, ukuran data berbeda).

## 12. Pengujian
Baru: harness `vendor-restrict.php` — semua kasus A–J sesuai harapan, katalog & data akhir = baseline. Regression: Laravel 366/366 (3.231 asersi; LogistikTransition 18, PpcStatusTransition 27, DataProtection 21, RoleAccessMatrix 13); concurrency 21/21; unique 8/8; precision persistence 48/48; PgsqlIntegration 16/16 (67 asersi); reproduksi CASCADE CP7A masih identik (baseline test DB terpulihkan). Playwright tidak diulang (tidak ada perubahan aplikasi; baseline 577 lulus, 38 skipped). Database pengembangan: kedua FK tetap CASCADE, 29 migration, 2 vendor.
