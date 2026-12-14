# Spesifikasi Penagihan Finance Polman — DRAF (belum disetujui)

> Status: **MENUNGGU KONFIRMASI FINANCE**. Dokumen ini memisahkan (A) aturan terkonfirmasi, (B) perilaku sistem saat ini, dan (C) usulan teknis. Tidak ada perubahan perilaku aplikasi pada checkpoint ini.

## 1. Sumber aturan bisnis
- Pencarian repositori (dokumen, PDF/DOCX/XLSX, seeder, komentar kode, pesan commit) **tidak menemukan SOP, contoh invoice resmi, atau keputusan tertulis Finance Polman**.
- Satu-satunya jejak: komentar `// Grand Total = sub total - uang muka + diskon + ppn + ongkir (Sesuai rumus pengguna)` di `resources/js/Pages/Finance/Invoices/Create.jsx` (commit `bfc859c`), dan label "DPP 11/12" pada tata letak cetak invoice/kuitansi (commit `65cf2ad`, `9f9754f`). Ini **bukti perilaku (B)**, bukan pengesahan Finance.
- **Kategori A (terkonfirmasi): kosong.** Semua aturan di bawah berstatus B atau C.

## 2. Alur data & nominal (B)
| Tahap | Sumber nominal | Field | Dari browser | Dihitung backend | Validasi / prasyarat | Celah |
|---|---|---|---|---|---|---|
| Quotation (`DpbQuotationController@store/update` :56, :61) | Staff DPB | `products[*].{quantity,unit_price,total_price}`, `total_amount` | qty, harga, **total_price** | `total_amount = Σ total_price` | numeric ≥ 0; tidak cek `total_price = qty × harga` | total baris bebas |
| PO (`CustomerQuotationController@updateStatus`) | Customer menyetujui | `po_number`, dokumen | ya | — | quotation `pending_customer_approval`, nomor PO unik | — |
| Job Sheet / Surat Jalan | DPB / Logistik | tanpa nominal | — | — | DO hanya untuk Job Sheet `completed` | — |
| Invoice (`FinanceInvoiceController@store` :71–117) | Staff Finance | `products, sub_total, down_payment, discount, dpp, tax_ppn, shipping_cost, grand_total, amount` | **semua** | **tidak ada** (`amount = grand_total`) | `required|numeric`; invoice belum ada (cek :88) | total, produk, nilai negatif, tanpa DO, quotation belum approved |
| Pembayaran customer (`CustomerInvoiceController@pay` :60, :82) | Customer | bukti, metode | ya | status → `pending_dp_verification` / `pending_verification` | pemilik invoice, belum lunas, bukti wajib (Transfer) | tidak menyimpan nominal yang dibayar |
| Verifikasi DP (`FinanceReceiptController@approveDp` :110–118) | Staff Finance | status | — | status → `dp_paid` | hanya cek belum ada kuitansi | **tidak cek status awal / bukti DP** |
| Kuitansi (`FinanceReceiptController@store` :84–98) | Staff Finance | `amount, amount_text, payment_for, …` | **semua** (UI default `grand_total`) | status → `paid` | kuitansi belum ada (cek :90) | nominal palsu; **tidak cek status `pending_verification`**; celah konkuren |
| Cetak invoice / kuitansi | nilai tersimpan | — | — | — | pemilik / role | menampilkan apa pun yang tersimpan |

## 3. Rumus yang ditemukan di kode (B) — `Invoices/Create.jsx` :54–115
```
SubTotal   = Σ products.total_price                     (bukan qty × unit_price)
DP default = round(SubTotal × p/100)   p dari regex teks payment_terms; dapat diubah manual
DPP        = max((SubTotal − DP) × 11/12, 0)
PPN        = DPP × 0,12
GrandTotal = SubTotal − DP + Diskon + PPN + Ongkir      (= sisa tagihan setelah DP)
amount     = GrandTotal                                  (backend)
Pembulatan : toFixed(2) per nilai (float biner); DP Math.round ke rupiah
```
Tidak ada pengecualian lain. Diskon, ongkir, dan DP dapat negatif/berlebih; DPP, PPN, Sub Total, produk, dan Grand Total dapat dimodifikasi lewat request (dibuktikan `InvoiceKnownGapsTest`).

