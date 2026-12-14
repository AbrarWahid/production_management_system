# Fase 9 · Checkpoint 6E.2 — Implementasi A2 Precision-Safe Persistence

Commit implementasi: `da1b9f0`. `LegacyInvoiceCalculator`, `LegacyTerbilang`, rumus, cast model, schema, migration, data, model `Payment`, dan kedua template cetak tidak berubah (diff kosong sejak `3b3bcd9`).

## 1. Ringkasan
Dua titik penyimpanan memakai A2: `invoices.sub_total` (`FinanceInvoiceController`) dan `quotations.total_amount` (`DpbQuotationController` store & update). Di bawah Rp1 T parameter identik byte demi byte dengan legacy; mulai Rp1 T dikirim teks desimal terpendek round-trip sehingga sen tidak hilang dan PostgreSQL tetap membulatkan seperti legacy. Overflow `total_amount` (SQLSTATE 22003) kini 422 tanpa data parsial.

## 2. File yang berubah
| File | Perubahan |
|---|---|
| `app/Support/DecimalColumnParam.php` (baru) | helper representasi parameter |
| `app/Http/Controllers/FinanceInvoiceController.php` | `'sub_total' => DecimalColumnParam::fromFloat($calc['sub_total'])` (1 baris + import) |
| `app/Http/Controllers/DpbQuotationController.php` | `total_amount` via helper (store & update); store/update dibungkus `guardTotalOverflow()`; update kini dalam `DB::transaction` |
| `tests/Feature/DecimalColumnParamTest.php` (baru, 26) | unit helper |
| `tests/Concurrency/pgsql/precision-persistence.php` (baru, 48 pemeriksaan) | verifikasi lewat controller nyata di PostgreSQL terisolasi |

## 3. Helper A2
`DecimalColumnParam::fromFloat(int|float)`: integer dikembalikan apa adanya; float tidak finite → `InvalidArgumentException` (tidak diubah menjadi nominal buatan); `|x| < 1e12` → `(string) $x` (teks legacy); selain itu `var_export($x, true)` (bisa berupa notasi ilmiah, diterima `numeric`). Tidak menghitung ulang, tidak membulatkan, tidak mengubah float.

## 4–6. Bukti parameter PDO & hasil PostgreSQL (`evidence/phase-9/pgsql-precision-persistence.json`)
Acuan: < 1e12 = hasil penyimpanan legacy (float diikat ke tabel sementara); ≥ 1e12 = `round(input-string::numeric, 2)`.
| Input | Param PDO quotation/invoice | Tersimpan | Acuan | Sebelum (legacy) |
|---|---|---|---|---|
| 0 / 0,01 / 0,50 / 1 | '0' / '0.01' / '0.5' / '1' | 0.00 / 0.01 / 0.50 / 1.00 | sama | sama |
| 1,005 / 2,675 | '1.005' / '2.675' | 1.01 / 2.68 | sama | sama |
| 4.110,89 / 999.999,99 / 999.999.999.999,99 | teks legacy | identik | sama | sama |
| 999.999.999.999,995 | '999999999999.99' | 999999999999.99 | sama (pembulatan ganda legacy dipertahankan) | sama |
| 1 T + 0,01 / 0,02 | '1000000000000.01' / '.02' | .01 / .02 | sama | **.00** |
| 1 T + 0,005 / 0,015 / 0,025 | teks 3 desimal | .01 / .02 / .03 | sama | **.00** |
| 1.234.567.890.123,45 / ,455 | '…123.45' / '…123.455' | .45 / .46 | sama | **.40 / .50** |
| 9.999.999.999.999,98 / ,99 / ,994 | teks terpendek | .98 / .99 / .99 (quotation) | sama | **22003 (500)** |
Invoice: `sub_total` tersimpan = acuan; `dpp`, `tax_ppn`, `grand_total`, `amount` tersimpan **identik dengan keluaran kalkulator**. Untuk produk ≥ 9.999.999.999.999,98 Grand Total (dengan PPN) melebihi kolom → validasi 422 yang sudah ada, tidak berubah. Sapuan 5.000 tie (CP6E.1) lewat helper: **0** selisih dari acuan saat float memuat digit input.

## 7. Overflow
`guardTotalOverflow()` menangkap hanya `QueryException` SQLSTATE `22003`, lalu memastikan penyebabnya `total_amount` dengan `select cast(? as numeric(15,2))` atas parameter yang sama; bila ya → `ValidationException` `products`: "Total quotation melebihi batas yang dapat disimpan." (redirect dengan error, kontrak Inertia yang sama; ditampilkan editor sebagai `errors.products`). Error lain di-rethrow. Diuji (store & update): 9.999.999.999.999,996 (membulat ke 10^13), 10.000.000.000.000,00, 12.345.678.901.234,56 → 422, jumlah quotation tetap, baris yang di-update tidak berubah. Keterbatasan: probe "error database lain" tertangkap validasi `unique` Laravel sebelum mencapai database; jalur rethrow error non-22003 diverifikasi melalui tinjauan kode.

## 8. Test & perubahan assertion
Baru: `DecimalColumnParamTest` (26), harness `precision-persistence.php` (48). Tidak ada assertion lama yang diubah: `DecimalCastPrecisionCharacterizationTest` (known-gap) tetap benar karena mengkarakterisasi perilaku PHP/PDO untuk float mentah — aplikasi kini tidak lagi mengirim float ≥ 1e12 di dua titik ini.

## 9–10. Regression
| Suite | Hasil |
|---|---|
| Laravel | 366/366 (3.231 asersi) — termasuk InvoiceCalculationBaseline 11, InvoiceSecurity 94, InvoicePaymentFlow 4, TerbilangCharacterization 32, TerbilangServerAuthoritative 23, DecimalCastPrecision 22, DocumentUniqueness 4 |
| PostgreSQL concurrency / unique constraint / precision persistence | 21/21 · 8/8 · 48/48 |
| Playwright penuh (Finance, mutation, a11y, responsif, visual, cetak) | 577 lulus, 0 gagal, 38 skipped |
| axe | 44/44 |
| Visual & cetak | 0 baseline berubah; lima dokumen 0 piksel |
| build / npm audit / composer audit | lulus / 0 / 0 |
Database pengembangan (read-only): 29 migration, 0 invoice, 0 quotation — tidak berubah.

## 11. Risiko residual
Digit yang sudah hilang sebelum nilai menjadi float tidak dapat dipulihkan; pembulatan ganda legacy < Rp1 T dipertahankan; ambang Rp1 T terikat `precision=14` (konfigurasi PHP produksi yang berbeda mengubah perilaku legacy & ambang); di database selain PostgreSQL (mis. SQLite) pembacaan decimal tetap lewat float; perhitungan lain yang memakai float (`(float)` di kalkulator/kontroler) tidak diubah.

## 12. Keputusan Finance pending
Format terbilang (nol, desimal, < Rp1, maksimum, kesamaan invoice–kuitansi, cetak ulang invoice lama); migration unique constraint produksi (NO-GO sampai preflight); FK vendor `cascadeOnDelete`.
