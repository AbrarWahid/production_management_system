# Fase 9 · Checkpoint 6E.1 — Verifikasi Paritas Pembulatan A2 (AUDIT-ONLY)

Tidak ada kode aplikasi, kalkulator, terbilang, cast, schema, template, atau data yang diubah. Semua uji di PostgreSQL terisolasi `production_management_test` (tabel sementara `numeric(15,2)`).

## Pendekatan yang dibandingkan
| | Parameter yang dikirim PDO |
|---|---|
| Legacy | float PHP → teks `(string) $f` (`precision=14`) |
| A1 | `|f| < 1e12` → teks legacy; selain itu `LegacyInvoiceCalculator::toFixed2($f)` (pembulatan nilai biner) |
| A2 | `|f| < 1e12` → teks legacy; selain itu teks desimal terpendek round-trip `var_export($f, true)` → PostgreSQL membulatkan desimal half-up (mekanisme yang sama dengan legacy) |
Acuan eksak: `round(<input string>::numeric, 2)` di PostgreSQL — input tetap string, tanpa float.

## Matriks (`php tests/Concurrency/pgsql/rounding-parity.php` → `evidence/phase-9/pgsql-rounding-parity.json`)
| Input (string) | Float terpendek | Acuan eksak | Legacy (param → simpan) | A1 | A2 | Kelas |
|---|---|---|---|---|---|---|
| 2,675 | 2.675 | 2.68 | 2.675 → 2.68 | 2.68 | 2.68 | sebanding |
| 1,005 | 1.005 | 1.01 | 1.005 → 1.01 | 1.01 | 1.01 | sebanding |
| 0,125 | 0.125 | 0.13 | → 0.13 | 0.13 | 0.13 | sebanding |
| 0,135 | 0.135 | 0.14 | → 0.14 | 0.14 | 0.14 | sebanding |
| 99,995 | 99.995 | 100.00 | → 100.00 | 100.00 | 100.00 | sebanding |
| 0,005 | 0.005 | 0.01 | → 0.01 | 0.01 | 0.01 | sebanding |
| −2,675 | −2.675 | −2.68 | → −2.68 | −2.68 | −2.68 | sebanding |
| 999.999.999.999,995 | 999999999999.995 | 1000000000000.00 | 999999999999.99 → 999999999999.99 | 999999999999.99 | 999999999999.99 | sebanding (A1=A2=legacy; pembulatan ganda legacy dipertahankan) |
| 1.000.000.000.000,005 | sama | 1000000000000.01 | 1000000000000 → **.00** | .01 | .01 | legacy rusak |
| 1.000.000.000.000,015 | sama | .02 | → **.00** | .02 | .02 | legacy rusak |
| 1.000.000.000.000,025 | sama | .03 | → **.00** | .03 | .03 | legacy rusak |
| 1.000.000.000.000,01 | sama | .01 | → **.00** | .01 | .01 | legacy rusak |
| 1.234.567.890.123,45 | sama | .45 | 1234567890123.4 → **.40** | .45 | .45 | legacy rusak |
| 1.234.567.890.123,455 | sama | .46 | 1234567890123.5 → **.50** | .46 | .46 | legacy rusak |
| −1.000.000.000.000,015 | sama | −.02 | → **−.00** | −.02 | −.02 | legacy rusak |
| 9.999.999.999.999,985 | 9999999999999.984 (float tidak bisa memuat digit ke-3) | .99 | 10000000000000 → **ERR 22003** | .98 | .98 | legacy rusak; batas presisi input |
| 9.999.999.999.999,99 | sama | .99 | → **ERR 22003** | .99 | .99 | legacy rusak |
| 9.999.999.999.999,994 | sama | .99 | → **ERR 22003** | .99 | .99 | legacy rusak |
| 9.999.999.999.999,995 | 9999999999999.994 (float tidak bisa memuat digit ke-3) | 10000000000000.00 (melebihi kolom) | → ERR 22003 | .99 | .99 | batas presisi input |
| 10.000.000.000.000,00 | 10000000000000.0 | melebihi kolom | ERR 22003 | ERR 22003 | ERR 22003 | overflow |

