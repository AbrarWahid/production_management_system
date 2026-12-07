# Register Risiko Bisnis (setelah Fase 6) — belum diperbaiki, menunggu keputusan

Ketiga temuan ini sengaja **tidak** diubah selama redesign. Semuanya perilaku backend yang sudah ada.

| # | Temuan | Lokasi | Dampak | Prioritas |
|---|---|---|---|---|
| 1 | Rumus Grand Total menambahkan diskon positif; backend tidak menghitung ulang total | `Finance/Invoices/Create.jsx`, `FinanceInvoiceController@store` | Customer dapat ditagih lebih tinggi; total dapat dimanipulasi lewat request | **Tinggi** (uang) |
| 2 | `PATCH ppc.job-sheets.status` menerima `pending/in_progress/completed` tanpa validasi urutan | `PpcJobSheetController@updateStatus` | Staff PPC (atau request langsung) dapat memundurkan status `completed` → `pending` setelah DO/invoice terbit, membuat data alur tidak konsisten | **Sedang** |
| 3 | Hapus Inquiry = hard delete; FK `cascadeOnDelete` ikut menghapus quotation & vendor quotation | `DpbInquiryController@destroy`, migrasi `quotations`, `vendor_quotations` | Inquiry yang sudah punya quotation (atau rantai PO bila FK lanjut) dapat terhapus beserta jejaknya; tidak ada guard status di backend | **Sedang–Tinggi** |

## Rekomendasi
1. **Invoice** — lihat `finance-invoice-fix-proposal.md` (opsi rumus, `min:0`, hitung ulang di backend, rekonsiliasi historis tanpa update langsung).
2. **PPC** — tambahkan aturan transisi di backend: hanya `pending → in_progress → completed`; tolak (422) transisi mundur, atau izinkan mundur hanya bila belum ada Delivery Order. Uji: matriks transisi Laravel + E2E mutation yang sudah ada.
3. **Hapus Inquiry** — tolak penghapusan bila inquiry bukan `pending` atau sudah memiliki quotation (pola sama dengan quotation/job sheet yang sudah dibatasi status), atau gunakan soft delete (perubahan schema → persetujuan). UI saat ini sudah mewajibkan konfirmasi.

Urutan penanganan yang disarankan: 1 → 3 → 2. Setiap perbaikan = perubahan business logic → butuh persetujuan dan test regresi tersendiri.