## 4. Alur DP (B) dan pertanyaan Finance
- p% diambil dari **teks bebas** syarat pembayaran quotation; Finance dapat mengubah nominal DP saat membuat invoice.
- DP dibayar **setelah** invoice terbit (Tahap 1), diverifikasi Finance (`dp_paid`), lalu pelunasan (Tahap 2) dan kuitansi.
- DP **tidak** mengandung PPN; DPP dihitung dari `SubTotal − DP` sehingga PPN atas porsi DP tidak pernah ditagih. Tidak ada kuitansi DP terpisah (relasi `hasOne`).
- Total dibayar customer = `DP + GrandTotal`; sistem tidak menyimpan nominal pembayaran aktual, sehingga rekonsiliasi bergantung pada nilai invoice.
- **Pertanyaan konfirmasi:** (1) Apakah DP wajib dikenai PPN / diterbitkan faktur uang muka? (2) Apakah DP selalu persentase dari Sub Total (sebelum/sesudah diskon)? (3) Apakah DP boleh diubah manual dan berapa batasnya? (4) Apakah perlu kuitansi untuk DP? (5) Apakah "Grand Total" pada dokumen resmi harus berarti sisa atau nilai kontrak?

## 5–9. Perlakuan komponen
| Komponen | Perilaku saat ini (B) | Status |
|---|---|---|
| DPP | `(SubTotal − DP) × 11/12`, tanpa diskon, tanpa ongkir | MENUNGGU KONFIRMASI FINANCE |
| PPN | `12% × DPP` (efektif 11%); kemungkinan mengacu PPN 12% dengan DPP nilai lain 11/12 — sumber resmi yang perlu diperiksa: PMK terkait tarif PPN 2025 dan kebijakan penanggung jawab pajak Polman | MENUNGGU KONFIRMASI FINANCE |
| Diskon | label "Diskon", tanpa batas/tanda, **ditambahkan** ke Grand Total, tidak memengaruhi DP/DPP | MENUNGGU KONFIRMASI FINANCE |
| Ongkir | ditambahkan setelah pajak, tidak masuk DPP | MENUNGGU KONFIRMASI FINANCE |
| Grand Total | sisa tagihan setelah DP | MENUNGGU KONFIRMASI FINANCE |
| Nominal kuitansi | input bebas, default Grand Total (sisa) | MENUNGGU KONFIRMASI FINANCE |
| Pembulatan | sen, float, per nilai | MENUNGGU KONFIRMASI FINANCE |

## 13. Simulasi (Sub Total 6.250.000) — angka ilustrasi, bukan nominal resmi
Opsi A = diskon mengurangi basis sebelum pajak; Opsi B = diskon mengurangi total setelah pajak; **Opsi C = formula khusus Finance Polman: belum ada bukti, tidak dihitung.** Status pembayaran DP (sudah/belum dibayar) tidak mengubah nominal invoice di sistem — hanya status; nominal ditetapkan saat invoice dibuat.

