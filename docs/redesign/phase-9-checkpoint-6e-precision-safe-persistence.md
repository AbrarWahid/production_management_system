# Fase 9 · Checkpoint 6E — Precision-Safe Persistence: Verifikasi (IMPLEMENTASI DIHENTIKAN)

**Status: STOP sesuai §2/§8.** Verifikasi pra-implementasi menunjukkan `toFixed2(...)` mempertahankan nilai 15 digit dengan benar, **tetapi mengubah hasil legacy** untuk nominal normal dengan lebih dari dua desimal. Tidak ada kode aplikasi, rumus, cast, template, schema, atau data yang diubah.

Bukti: `php tests/Concurrency/pgsql/precision-verify.php` pada PostgreSQL terisolasi `production_management_test` (tabel sementara `numeric(15,2)`), hasil di `evidence/phase-9/pgsql-precision-verify.json`. Parameter yang benar-benar diikat ditangkap dengan `DB::listen`.

## 1–4. Reproduksi & bukti
| Input | Float PHP (shortest) | Teks PDO legacy (`precision=14`) | `toFixed2` | Tersimpan (legacy, float) | Tersimpan (string `toFixed2`) | Sama? |
|---|---|---|---|---|---|---|
| 999.999.999.999,99 | 999999999999.99 | 999999999999.99 | 999999999999.99 | 999999999999.99 | 999999999999.99 | ya |
| 1.000.000.000.000,01 | 1000000000000.01 | **1000000000000** | 1000000000000.01 | **1000000000000.00** | 1000000000000.01 | **perbaikan** |
| 1.000.000.000.000,02 | 1000000000000.02 | **1000000000000** | 1000000000000.02 | **1000000000000.00** | 1000000000000.02 | **perbaikan** |
| 1.234.567.890.123,45 | 1234567890123.45 | **1234567890123.4** | 1234567890123.45 | **1234567890123.40** | 1234567890123.45 | **perbaikan** |
| 9.999.999.999.999,98 / ,99 | sama | **10000000000000** | ,98 / ,99 | **EXCEPTION 22003** | ,98 / ,99 | **perbaikan** |
| 99.999.999.999,99 | sama | sama | sama | sama | sama | ya |
| 999.999.999.999,995 (jumlah) | 999999999999.995 | 999999999999.99 | 999999999999.99 | 999999999999.99 | 999999999999.99 | ya |
| 10.000.000.000.000,00 | — | 10000000000000 | 10000000000000.00 | 22003 | 22003 | ya (di luar kolom) |
| 4.110,89 / 0,1+0,2 / 0,125 / 1,005 | — | — | — | identik | identik | ya |
| **2,675** (qty × harga ber-3-desimal) | 2.675 | 2.675 | **2.67** | **2.68** | **2.67** | **BERBEDA (regresi)** |

Penjelasan 2,675: legacy mengirim teks `"2.675"` dan PostgreSQL membulatkan **desimal** half-up → 2,68; `toFixed2` membulatkan nilai **biner** (2,67499999…) → 2,67. Karena `products.*.unit_price` divalidasi `numeric` tanpa batas desimal (dan `total_price = qty × unit_price`), total baris ber-3-desimal dapat masuk ke `quotations.total_amount` dan `invoices.sub_total` — jadi Opsi A apa adanya **mengubah hasil tersimpan legacy** untuk nominal normal.

Temuan pendukung: kehilangan presisi legacy terjadi tepat mulai **|nilai| ≥ 10^12** (13 digit bulat; `precision=14` hanya menyisakan ≤ 1 digit desimal); di bawahnya teks legacy selalu memuat sen.

## 5–7. File, test, regression
Tidak ada file aplikasi yang berubah. Ditambahkan: `tests/Concurrency/pgsql/precision-verify.php`, `evidence/phase-9/pgsql-precision-verify.json`, dokumen ini. Test karakterisasi 6D tetap; tidak ada known gap yang ditutup.

## 8. Usulan revisi (butuh persetujuan)
| Opsi | Aturan parameter yang dikirim ke PostgreSQL | < 10^12 | ≥ 10^12 | Catatan |
|---|---|---|---|---|
| **A1** | `|x| < 1e12` → teks legacy `(string) $x` (byte-identik); `≥ 1e12` → `toFixed2($x)` | identik by construction | sen tepat (semantik `toFixed` seperti `grand_total`) | ambang eksplisit |
| **A2** | `|x| < 1e12` → teks legacy; `≥ 1e12` → teks desimal terpendek round-trip (`var_export`, serialize_precision −1) | identik | sen tepat; PostgreSQL membulatkan desimal half-up seperti legacy | semantik pembulatan paling dekat dengan legacy |
| A (asli) | selalu `toFixed2` | **berubah** (2,675 → 2,67) | sen tepat | tidak memenuhi syarat identik |
Kedua revisi: hanya `FinanceInvoiceController` (`sub_total`) dan `DpbQuotationController` (`total_amount`) + satu helper kecil; tanpa library, tanpa schema. Overflow kolom (≥ 10.000.000.000.000,00) tetap 22003 pada semua opsi — usulan terpisah: validasi 422 "Total quotation melebihi batas yang dapat disimpan" sebelum penulisan (tidak mengubah batas kolom, tanpa pembulatan/pemotongan).

## 9. Keputusan Finance pending
Perlakuan nominal dengan > 2 desimal (A1 vs A2 berbeda hanya untuk nilai ≥ Rp1 T dengan ≥ 3 desimal); keputusan terbilang (nol, desimal, < Rp1, maksimum) dari CP6A–6C.

## 10. Commit
Lihat laporan akhir (commit dokumentasi/verifikasi saja).
