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

## Perubahan
- Inquiries/Index: PageHeader "Langkah 1 · Pengajuan", kartu berstatus (label customer) + penjelasan langkah berikutnya, filter & pencarian, EmptyState dengan CTA.
- Inquiries/Create: modal Headless UI diganti Dialog base-ui (judul berlabel, tombol tutup bernama, tinggi ≤ viewport); kartu layanan dapat dioperasikan keyboard. Form, `useForm`, `forceFormData`, field, dan route tidak berubah.
- Inquiries/Edit: label terhubung ke seluruh field, trigger Select & input file bernama.
- Quotations/Show: error PO/dokumen/alasan penolakan terhubung ke field (`aria-invalid`, `role=alert`); tombol aksi membungkus di tablet.
- PurchaseOrders: ProcessRail per PO dari tahap aktual (`job_sheet.status` / `delivery_order`) — tahap belum tercapai tidak ditandai selesai.
- Customer/Invoices: error bukti bayar terhubung ke field.
- Semua halaman: migrasi token warna (kontras AA), filter tab membungkus tanpa overflow.

## Hasil
- axe: 44/44 halaman tanpa pelanggaran.
- Kepemilikan data: daftar tidak memuat dokumen customer lain; request langsung (edit/update inquiry, show/print/status quotation, pay invoice) → 403 dan data tidak berubah.
