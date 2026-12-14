# Fase 9 · Checkpoint 2 — Audit & Proposal R1 (Integritas Perhitungan Invoice)

**Status: audit saja. Tidak ada rumus, pajak, validasi, atau data yang diubah.** Menunggu persetujuan rumus final.

## 1. Rumus aktual
| Bagian | Perilaku |
|---|---|
| Frontend `Finance/Invoices/Create.jsx` | `SubTotal = Σ products.total_price` (dari props quotation, tetapi produk ikut dikirim ulang lewat form); `DP` default `round(SubTotal × p%)` dengan `p` di-*parse* dari teks `payment_terms` (regex "DP 30%"), dapat diubah; `DPP = max((SubTotal − DP) × 11/12, 0)`; `PPN = DPP × 0,12`; `GrandTotal = SubTotal − DP + Diskon + PPN + Ongkir`; pembulatan `toFixed(2)` (float biner). |
| Backend `FinanceInvoiceController@store` | **Tidak menghitung.** Menyimpan `products, sub_total, down_payment, discount, dpp, tax_ppn, shipping_cost, grand_total` apa adanya (hanya `required|numeric`); `amount = grand_total`. |
| Cetak `Finance/Invoices/Print.jsx` | Menampilkan nilai tersimpan; terbilang dari `floor(grand_total)`. |
| Customer `Customer/Invoices` | Tahap 1 = `down_payment`, tahap 2 / total = `grand_total ‖ amount`. |
| Kuitansi `FinanceReceiptController@store` | `amount` diambil dari request (default UI = `grand_total`). |
| Verifikasi DP/pelunasan | Hanya mengubah status; tidak memeriksa nominal. |

**Perbedaan antarbagian:** cetak, tampilan customer, dan kuitansi konsisten satu sama lain karena semuanya membaca nilai tersimpan — tetapi nilai tersimpan sepenuhnya berasal dari browser. Tidak ada titik yang memverifikasi.

**Semantik penting:** `grand_total` = **sisa tagihan setelah DP**, bukan nilai kontrak. Total yang dibayar customer = `DP + grand_total`. PPN hanya dihitung atas bagian setelah DP (lihat §5).

## 2. Sumber data tiap komponen
| Komponen | Sumber saat ini | Sumber tepercaya yang diusulkan |
|---|---|---|
| Produk / Sub Total | form (salinan quotation, bisa diubah) | `quotation.products` di DB (quotation `approved` yang terkait PO → Job Sheet); total baris dihitung ulang `qty × unit_price` |
| DP | form (default dari teks syarat bayar) | form, divalidasi `0 ≤ DP ≤ batas` |
| Diskon | form | form, divalidasi (§6) |
| Ongkir | form | form, `min:0` |
| DPP, PPN, Grand Total, amount | form | **dihitung server** |

## 3. Temuan keamanan request (dibuktikan oleh `InvoiceCalculationBaselineTest`)
1. Grand Total dimanipulasi (mis. `1`) disimpan apa adanya; `amount` ikut.
2. `sub_total`, `dpp`, `tax_ppn`, dan **produk** dari request disimpan tanpa dicocokkan dengan quotation.
3. Diskon negatif, ongkir negatif, dan DP melebihi Sub Total diterima.
4. Invoice dapat dibuat untuk Job Sheet **tanpa Surat Jalan** (UI hanya menampilkan yang sudah ada DO, backend tidak memeriksa).
5. Kuitansi menyimpan `amount` dari request, tidak dicocokkan dengan tagihan.
6. Request ganda berurutan sudah ditolak (`Invoice … sudah ada`). **Celah konkuren:** `invoices.job_sheet_id` tidak unik dan `lockForUpdate()->exists()` tidak mengunci apa pun bila invoice belum ada → dua request bersamaan dapat membuat dua invoice.
7. Terkait (di luar R1, dicatat): quotation menerima `products.*.total_price` dari klien tanpa memeriksa `qty × unit_price`; kolom `amount` (invoices, receipts) tanpa cast `decimal:2`.

## 4. Diskon — semantik
- Input `type="number"` tanpa `min`, label "Diskon", default 0, tanpa petunjuk tanda; komentar kode "Sesuai rumus pengguna" (commit `bfc859c`, 25 Agu 2026).
- Tidak ada batas maksimum, tidak ada konvensi negatif di kode/dokumen, tidak memengaruhi DPP/PPN, **ditambahkan** ke Grand Total, tidak berinteraksi dengan DP.
- Data: PostgreSQL pengembangan berisi **0 invoice**; data E2E seluruhnya `discount = 0` → tidak ada bukti pemakaian nyata.

## 5. Analisis DPP & PPN
- `11/12 × 12% = 11%` efektif. Kemungkinan besar mengikuti ketentuan PPN 12% dengan DPP nilai lain 11/12 untuk barang/jasa non-mewah yang berlaku sejak 2025 (catatan quotation seed juga menyebut "PPN 11%"). **Ini interpretasi teknis, bukan opini pajak — perlu konfirmasi Finance/konsultan pajak.**
- Basis DP: DPP dihitung dari `SubTotal − DP`. Akibatnya **DP tidak pernah dikenai PPN**. Contoh: SubTotal 6.250.000, DP 30% → PPN tertagih 481.250; PPN atas seluruh SubTotal = 687.500 → selisih 206.250 tidak tertagih. Perlu keputusan apakah DP seharusnya ditagih dengan PPN (faktur uang muka) atau memang disengaja.
- Pembulatan: sen (2 desimal, float). Faktur pajak umumnya per rupiah — perlu keputusan.