| Skenario | Rumus | Basis DPP | DPP | PPN | Grand Total (sisa) | Total dibayar customer (DP + GT) | Selisih vs lama |
|---|---|---|---|---|---|---|---|
| Utama: DP 30%, diskon 100.000 | Lama | 4.375.000,00 | 4.010.416,67 | 481.250,00 | 4.956.250,00 | 6.831.250,00 | 0,00 |
| Utama: DP 30%, diskon 100.000 | Opsi A | 4.275.000,00 | 3.918.750,00 | 470.250,00 | 4.745.250,00 | 6.620.250,00 | -211.000,00 |
| Utama: DP 30%, diskon 100.000 | Opsi B | 4.375.000,00 | 4.010.416,67 | 481.250,00 | 4.756.250,00 | 6.631.250,00 | -200.000,00 |
| Tanpa DP, tanpa diskon | Lama | 6.250.000,00 | 5.729.166,67 | 687.500,00 | 6.937.500,00 | 6.937.500,00 | 0,00 |
| Tanpa DP, tanpa diskon | Opsi A | 6.250.000,00 | 5.729.166,67 | 687.500,00 | 6.937.500,00 | 6.937.500,00 | 0,00 |
| Tanpa DP, tanpa diskon | Opsi B | 6.250.000,00 | 5.729.166,67 | 687.500,00 | 6.937.500,00 | 6.937.500,00 | 0,00 |
| DP sebagian 30%, tanpa diskon | Lama | 4.375.000,00 | 4.010.416,67 | 481.250,00 | 4.856.250,00 | 6.731.250,00 | 0,00 |
| DP sebagian 30%, tanpa diskon | Opsi A | 4.375.000,00 | 4.010.416,67 | 481.250,00 | 4.856.250,00 | 6.731.250,00 | 0,00 |
| DP sebagian 30%, tanpa diskon | Opsi B | 4.375.000,00 | 4.010.416,67 | 481.250,00 | 4.856.250,00 | 6.731.250,00 | 0,00 |
| DP penuh, tanpa diskon | Lama | 0,00 | 0,00 | 0,00 | 0,00 | 6.250.000,00 | 0,00 |
| DP penuh, tanpa diskon | Opsi A | 0,00 | 0,00 | 0,00 | 0,00 | 6.250.000,00 | 0,00 |
| DP penuh, tanpa diskon | Opsi B | 0,00 | 0,00 | 0,00 | 0,00 | 6.250.000,00 | 0,00 |
| Tanpa DP, diskon 100.000 | Lama | 6.250.000,00 | 5.729.166,67 | 687.500,00 | 7.037.500,00 | 7.037.500,00 | 0,00 |
| Tanpa DP, diskon 100.000 | Opsi A | 6.150.000,00 | 5.637.500,00 | 676.500,00 | 6.826.500,00 | 6.826.500,00 | -211.000,00 |
| Tanpa DP, diskon 100.000 | Opsi B | 6.250.000,00 | 5.729.166,67 | 687.500,00 | 6.837.500,00 | 6.837.500,00 | -200.000,00 |
| DP 30%, ongkir 150.000 | Lama | 4.375.000,00 | 4.010.416,67 | 481.250,00 | 5.006.250,00 | 6.881.250,00 | 0,00 |
| DP 30%, ongkir 150.000 | Opsi A | 4.375.000,00 | 4.010.416,67 | 481.250,00 | 5.006.250,00 | 6.881.250,00 | 0,00 |
| DP 30%, ongkir 150.000 | Opsi B | 4.375.000,00 | 4.010.416,67 | 481.250,00 | 5.006.250,00 | 6.881.250,00 | 0,00 |

## 14. Risiko keamanan (C — diprioritaskan)
1. Nominal invoice sepenuhnya dari browser. 2. Kuitansi dapat diterbitkan untuk invoice belum dibayar dan menandainya lunas. 3. DP dapat diverifikasi tanpa bukti/status yang benar. 4. Invoice/kuitansi ganda pada request bersamaan (tidak ada unique `invoices.job_sheet_id` / `receipts.invoice_id`; `lockForUpdate()->exists()` tidak mengunci bila baris belum ada). 5. Total baris quotation tidak divalidasi.

## 15. Desain validasi backend (C)
- **Prasyarat invoice** (dalam transaksi, setelah `JobSheet::whereKey()->lockForUpdate()`): quotation `approved`, Surat Jalan ada, belum ada invoice.
- **Sub Total** dari `quotation.products` DB: `Σ qty × unit_price` dalam sen; produk tersimpan = salinan quotation; request `products/sub_total/dpp/tax_ppn/grand_total/amount` diabaikan.
- **Input yang diizinkan:** `down_payment`, `discount`, `shipping_cost` (`numeric|min:0|decimal:0,2|max:9999999999999.99`), batas mengikuti keputusan D3/D5; plus field administratif (alamat, tanggal, UP, remarks).
- **Server menghitung** DPP, PPN, Grand Total, amount sesuai rumus yang disetujui. `expected_grand_total` opsional dibandingkan persis dalam sen; beda → 422 *"Nilai tagihan berubah. Muat ulang halaman untuk melihat perhitungan terbaru."*
- **Retry setelah response terputus:** request kedua mengunci Job Sheet, melihat invoice sudah ada, dan mengembalikan redirect ke daftar dengan pesan "sudah ada" — idempoten, tidak membuat invoice kedua.
- **Kuitansi:** hanya untuk status `pending_verification` (atau sesuai keputusan D8); nominal dari data tagihan/pembayaran tersimpan; lock baris invoice.
- **Verifikasi DP:** hanya dari `pending_dp_verification` dengan `dp_proof_path` (atau COD sesuai aturan).
- **Quotation (D9):** server menghitung `total_price = qty × unit_price` per baris.
- **Pertahanan tambahan (D10, butuh migration):** unique index `invoices.job_sheet_id` dan `receipts.invoice_id`.

