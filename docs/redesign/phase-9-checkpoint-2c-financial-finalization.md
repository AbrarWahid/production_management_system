# Fase 9 · Checkpoint 2C — Finalisasi Integritas Finansial

Rumus Finance Polman tidak berubah (`LegacyInvoiceCalculator`, 14 kasus paritas JS tetap identik).

## Diterapkan
- **`payment_for` kuitansi:** teks dibuat server (`FinanceReceiptController::defaultPaymentFor`, logika lama dipindahkan tanpa perubahan) dan read-only di form; `store` kini menolak (422) teks yang berbeda. Alur UI tidak berubah.

## Menunggu persetujuan (tidak diubah)
1. **Nilai negatif / DP > Sub Total.** Validasi lama hanya `numeric`; input UI `type="number"` tanpa `min`. Tidak ada SOP, data historis (DB pengembangan 0 invoice), atau dokumen yang membuktikan nilai negatif dipakai sebagai penyesuaian resmi — tetapi juga tidak ada bukti larangannya. Usulan: `min:0` untuk DP/diskon/ongkir dan `down_payment ≤ Sub Total`. Dampak: rumus sama, hanya input tidak wajar ditolak.
2. **Prasyarat invoice.** UI: daftar antrean invoice hanya menampilkan Job Sheet yang memiliki Surat Jalan (`FinanceInvoiceController@index` `whereHas('deliveryOrder')`); quotation selalu `approved` karena PO hanya dibuat saat customer menyetujui. Backend tidak pernah mewajibkan keduanya (request langsung lolos; `InvoiceKnownGapsTest`). Usulan: wajibkan keduanya di `store`. Dampak: tidak ada pada alur UI normal.
3. **`amount_text` (terbilang).** Dihitung di browser (`Receipts/Create.jsx` `terbilang` + title case + " Rupiah") dari Grand Total dan read-only. Usulan: port fungsi terbilang ke PHP, uji paritas dengan output JS (0, desimal, ribuan, jutaan, miliaran, triliun, batas kolom), lalu tolak teks yang berbeda. Belum diterapkan karena format resmi untuk angka desimal/nol perlu dikonfirmasi dan port harus dibuktikan identik.

## Audit unique constraint (read-only, PostgreSQL pengembangan)
Duplikat `invoices.job_sheet_id`: 0; duplikat `receipts.invoice_id`: 0; kedua kolom `NOT NULL`; tidak ada soft delete; belum ada index unik. Proposal migration (BELUM dibuat/dijalankan):
```php
Schema::table('invoices', fn (Blueprint $t) => $t->unique('job_sheet_id'));
Schema::table('receipts', fn (Blueprint $t) => $t->unique('invoice_id'));
// down(): dropUnique(['job_sheet_id']) / dropUnique(['invoice_id'])
```
Prasyarat produksi: jalankan `SELECT job_sheet_id FROM invoices GROUP BY 1 HAVING count(*)>1` dan padanannya untuk receipts; migration gagal bila ada duplikat.

## Concurrency PostgreSQL
Tidak ada database test PostgreSQL khusus PMS (yang ada: `production_management` = pengembangan; database `*_test` lain milik proyek lain dan tidak digunakan). **Concurrency PostgreSQL belum diverifikasi.** Langkah yang diusulkan:
1. `CREATE DATABASE production_management_test;` (oleh admin DB).
2. `.env.testing.pgsql` dengan `DB_DATABASE=production_management_test`, `APP_ENV=testing`.
3. Test khusus (grup `pgsql-concurrency`) membuka dua proses PHP (`proc_open`) yang masing-masing memulai transaksi, mengunci baris Job Sheet/Invoice, dan menyisipkan; asersi tepat satu invoice/kuitansi, transaksi kedua tidak mengubah data, plus skenario rollback dan `lock_timeout`.
4. Jalankan: `php artisan test --env=testing.pgsql --group=pgsql-concurrency`.
