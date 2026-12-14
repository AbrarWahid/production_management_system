# Fase 9 · Checkpoint 6D — Audit Presisi Decimal Finance (AUDIT-ONLY)

Tidak ada kode aplikasi, cast model, rumus, terbilang, template cetak, schema, atau data yang diubah. Bukti PostgreSQL: `evidence/phase-9/pgsql-decimal-matrix.json` (database terisolasi `production_management_test`, `php tests/Concurrency/pgsql/decimal-matrix.php`). Test karakterisasi: `tests/Feature/DecimalCastPrecisionCharacterizationTest.php`.

## 1. Ringkasan
Temuan CP6C (`9999999999999.99` terbaca `10000000000000.00`) **tidak terjadi di PostgreSQL** pada jalur baca: PostgreSQL mengirim `numeric` sebagai string, dan cast `decimal:2` (BigDecimal) mengonversinya persis untuk seluruh 13 nilai uji. Gejala CP6C berasal dari **SQLite** (database test), yang mengembalikan kolom decimal sebagai float. Namun audit menemukan masalah nyata di **jalur tulis**: nilai **float PHP** dengan ≥ 15 digit signifikan dibulatkan sebelum disimpan — `invoices.sub_total` dan `quotations.total_amount` dapat kehilangan Rp0,01, dan quotation bernilai `9.999.999.999.999,99` gagal disimpan (SQLSTATE 22003, error 500). Nilai ≤ 14 digit signifikan (≤ Rp999.999.999.999,99) aman.

## 2. Akar masalah
- PHP `precision = 14` (ini default); konversi float → string memakai 14 digit signifikan.
- **Set:** cast `decimal:2` **tidak** mengonversi saat atribut diisi; float tetap float di atribut model.
- **Tulis:** PDO mengikat float sebagai teks melalui konversi float → string (14 digit) → `1000000000000.01` menjadi `1000000000000`, `9999999999999.99` menjadi `10000000000000` (melampaui `decimal(15,2)` → overflow).
- **Baca:** `HasAttributes::asDecimal()` memulai dengan `(string) $value` lalu `BigDecimal::of(...)->toScale(2, HalfUp)`: string dari PostgreSQL → persis; float dari SQLite → dibulatkan 14 digit (hanya lingkungan test).
- Browser: `Number()`/`JSON` double presisi ganda — round-trip identik untuk semua nilai ≤ kolom maksimum (diverifikasi Node).

## 3. Matriks nilai (PostgreSQL terisolasi)
Jalur baca–kuitansi — untuk setiap nilai: mentah DB = cast Eloquent = props Inertia (string) = request (`Number()` → JSON → float) = nilai validasi (`toFixed2`), semuanya **identik**:
| Nilai | Mentah DB = cast = props | Tampil browser (`toLocaleString('id-ID')`) | Request | Cek nominal server | Hasil kuitansi | Tersimpan |
|---|---|---|---|---|---|---|
| 0,00 | 0.00 | 0 | 0 | lulus | ditahan (terbilang) | — |
| 0,01 | 0.01 | 0,01 | 0.01 | lulus | ditahan | — |
| 0,50 | 0.50 | 0,5 | 0.5 | lulus | ditahan | — |
| 1,00 | 1.00 | 1 | 1 | lulus | terbit | 1.00 |
| 1,50 | 1.50 | 1,5 | 1.5 | lulus | ditahan | — |
| 4.110,89 | 4110.89 | 4.110,89 | 4110.89 | lulus | ditahan | — |
| 999.999,99 | 999999.99 | 999.999,99 | 999999.99 | lulus | ditahan | — |
| 1.000.000.000,01 | 1000000000.01 | 1.000.000.000,01 | sama | lulus | ditahan | — |
| 999.999.999.999,99 | 999999999999.99 | 999.999.999.999,99 | sama | lulus | ditahan | — |
| 1.000.000.000.000,00 | 1000000000000.00 | 1.000.000.000.000 | 1000000000000 | lulus | terbit | 1000000000000.00 |
| 1.000.000.000.000,01 | 1000000000000.01 | 1.000.000.000.000,01 | sama | lulus | ditahan | — |
| 9.999.999.999.999,00 | 9999999999999.00 | 9.999.999.999.999 | sama | lulus | terbit | 9999999999999.00 |
| 9.999.999.999.999,99 | 9999999999999.99 | 9.999.999.999.999,99 | sama | lulus | ditahan | — |
("ditahan" = kebijakan CP6C untuk nominal di luar domain terbilang; bukan akibat presisi.) Catatan tampilan: `toLocaleString` tidak menampilkan nol desimal ("0,5", "1"), perilaku yang sudah ada.

Jalur tulis — quotation & invoice dari produk bernilai pecahan:
| Nilai produk | `quotations.total_amount` tersimpan | `invoices.sub_total` tersimpan | `grand_total` tersimpan | Konsisten? |
|---|---|---|---|---|
| 1.000.000.000,01 | 1000000000.01 | 1000000000.01 | 1110000000.01 | ya |
| 999.999.999.999,99 | 999999999999.99 | 999999999999.99 | 1109999999999.99 | ya |
| **1.000.000.000.000,01** | **1000000000000.00** (−Rp0,01) | **1000000000000.00** (−Rp0,01) | 1110000000000.01 | **tidak** — sub_total ≠ dasar grand_total |
| **9.999.999.999.999,99** | **error 500** (SQLSTATE 22003 overflow) | — (invoice ditolak 422: Grand Total melebihi kolom) | — | — |

