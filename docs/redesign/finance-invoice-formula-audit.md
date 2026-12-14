# Audit Rumus Grand Total Invoice (`+ Diskon`) — tidak ada perubahan kode

## Implementasi aktual
| Lapisan | Perilaku |
|---|---|
| `Pages/Finance/Invoices/Create.jsx` (useEffect) | `DPP = max((SubTotal − DP) × 11/12, 0)`, `PPN = DPP × 12%`, `GrandTotal = SubTotal − DP + Diskon + PPN + Ongkir`. Komentar asli: *"Sesuai rumus pengguna"*. Diperkenalkan di `bfc859c` (25 Agu 2026). |
| Input Diskon | `type="number"`, default `0`, tanpa `min`/`max`, tanpa petunjuk tanda. Label "Diskon". |
| `FinanceInvoiceController@store` | `discount`, `dpp`, `tax_ppn`, `grand_total` hanya divalidasi `required|numeric` lalu **disimpan apa adanya** — backend tidak menghitung ulang. `amount` = `grand_total`. |
| `Finance/Invoices/Print.jsx` | Menampilkan baris "Diskon" dengan nilai tersimpan (tanpa tanda minus) dan Grand Total tersimpan. |
| Customer Invoices / pembayaran | Memakai `grand_total` tersimpan. |
| Data E2E | Semua invoice `discount = 0` (tidak ada contoh diskon). |

Tidak ada konvensi di kode, dokumentasi, maupun UI yang menyatakan diskon harus diisi negatif.

## Dampak (contoh dengan data Job Sheet PO26.0.0013)
Sub Total 6.250.000 · DP 30% 1.875.000 · Ongkir 0 → DPP 4.010.416,67 · PPN 481.250

| Diskon diisi | Grand Total (rumus saat ini) | Jika diskon mengurangi |
|---|---|---|
| 0 | 4.856.250 | 4.856.250 |
| 100.000 | **4.956.250** (customer membayar lebih) | 4.756.250 |
| −100.000 | 4.756.250 | — |

Catatan tambahan:
1. Diskon tidak memengaruhi DPP/PPN (pajak dihitung sebelum diskon) pada kedua kemungkinan.
2. Dokumen cetak menampilkan "Diskon 100.000" sementara total *bertambah* 100.000 — tampak kontradiktif bagi customer.
3. Karena backend menyimpan nilai kiriman klien tanpa menghitung ulang, request yang dimodifikasi dapat menyimpan total yang tidak konsisten (risiko integritas, bukan hanya rumus).

## Rekomendasi (menunggu keputusan)
1. **Konfirmasi ke Finance/pemilik proses** apakah "Diskon" sebenarnya berarti *biaya tambahan* atau potongan.
   - Jika potongan: ubah menjadi `SubTotal − DP − Diskon + PPN + Ongkir` (dan tentukan apakah diskon mengurangi DPP), tambahkan `min:0`.
   - Jika penyesuaian bertanda: ganti label menjadi "Penyesuaian (+/−)" dan beri petunjuk.
2. Hitung ulang DPP/PPN/Grand Total di backend dan tolak jika tidak sesuai.
3. Sebelum mengubah apa pun, periksa data yang sudah ada (read-only, dijalankan oleh tim):
   `SELECT invoice_number, discount, grand_total FROM invoices WHERE discount <> 0;`
