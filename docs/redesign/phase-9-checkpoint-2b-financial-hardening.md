# Fase 9 · Checkpoint 2B — Financial Security Hardening (rumus Finance Polman dipertahankan)

**Keputusan bisnis:** rumus PMS lama adalah aturan Finance Polman yang sah dan tidak diubah:
`DPP = max((SubTotal − DP) × 11/12, 0)`, `PPN = 12% × DPP`, `GrandTotal = SubTotal − DP + Diskon + PPN + Ongkir`, `amount = GrandTotal`.

## Yang diterapkan
| Area | Perubahan keamanan | Dampak pada nominal sah |
|---|---|---|
| Invoice (`FinanceInvoiceController@store`) | Produk dari quotation DB; Sub Total/DPP/PPN/Grand Total/amount dihitung server oleh `App\Support\LegacyInvoiceCalculator` (kembaran persis JS: double IEEE-754 + semantik `toFixed(2)`); nilai browser hanya pemeriksaan konsistensi (422 bila beda); lock baris Job Sheet sebelum cek invoice; batas kolom `decimal(15,2)` | Tidak ada — 14 kasus paritas dari JS lama identik |
| Quotation (`DpbQuotationController`) | `total_price` baris wajib sama persis dengan `qty × unit_price` (cara editor menghitung); salah → 422 | Tidak ada — editor selalu mengirim nilai tersebut |
| Kuitansi (`FinanceReceiptController@store`) | Lock baris invoice; hanya status `pending_verification` (satu-satunya status yang menampilkan "Buat Kuitansi"); `amount` wajib = Grand Total (field read-only di UI) | Tidak ada |
| Verifikasi/tolak DP & pelunasan | Lock baris invoice; `approveDp` hanya dari `pending_dp_verification`; tolak hanya dari `pending_dp_verification`/`pending_verification`; bukti tidak diwajibkan (COD DP tanpa file) | Tidak ada |

## Belum diubah (butuh keputusan bisnis) — `InvoiceKnownGapsTest`
Diskon/ongkir/DP negatif atau DP > Sub Total (aturan lama hanya `numeric`); invoice tanpa Surat Jalan; invoice untuk quotation belum approved; teks `amount_text`/`payment_for` kuitansi masih dari form.

## Koreksi baseline
Test Checkpoint 2 memakai PHP `round` dan menyatakan PPN contoh 3.703,50 = 407,39; JS lama sebenarnya menyimpan **407,38**. Baseline kini memakai kalkulator yang identik dengan JS.

## Keterbatasan
Concurrency diuji secara berurutan di SQLite; uji dua koneksi PostgreSQL belum dilakukan (belum ada database PostgreSQL khusus testing). Unique constraint (`invoices.job_sheet_id`, `receipts.invoice_id`) tetap usulan terpisah (migration).