## 12. Pembulatan & decimal (C)
- Kolom `decimal(15,2)`: maks 999.999.999.999.999 sen.
- Hitung dalam **integer sen** (bcmath tidak terpasang). PHP int64: perantara terbesar `2 × 11 × M ≈ 2,2e16` < 9,2e18 — aman. Qty × harga harus dibatasi (qty `max`, hasil ≤ M) agar tidak overflow.
- Pembulatan setengah-ke-atas untuk bilangan **non-negatif**: `DPP = intdiv(22·Basis + 12, 24)`, `PPN = intdiv(24·DPP + 100, 200)`; validasi menjamin non-negatif.
- JS: `Number` aman hanya ≤ 9.007.199.254.740.991; `22 × Basis` melampauinya bila Basis > Rp 4,09 T → frontend wajib `BigInt` (estimasi tampilan saja; server sumber kebenaran).
- Bukti perlunya: JS `toFixed(2)` → 1.005 = 1,00; 2.675 = 2,67, sedangkan PHP `round` → 1,01; 2,68.
- Unit akhir (sen/rupiah) dan tahap pembulatan: keputusan D4.

## 16. Dampak perubahan
Invoice baru saja; invoice historis tidak dihitung ulang. PostgreSQL pengembangan (cek read-only Fase 9 CP2A): 0 invoice, 0 kuitansi, 0 quotation, 0 job sheet. Produksi: jalankan query read-only di `phase-9-checkpoint-2-r1-audit.md` §9 oleh pihak berwenang. Dokumen cetak tidak berubah format; nilai yang dicetak mengikuti nilai tersimpan.

## 17. Keputusan yang dibutuhkan (D1–D10)
| # | Perilaku saat ini | Usulan | Alasan | Dampak | Risiko | Bukti/sumber | Status |
|---|---|---|---|---|---|---|---|
| D1 Diskon | +Diskon setelah pajak | A, B, atau formula C terdokumentasi | diskon positif menaikkan tagihan | nominal invoice berdiskon | salah pajak bila salah pilih | tidak ada SOP | Menunggu Finance |
| D2 DPP/PPN | (SubTotal−DP)×11/12, 12% | pertahankan sampai Finance menetapkan | tidak ada bukti alternatif | — | ketidaksesuaian pajak | label cetak "DPP 11/12" (B) | Menunggu Finance |
| D3 DP | DP mengurangi DPP; tanpa PPN; manual | sesuai jawaban §4 | PPN atas DP tidak tertagih | alur DP, kuitansi | perubahan proses bayar | tidak ada SOP | Menunggu Finance |
| D4 Pembulatan | sen, float, per nilai | integer sen, unit & tahap ditetapkan Finance | selisih JS/PHP | tampilan & tersimpan | — | — | Menunggu Finance |
| D5 Batas diskon | tidak ada | ≤ basis sesuai D1 | cegah total negatif | validasi | — | — | Menunggu persetujuan |
| D6 Backend calculation | browser sumber nominal | server sumber kebenaran, 422 bila beda | manipulasi terbukti | controller + UI | rendah | `InvoiceKnownGapsTest` | Menunggu persetujuan |
| D7 Prasyarat invoice | hanya "belum ada invoice" | quotation approved, DO ada, lock Job Sheet | celah terbukti | controller | rendah | `InvoiceKnownGapsTest` | Menunggu persetujuan |
| D8 Nominal kuitansi | input bebas, tanpa cek status | dari data tagihan/pembayaran sah, status `pending_verification` | kuitansi palsu/tanpa bayar | alur kuitansi | semantik kuitansi parsial/DP perlu jelas | `InvoiceKnownGapsTest` | Menunggu Finance |
| D9 Quotation | total_price dari browser | server hitung qty × harga | sumber Sub Total invoice | DPB quotation | rendah | audit kode | Menunggu persetujuan |
| D10 Unique constraint | tidak ada | unique `job_sheet_id`, `invoice_id` (migration) | pertahanan konkuren | schema | migrasi gagal bila ada duplikat | audit migrasi | Menunggu persetujuan (schema) |
