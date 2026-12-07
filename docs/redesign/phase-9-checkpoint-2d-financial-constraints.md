# Fase 9 · Checkpoint 2D — Validasi Final, Unique Constraint & Concurrency PostgreSQL

Rumus Finance Polman tidak berubah (`LegacyInvoiceCalculator`; 14 kasus paritas JS + 4 skenario simpan tetap identik).

## Diterapkan (disetujui)
- **Nominal:** DP, diskon, ongkir `numeric|min:0|max:9999999999999.99` (`INF`/`NaN`/teks ditolak); DP ≤ Sub Total (dihitung server). Tanpa batas maksimum diskon/ongkir baru.
- **Prasyarat invoice** (di dalam lock Job Sheet): quotation `approved`, Surat Jalan milik Job Sheet tersebut ada, belum ada invoice; gagal → 422, rollback penuh.
- **`amount_text`:** `App\Support\LegacyTerbilang` = port byte-identik `terbilang()+toTitleCase()` (41 kasus paritas JS, termasuk spasi ganda lama "Dua Puluh  Juta", "Satu Juta", "Milyar"). Server menjadi sumber teks; beda → 422.
  - **Dihentikan (laporan):** JS lama tidak dapat menghasilkan format valid untuk nominal desimal ("… Undefined …"), < 1 (TypeError, halaman kuitansi error), 0 (kosong), ≥ 10^15 (" Rupiah"). Untuk nominal tersebut server mempertahankan perilaku lama; perlu keputusan format resmi Finance.
- **`payment_for`:** tetap dari server (2C), 422 bila beda, rollback.
- **Robustness:** `up`/`remarks` yang tidak dikirim tidak lagi menyebabkan error 500.
- **Migration** `2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts`: `invoices_job_sheet_id_unique`, `receipts_invoice_id_unique`; berhenti tanpa mengubah data bila ada duplikat; `down()` menghapus kedua index. Sesuai relasi `hasOne` yang sudah ada. **Belum dijalankan di PostgreSQL pengembangan/produksi.**

## Database uji
- SQLite in-memory (PHPUnit) dan `production_management_test` (PostgreSQL, dibuat dengan role non-superuser yang memiliki hak `CREATEDB`; kredensial dari `.env` lokal, tidak disimpan di repositori).
- Setup ulang: `DB_DATABASE=production_management_test APP_ENV=testing php artisan migrate --force`
- Jalankan: `php tests/Concurrency/pgsql/run.php` (bootstrap menolak database lain). Hasil: `evidence/phase-9/pgsql-concurrency.json`.

## Hasil concurrency PostgreSQL (dua+ proses PHP = koneksi independen) — 10/10
Invoice & kuitansi masing-masing: dua request bersamaan → tepat satu dokumen; request kedua menunggu lock (~1,26 dtk) lalu ditolak "sudah ada"; transaksi pertama rollback → kedua berhasil; `lock_timeout` → kegagalan terkendali (SQLSTATE 55P03) tanpa tulis; retry setelah sukses → ditolak. Rollback/reapply migration di database uji berhasil.
