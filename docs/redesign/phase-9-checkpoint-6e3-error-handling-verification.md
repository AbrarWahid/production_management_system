# Fase 9 · Checkpoint 6E.3 — Verifikasi Error Handling Penyimpanan Quotation (TEST-ONLY)

Tidak ada kode aplikasi yang diubah. Test: `tests/PgsqlIntegration/QuotationDatabaseErrorHandlingTest.php` (di luar suite default; jalankan `./vendor/bin/phpunit tests/PgsqlIntegration`), memakai HTTP test client Laravel terhadap PostgreSQL terisolasi `production_management_test`. Error database terkontrol berasal dari trigger **sementara** (`cp6e3_probe`) yang dibuat di `setUp` dan dihapus di `tearDown` (terverifikasi: 0 trigger tersisa).

## 1–4. Skenario & hasil
| Skenario | SQLSTATE aktual (dari PostgreSQL) | Respons HTTP | Pesan overflow? | Data |
|---|---|---|---|---|
| Store, trigger `check_violation` | **23514** | **500** (di-rethrow) | tidak | jumlah quotation tetap |
| Update, trigger `check_violation` | **23514** | **500** | tidak | baris identik |
| Store, 22003 dari sumber lain (cast di trigger; `total_amount` muat) | **22003** | **500** (pemeriksaan ulang `numeric(15,2)` atas `total_amount` = muat → rethrow) | tidak | jumlah tetap |
| Update, 22003 dari sumber lain | **22003** | **500** | tidak | baris identik |
| Store overflow 9.999.999.999.999,996 / 10.000.000.000.000,00 / 12.345.678.901.234,56 | 22003 (`total_amount`) → validasi | **302** redirect ke halaman asal + error session `products` | ya | jumlah tetap |
| Update overflow (3 nilai) | sama | **302** + error `products` | ya | baris identik |
| Store overflow, header Inertia (`X-Inertia`) | sama | **302** + error session (Inertia menampilkan `errors.products` di editor) | ya | — |
| Store overflow, klien JSON (`postJson`) | sama | **302** + error session (bukan 422 JSON) | ya | jumlah tetap |
| Maksimum yang muat 9.999.999.999.999,99 (store & update) | — | 302 sukses | — | tersimpan persis |
**Bukti mencapai database:** `test_the_errors_really_come_from_postgresql` menjalankan request tanpa exception handling dan menangkap `QueryException` dengan SQLSTATE 23514/22003 — kode yang hanya dapat berasal dari PostgreSQL; overflow asli tertangkap sebagai `ValidationException` setelah PostgreSQL menolak `total_amount`.
**Rollback:** store (dalam `DB::transaction`) tidak menambah baris; update (kini dalam `DB::transaction`) meninggalkan baris byte-identik (`assertEquals` seluruh kolom).

## Temuan
- Penanganan 22003 **tidak** menyembunyikan error lain: 23514 dan 22003 dari sumber lain di-rethrow (500).
- **Status HTTP validasi:** aplikasi mengembalikan **302 redirect** dengan error session — juga untuk klien JSON — karena `bootstrap/app.php` mengatur `shouldRenderJsonWhen(fn ($request) => $request->is('api/*'))` dan rute quotation berada di luar `api/*`. Ini perilaku aplikasi yang sudah ada (konsisten dengan validasi lain), dikarakterisasi oleh test, tidak diubah. "HTTP 422" pada CP6E.2 berarti `ValidationException` Laravel; untuk halaman web/Inertia wujudnya redirect 302.

## 6. Hasil pengujian
| Suite | Hasil |
|---|---|
| PgsqlIntegration (baru) | 16/16 (67 asersi) |
| Laravel full | 366/366 (3.231 asersi) — DecimalColumnParam 26, InvoiceSecurity 94 |
| PostgreSQL precision persistence / concurrency / unique constraint | 48/48 · 21/21 · 8/8 |
| Playwright penuh | tidak dijalankan ulang — tidak ada perubahan kode aplikasi; baseline terakhir 577 lulus, 0 gagal, 38 skipped (commit `aebb60f`) |
Database pengembangan tidak tersentuh (0 quotation).

## 7. Perubahan file
Hanya `tests/PgsqlIntegration/QuotationDatabaseErrorHandlingTest.php` dan dokumen ini.

## 8. Risiko residual
Error non-22003 muncul sebagai 500 generik ke pengguna (perilaku Laravel standar, di-log); klien JSON di luar `api/*` menerima redirect, bukan 422 JSON; test PgsqlIntegration tidak ikut suite default sehingga harus dijalankan eksplisit.
