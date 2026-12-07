# Usulan Perbaikan Rumus & Integritas Invoice — menunggu persetujuan

Dasar temuan: `finance-invoice-formula-audit.md`. **Tidak ada kode atau data yang diubah.**

## 1. Keputusan bisnis yang dibutuhkan
| Opsi | Arti "Diskon" | Rumus Grand Total | DPP |
|---|---|---|---|
| A (disarankan) | Potongan harga | `SubTotal − DP − Diskon + PPN + Ongkir` | `(SubTotal − DP − Diskon) × 11/12` (diskon sebelum pajak, praktik umum faktur) |
| B | Potongan setelah pajak | `SubTotal − DP − Diskon + PPN + Ongkir` | tetap `(SubTotal − DP) × 11/12` |
| C | Penyesuaian bertanda (+/−) | rumus saat ini | tetap; label diganti "Penyesuaian (+/−)" |

Opsi A/B perlu konfirmasi Finance/pajak (dasar pengenaan PPN).

## 2. Dampak pada invoice baru
- Frontend (`Finance/Invoices/Create.jsx`): ubah satu baris rumus + label/petunjuk; test kalkulasi diperbarui.
- Validasi diskon: `discount` → `required|numeric|min:0|lte:sub_total` (A/B) atau `numeric` dengan rentang (C).
- **Perhitungan ulang di backend** (`FinanceInvoiceController@store`): hitung `sub_total` dari `products`,
  lalu `dpp`, `tax_ppn`, `grand_total` dengan rumus yang sama (pembulatan 2 desimal seperti frontend);
  tolak (422) bila nilai kiriman berbeda > Rp 0,01, atau abaikan nilai kiriman dan simpan hasil server.
  Ini juga menutup risiko total dimanipulasi lewat request.
- Dokumen cetak: baris "Diskon" sebaiknya ditampilkan bertanda minus (perubahan format cetak → perlu persetujuan terpisah).

## 3. Potensi dampak invoice historis
- Invoice dengan `discount = 0` tidak terpengaruh oleh opsi mana pun.
- Invoice dengan `discount ≠ 0` dibuat dengan rumus lama → `grand_total` tersimpan = rumus lama.
  Jangan dihitung ulang otomatis: dokumen sudah dicetak/diterima customer, dan kuitansi/pembayaran
  mengacu ke nilai tersebut (`amount`, `receipts.amount`).
- Identifikasi (read-only):
  `SELECT i.invoice_number, i.status, i.discount, i.grand_total, r.amount AS dibayar FROM invoices i LEFT JOIN receipts r ON r.invoice_id = i.id WHERE i.discount <> 0;`

## 4. Rekonsiliasi (jika ada data terdampak)
1. Finance meninjau daftar di atas per invoice: apakah diskon dimaksud sebagai potongan?
2. Belum dibayar → terbitkan ulang/revisi invoice melalui proses resmi (bukan update langsung DB).
3. Sudah lunas → catat kelebihan bayar sebagai nota kredit/refund sesuai SOP keuangan.
4. Tidak perlu migrasi schema. Bila ingin jejak audit, tambahkan kolom `calculation_version` (perubahan schema → persetujuan).

## 5. Rencana pengujian bila disetujui
Laravel: rumus backend (DP, diskon, ongkir, pembulatan), penolakan nilai tidak konsisten, `min:0`.
E2E: Grand Total UI = backend untuk set input yang sama; invoice historis tetap tampil/ tercetak sama (print 0 piksel).
