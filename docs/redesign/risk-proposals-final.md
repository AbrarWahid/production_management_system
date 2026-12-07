# Proposal Final Risiko Bisnis R1–R4 (Fase 8) — tidak ada yang diterapkan

Semua usulan di bawah mengubah business logic dan **memerlukan persetujuan**. Bukti audit berasal dari kode, migrasi, dan uji pada SQLite E2E (transaksi selalu di-rollback).

## R1 — Rumus & integritas total invoice · Tinggi
**Rumus yang diusulkan** (opsi A, diskon sebagai potongan sebelum pajak; perlu konfirmasi Finance/pajak):
```
SubTotal   = Σ products.total_price            (dihitung server dari products)
Basis      = SubTotal − DownPayment − Discount  (≥ 0)
DPP        = round(Basis × 11/12, 2)
PPN        = round(DPP × 12%, 2)
GrandTotal = Basis + PPN + ShippingCost
```
**Validasi:** `discount` & `shipping_cost` `numeric|min:0`; `discount ≤ SubTotal − DownPayment`; `down_payment` `min:0|lte:SubTotal`.
**Hitung ulang di backend:** `FinanceInvoiceController@store` mengabaikan `sub_total/dpp/tax_ppn/grand_total` kiriman klien dan menyimpan hasil server; respons 422 bila klien mengirim total berbeda > Rp 0,01 (agar UI dan backend tidak diam-diam berbeda). `amount` = `grand_total` server.
**Pencegahan manipulasi:** produk invoice diambil dari quotation terkait di server (bukan dari request) atau dicocokkan terhadapnya.
**Historis:** jangan dihitung ulang. Daftar terdampak: `SELECT invoice_number, status, discount, grand_total FROM invoices WHERE discount <> 0;` — belum dibayar → revisi lewat proses resmi; sudah lunas → nota kredit/refund sesuai SOP. Tanpa perubahan schema.
**Test cases:** (1) tanpa DP/diskon; (2) DP 30%; (3) diskon 100.000 → total turun; (4) diskon negatif → 422; (5) diskon > basis → 422; (6) `grand_total` dimanipulasi → 422/diabaikan; (7) pembulatan 2 desimal; (8) E2E Grand Total UI = tersimpan; (9) print invoice lama 0 piksel.

## R2 — Hard delete Inquiry berantai · **Kritis** (dinaikkan dari Sedang–Tinggi)
**Temuan baru:** seluruh rantai FK `cascadeOnDelete`: `quotations.inquiry_id`, `purchase_orders.quotation_id`, `job_sheets.po_id`, `delivery_orders.job_sheet_id`, `invoices.job_sheet_id`, `receipts.invoice_id`, `outbound_pos.job_sheet_id` (juga `vendor_quotations`). Uji rollback: menghapus inquiry RFQ26.0016 yang **sudah lunas** ikut menghapus 1 quotation, 1 PO, 1 Job Sheet, 1 Surat Jalan, 1 invoice, dan 1 kuitansi.
**Usulan perlindungan (tanpa schema):** `DpbInquiryController@destroy` hanya mengizinkan inquiry `pending` **atau** `rejected` yang **tidak** memiliki quotation; selain itu redirect dengan error (pola sama seperti hapus quotation/job sheet). UI menyembunyikan tombol hapus untuk inquiry yang dilindungi.
**Opsional (schema, persetujuan terpisah):** ubah FK dokumen keuangan menjadi `restrictOnDelete` dan/atau soft delete.
**Test cases:** hapus pending tanpa quotation → berhasil; hapus inquiry ber-quotation → ditolak, semua tabel utuh; hapus rejected tanpa quotation → berhasil; Ketua → 403 (sudah ada).

## R3 — Validasi transisi status Job Sheet · Sedang
**Transisi aktual yang sah:**
| Pelaku | Dari → Ke | Syarat |
|---|---|---|
| PPC (inhouse) | pending → in_progress → completed | hanya maju |
| Logistik (outhouse) | pending → in_progress | otomatis saat PO vendor terbit |
| Logistik (outhouse) | in_progress → completed | otomatis saat barang diterima |
| — | apa pun → mundur | tidak ada dalam UI |

**Celah:** `PpcJobSheetController@updateStatus` menerima `pending|in_progress|completed` dari status mana pun (juga untuk Job Sheet outhouse, karena binding tidak memeriksa `execution_type`); `LogistikOutboundPoController@updateStatus` menerima `pending` sehingga Job Sheet `completed` dapat kembali `in_progress`.
**Usulan:** matriks transisi di backend — PPC hanya `inhouse` dan hanya `pending→in_progress`, `in_progress→completed`; tolak (422) bila Job Sheet sudah memiliki Surat Jalan/invoice; Logistik status hanya `pending→completed`.
**Test cases:** setiap pasangan transisi (9 kombinasi) untuk PPC; outhouse via PPC → 422; mundur setelah DO → 422; E2E mutation transisi maju tetap lulus.

## R4 (baru) — Hapus akun customer menghapus riwayat transaksi · **Kritis**
**Temuan:** `users → inquiries` juga `cascadeOnDelete`; fitur Profile "Hapus Akun" (bawaan Breeze, tersedia untuk semua role) memicu rantai R2. Uji rollback: menghapus akun customer kedua menghapus 2 quotation, 1 PO, 1 Job Sheet, 1 Surat Jalan, 1 invoice, 1 kuitansi.
**Usulan:** tolak penghapusan akun yang memiliki inquiry/transaksi (pesan meminta menghubungi admin), atau nonaktifkan "Hapus Akun" untuk customer dengan riwayat; untuk staf, penghapusan akun lewat admin. Opsional: anonimisasi alih-alih hapus (schema/kebijakan data).
**Test cases:** customer tanpa inquiry → dapat dihapus; customer dengan inquiry → ditolak, data utuh; password salah → error (sudah diuji).

## Prioritas
R4 dan R2 (kehilangan data keuangan permanen) → R1 (nilai tagihan) → R3 (konsistensi alur).
