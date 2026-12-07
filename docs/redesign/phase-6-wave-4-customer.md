# Fase 6 · Gelombang 4 — Modul Customer

## Audit (sumber: routes/web.php, controllers, Pages)
Semua route di bawah `role:customer`.

| Halaman | Props | Aksi / route | Validasi & aturan | Kepemilikan |
|---|---|---|---|---|
| Inquiries/Index | inquiries (milik user) | `inquiries.create`, `inquiries.edit` (hanya `pending`) | — | query `customer_id = user` |
| Inquiries/Create | — | `inquiries.store` POST | `request_type` required, `details` array, `attachment` nullable file pdf/doc/docx/xls/xlsx/zip/rar/png/jpg/jpeg ≤10 MB → `storage/public/inquiries`; status `pending` | membuat atas nama user |
| Inquiries/Edit | inquiry | `inquiries.update` PATCH | sama; ditolak bila sudah diproses (redirect + error) | `abort(403)` bila bukan pemilik |
| Quotations/Index | quotations (whereHas inquiry milik user) | `quotations.show` | — | filter query |
| Quotations/Show | quotation | `quotations.status` POST: `approved` → `po_number` required unique, `document` nullable file pdf/doc/docx/png/jpg/jpeg ≤10 MB → membuat PurchaseOrder; `rejected` → `rejection_reason` required ≤1000; hanya bila `pending_customer_approval` (lock transaksi) | `abort(403)` bila bukan pemilik (show, print, status) |
| PurchaseOrders/Index | purchaseOrders (milik user) + job_sheet/delivery_order | tahap diturunkan di frontend (`purchaseOrderStageOf`) | — | filter query |
| Customer/Invoices/Index | invoices (milik user) | `customer.invoices.pay` POST (FormData) | metode dari inquiry `terms_of_payment`; `payment_proof` required jika Transfer, jpg/jpeg/png/pdf ≤10 MB; DP: status → `pending_dp_verification` (bukti → `dp_proof_path`), pelunasan → `pending_verification` (`payment_proof_path`); lunas ditolak | `abort(403)` bila bukan pemilik |

`paid` tetap hanya lewat penerbitan Kuitansi oleh Finance. Route `markAsPaid` tidak ada.