## Sapuan tie setengah sen (`php tests/Concurrency/pgsql/rounding-sweep.php`, 5.000 nilai acak `xxx.xx5` di [10^12, 10^13), seed 6001)
| Ukuran | Hasil |
|---|---|
| Float masih memuat digit input | 4.697 |
| **A2 ≠ acuan eksak, saat float memuat digit input** | **0** |
| A1 ≠ acuan eksak, saat float memuat digit input | 2.216 |
| A2 ≠ acuan (seluruhnya) | 167 — semuanya kasus float yang sudah kehilangan digit ke-3 |
| A1 ≠ A2 | 2.216 |
Kesimpulan: A1 (pembulatan biner `toFixed2`) **memperkenalkan aturan pembulatan berbeda** dari PostgreSQL legacy pada nominal ≥ Rp1 T; A2 membulatkan persis seperti PostgreSQL membulatkan teks desimal, sama dengan mekanisme legacy.

## Kriteria keberhasilan A2
1. **Nominal yang sebelumnya benar tetap identik:** ya — untuk `|f| < 1e12` A2 mengirim teks legacy byte demi byte (semua baris "sebanding" identik).
2. **Kehilangan Rp0,01 diperbaiki:** ya (1 T+0,01; 1.234.567.890.123,45; dsb.) dan 22003 pada nilai yang masih muat hilang.
3. **Pembulatan desimal konsisten dengan PostgreSQL legacy:** ya — 0 selisih dari acuan eksak bila float memuat digit input; tidak ada pembulatan biner baru.
4. **Hasil perhitungan Finance tidak berubah:** ya — A2 hanya mengubah parameter penyimpanan `invoices.sub_total` dan `quotations.total_amount`; `LegacyInvoiceCalculator` (DPP, PPN, Grand Total, `amount`), nominal kuitansi, dan terbilang tetap memakai jalur yang sama.
5. **Dokumen historis tidak berubah:** ya — tidak ada penulisan ulang data; template cetak tidak disentuh.

## Overflow `numeric(15,2)` — rancangan 422 (belum diterapkan)
Nilai yang muat (≤ 9.999.999.999.999,99 setelah pembulatan PostgreSQL) tersimpan dengan A2; yang melebihi tetap 22003. Rancangan: jalankan penyimpanan quotation di `DB::transaction`, tangkap `QueryException` SQLSTATE `22003` dan ubah menjadi `ValidationException` 422 "Total quotation melebihi batas yang dapat disimpan." — pembulatan & batas tetap ditentukan PostgreSQL (tanpa logika pembulatan baru, tanpa pemotongan), transaksi di-rollback (tanpa data parsial). Invoice sudah menolak Grand Total di atas kapasitas (422).

## Risiko residual
- Input float yang **tidak memuat** digit ketiga (≥ ~Rp4,4 T dengan 3 desimal) — tidak dapat dipulihkan tanpa input desimal string; A2 tetap konsisten dengan nilai float yang diterima.
- Di bawah Rp1 T, pembulatan ganda legacy (14 digit lalu 2 desimal) dipertahankan sengaja — mis. 999.999.999.999,995 → ,99 (acuan eksak 1.000.000.000.000,00).
- Ambang `1e12` bergantung pada `precision=14`; perubahan ini di server mengubah perilaku legacy dan ambang.

## Rekomendasi final
**A2 memenuhi seluruh kriteria; A1 tidak** (A1 mengubah pembulatan pada 2.216/4.697 tie ≥ Rp1 T). Implementasi yang diusulkan setelah persetujuan: helper kecil (`|f| < 1e12 ? (string) $f : var_export($f, true)`) dipakai hanya untuk `sub_total` (`FinanceInvoiceController`) dan `total_amount` (`DpbQuotationController`), plus penanganan 22003 → 422 pada penyimpanan quotation.

## Test yang dijalankan
Skrip paritas (20 input) dan sapuan (5.000 nilai) di PostgreSQL terisolasi; Laravel penuh; harness concurrency & unique constraint (lihat laporan akhir).