## 6. Opsi rumus (contoh: SubTotal 6.250.000 · DP 1.875.000 · Diskon 100.000 · Ongkir 0)
| | Lama | **Opsi A — diskon sebelum pajak** | **Opsi B — diskon setelah pajak** |
|---|---|---|---|
| Basis | SubTotal − DP | SubTotal − DP − Diskon | SubTotal − DP |
| DPP | (SubTotal − DP) × 11/12 | Basis × 11/12 | (SubTotal − DP) × 11/12 |
| PPN | DPP × 12% | DPP × 12% | DPP × 12% |
| Grand Total | SubTotal − DP **+ Diskon** + PPN + Ongkir | Basis + PPN + Ongkir | SubTotal − DP + PPN + Ongkir **− Diskon** |
| DPP (contoh) | 4.010.416,67 | 3.918.750,00 | 4.010.416,67 |
| PPN (contoh) | 481.250,00 | 470.250,00 | 481.250,00 |
| Grand Total (contoh) | **4.956.250,00** | **4.745.250,00** | **4.756.250,00** |
| Selisih vs lama | — | −211.000 | −200.000 |
| Tanpa diskon | 4.856.250 | 4.856.250 | 4.856.250 |
| Dampak DP | tidak ada | DP tidak berubah; batas diskon ≤ SubTotal − DP | DP tidak berubah; batas diskon ≤ SubTotal − DP + PPN + Ongkir |
| Asumsi | — | Diskon = potongan harga jual (mengurangi DPP) | Diskon = potongan pembayaran (PPN tetap atas harga penuh) |
| Risiko | menagih lebih tinggi | perlu konfirmasi perlakuan pajak potongan | PPN dihitung atas harga sebelum potongan — mungkin lebih bayar pajak |

Invoice historis: tidak ada di DB pengembangan; untuk produksi jalankan query read-only §8 sebelum memilih.

## 7. Desain backend yang diusulkan (setelah persetujuan)
- **Prasyarat:** Job Sheet punya Surat Jalan; quotation `approved`; belum ada invoice — dicek di dalam transaksi dengan `JobSheet::lockForUpdate()` (mengunci baris Job Sheet, menutup celah konkuren tanpa ubah schema).
- **Sub Total** dari `quotation.products` DB: `Σ qty × unit_price` dalam sen; produk yang disimpan = salinan quotation (bukan dari request).
- **Validasi:** `down_payment|shipping_cost|discount` `numeric|min:0|decimal:0,2`; `down_payment ≤ SubTotal`; diskon ≤ batas sesuai opsi; nilai ≤ 9.999.999.999.999,99 (kolom `decimal(15,2)`).
- **Server menghitung** `sub_total, dpp, tax_ppn, grand_total, amount`; nilai dari request diabaikan. Bila UI mengirim `expected_grand_total`, bandingkan **persis dalam sen (toleransi 0)** karena algoritma identik; beda → 422 "Nilai tagihan berubah, muat ulang halaman".
- **Kuitansi (rekomendasi lanjutan):** `amount` = `grand_total` tersimpan (atau tolak bila berbeda) — perlu persetujuan karena menyentuh alur kuitansi.

## 8. Strategi decimal & pembulatan
- Hitung dalam **integer sen** (PHP int64; `bcmath` tidak terpasang). Konversi string desimal → sen tanpa float.
- `DPP_sen = pembulatan_setengah_ke_atas(Basis_sen × 11 / 12)` = `intdiv(2 × Basis_sen × 11 + 12, 24)`; `PPN_sen = intdiv(2 × DPP_sen × 12 + 100, 200)`.
- Frontend memakai algoritma yang sama dengan `BigInt` (perantara `Basis × 22` dapat melebihi 2^53 untuk nilai besar).
- Alasan: hari ini JS `toFixed(2)` membulatkan `1.005 → 1.00` dan `2.675 → 2.67`, sedangkan PHP `round` memberi `1.01`/`2.68`; perhitungan ulang naif bisa berbeda Rp 0,01 dari layar.
- Unit pembulatan akhir (sen vs rupiah) mengikuti keputusan Finance.

## 9. Invoice historis (read-only)
- **PostgreSQL pengembangan:** dijalankan dalam transaksi `READ ONLY` yang di-rollback: **0 invoice, 0 kuitansi** → tidak ada diskon, tidak ada diskon negatif, tidak ada ketidaksesuaian.
- **Produksi (dijalankan tim, read-only):**
  ```sql
  SELECT i.invoice_number, i.status, i.sub_total, i.down_payment, i.discount, i.dpp, i.tax_ppn,
         i.shipping_cost, i.grand_total, i.amount, r.amount AS receipt_amount
  FROM invoices i LEFT JOIN receipts r ON r.invoice_id = i.id
  WHERE i.discount <> 0 ORDER BY i.invoice_number;
  ```
  plus pemeriksaan konsistensi `grand_total` vs rumus lama dan `sub_total` vs `quotations.total_amount`.
- **Rekonsiliasi:** jangan hitung ulang otomatis; belum dibayar → revisi lewat proses resmi; sudah lunas → nota kredit/refund sesuai SOP.

## 10. Rencana test (implementasi setelah persetujuan)
Baseline perilaku lama sudah dikunci (`InvoiceCalculationBaselineTest`, 15 test). Setelah rumus disetujui, test "currently_*" diganti menjadi: tanpa diskon; diskon positif menurunkan total; diskon nol; diskon > batas → 422; diskon/ongkir/DP negatif → 422; DP 0/sebagian/penuh; ongkir; harga desimal; batas pembulatan (x,xx5) identik UI = server; Grand Total/DPP/PPN/produk dimanipulasi → diabaikan atau 422; Job Sheet tanpa DO → ditolak; request ganda & konkuren → satu invoice; invoice berkuitansi tidak tersentuh; E2E: nilai di layar = tersimpan = tampilan customer = cetak; print invoice lama 0 piksel.
