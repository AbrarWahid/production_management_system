# Fase 6 · Gelombang 2 — Modul DPB (+ penyelesaian temuan Finance)

## Temuan Finance
- **DP verify/reject**: `E2EDpScenarioSeeder` (guard SQLite e2e yang sama) menambah 2 invoice
  `pending_dp_verification` untuk customer kedua. Dijalankan hanya oleh proyek Playwright `mutation`
  (bergantung pada semua proyek snapshot → selalu terakhir; DB dibangun ulang tiap run).
- **Tanggal id-ID**: hanya Invoices/Create yang punya date picker (Receipts/Create tidak memiliki field
  tanggal). Tampilan & kalender `locale: id`; nilai terkirim tetap `yyyy-MM-dd` (diuji).
- **Rumus `+ Diskon`**: didokumentasikan di `finance-invoice-formula-audit.md`, tidak diubah.

## Audit DPB (sumber: routes/web.php, Dpb*Controller, Pages/DPB)
| Halaman | Props | Aksi / route | Staff | Ketua |
|---|---|---|---|---|
| Inquiries/Index | inquiries | `dpb.inquiries.show`, `.destroy` | ✓ | lihat |
| Inquiries/Show | inquiry, vendors | `dpb.inquiries.feasibility` (PATCH: feasibility_status ∈ inhouse/outhouse/rejected, vendor_id wajib jika outhouse → `Vendor::firstOrCreate` + VendorQuotation; sifat/jenis/dasar/gambar/contoh) | ✓ | lihat (radio disabled) |
| Quotations/Index | inquiries (layak tanpa quotation), quotations | `.create`, `.edit`, `.destroy` (hanya pending), `.print` | ✓ | lihat + cetak |
| Quotations/Create · Edit | inquiry, generatedQuotationNumber · quotation | `.store` POST / `.update` PATCH; `total_price = qty × harga` (tanpa pembulatan), server `total_amount = Σ total_price`, status → `pending_customer_approval` | ✓ | 403 |
| JobSheets/Index | pendingPOs, jobSheets | `.create`, `.edit`/`.destroy` (hanya pending) | ✓ | lihat |
| JobSheets/Create · Edit | purchaseOrder, generatedJobSheetNumber · jobSheet | `.store` / `.update`; `execution_type` dari inquiry, status `pending` | ✓ | 403 |
| Quotations/Print, PPC/JobSheets/Print | — | dokumen resmi, tidak diubah | | |

Tidak ada upload file di modul DPB (lampiran inquiry/PO hanya ditautkan).

## Perubahan
- Index ×3: PageHeader, QueueRow, SegmentedFilter berbasis nilai status backend, SearchField, tabel
  token, StatusBadge (`inquiry`, `quotation`, `jobSheet`, `executionType`), ikon bernama, ConfirmDialog
  hapus dengan penguncian double submit.
- Inquiries/Show: PageHeader + status, RadioCard bertoken dengan fokus keyboard terlihat, radiogroup
  berlabel, error vendor terhubung, tombol konfirmasi `loading`, kolom label menumpuk < 2xl.
- `components/dpb/QuotationEditor` (Create & Edit): baris item responsif (grid di desktop, field
  berlabel di mobile), error per field `products.N.*`, Grand Total sticky, copy asli per mode.
- `components/dpb/JobSheetEditor` (Create & Edit): ProcessRail jalur Inhouse/Outhouse, FormSection,
  date picker id-ID, copy asli per mode.
- Logika setiap halaman (useForm, kalkulasi, submit) identik byte-per-byte (diverifikasi `diff`).