## 4. Aliran data
| Tahap | Representasi | Risiko |
|---|---|---|
| PostgreSQL `decimal(15,2)` | exact | — |
| PDO → PHP | **string** | — |
| Eloquent cast `decimal:2` (baca) | BigDecimal dari string → string 2 desimal | aman di PG; float di SQLite → 14 digit |
| Controller | string cast; `(float)` di `LegacyInvoiceCalculator::number`, `toFixed2`, `FinanceReceiptController` (cek nominal, `payment_for`), `CustomerInvoiceController` (`down_payment > 0`) | perhitungan double ≤ 15–16 digit: tidak ada kehilangan terukur ≤ kolom maksimum |
| `LegacyInvoiceCalculator` | double IEEE-754 + `toFixed2` (string) | `sub_total` dikembalikan sebagai **float** |
| Inertia props | string (dari cast) | — |
| React | `Number()`, `toLocaleString('id-ID')`, `toFixed(2)`, `parseFloat` (persen DP) | round-trip identik |
| Request | JSON number atau string input | integer & string aman; float dari JSON aman ≤ 15 digit signifikan |
| Validasi | `numeric`, `max:9999999999999.99`, perbandingan `toFixed2` | lulus untuk seluruh matriks |
| Penyimpanan | string → exact; **float → 14 digit** | `invoices.sub_total` (float), `quotations.total_amount` (jumlah float) |
| Terbilang | `legacyAmountText()` dari nilai mentah (CP6C) | aman |
| Cetak | `Number(...).toLocaleString('id-ID')` dari props string | identik dengan database |

## 5. Dampak aktual (direproduksi)
1. Quotation dengan total pecahan ≥ Rp1.000.000.000.000,01 tersimpan kurang Rp0,01.
2. Invoice dari quotation tersebut menyimpan `sub_total` kurang Rp0,01, sedangkan `dpp`, `tax_ppn`, `grand_total`, `amount` (string dari kalkulator) tetap benar → baris invoice tidak konsisten secara internal; cetak invoice menampilkan Sub Total yang berbeda Rp0,01 dari dasar perhitungan.
3. Quotation bernilai 9.999.999.999.999,99 → error 500 (bukan 422).
Nilai pembayaran, Grand Total, nominal kuitansi, dan terbilang **tidak** terdampak di PostgreSQL.

## 6. Risiko potensial (belum direproduksi)
- Nilai input DP/diskon/ongkir yang dikirim sebagai **JSON number** dengan ≥ 15 digit signifikan (form mengirim string dari input; DP awal dikirim sebagai integer) → pembulatan saat disimpan.
- Lingkungan selain PostgreSQL (SQLite/MySQL dengan float) → jalur baca ikut membulatkan.
- Perubahan `precision` ini di server produksi mengubah batas 14 digit.

## 7. Alternatif mitigasi (tidak diterapkan)
| # | Alternatif | File | Dampak Finance | Props/API | Historis | Migration | Test |
|---|---|---|---|---|---|---|---|
| A | Simpan `sub_total` sebagai string `toFixed2($calc['sub_total'])` dan `total_amount` sebagai string jumlah per baris | `FinanceInvoiceController`, `DpbQuotationController` | tidak ada (nilai ≤ 14 digit identik; ≥ 15 digit berhenti kehilangan Rp0,01) | tidak | tidak berubah | tidak | matriks tulis PG, paritas 14 skenario, quotation 22003 → tersimpan/422 |
| B | Normalisasi umum: helper yang mengubah float uang menjadi string 2 desimal sebelum `create/update` | helper kecil + kedua controller | sama dengan A | tidak | tidak | tidak | sama + unit helper |
| C | Batasi nominal ≤ 14 digit signifikan bila berpecahan (validasi) | validasi request quotation/invoice | **mengubah aturan** (menolak nominal sah) — butuh keputusan Finance | tidak | tidak | tidak | validasi batas |
| D | Ubah cast/`precision` global atau library decimal | config/model | dilarang di checkpoint ini; risiko luas | — | — | — | — |
Pada seluruh alternatif, Inertia props tetap string; tidak ada perubahan dokumen historis (data lama yang sudah kehilangan Rp0,01 tidak diperbaiki otomatis).

## 8. Rekomendasi paling minimal
Alternatif **A**: dua titik penyimpanan (`'sub_total' => LegacyInvoiceCalculator::toFixed2($calc['sub_total'])` dan `total_amount` dijumlah lalu disimpan sebagai string 2 desimal). Untuk semua nominal ≤ Rp999.999.999.999,99 hasil tersimpan **identik** dengan sekarang; untuk ≥ Rp1 T berpecahan sen tidak lagi hilang. Ditambah penanganan 22003 quotation menjadi 422 hanya bila disetujui.

## 9. Risiko regresi
Perbandingan jumlah float vs string (pembulatan `toFixed2` harus sama dengan perilaku lama untuk ≤ 14 digit — diverifikasi lewat fixture 14 skenario); quotation lama tidak dihitung ulang; baseline cetak tetap 0 piksel (nilai seed bulat).

## 10. Rencana test implementasi
- PG matriks tulis (skrip ini) menjadi persyaratan: 1.000.000.000.000,01 tersimpan persis di quotation & invoice; 9.999.999.999.999,99 tidak menghasilkan 500.
- `DecimalCastPrecisionCharacterizationTest`: known-gap tulis → persyaratan.
- `InvoiceCalculationBaselineTest`, `InvoiceSecurityTest` (14 paritas + 4 penyimpanan), `TerbilangServerAuthoritativeTest`, Playwright Finance/mutation/cetak.

## 11. Keputusan yang memerlukan persetujuan
1. Setuju menerapkan alternatif A (atau B) pada checkpoint berikutnya.
2. Perlakuan quotation/invoice ≥ Rp1 T berpecahan yang mungkin sudah ada (audit data produksi read-only bila tersedia).
3. Apakah overflow quotation di batas kolom ditangani sebagai 422 (perubahan perilaku error, bukan aturan bisnis).
