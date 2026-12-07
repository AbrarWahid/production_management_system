# Fase 6 · Gelombang 1 — Modul Finance

## Audit (sumber: routes/web.php, Finance*Controller, Pages/Finance)
| Halaman | Props | Aksi & route | Staff | Ketua |
|---|---|---|---|---|
| Invoices/Index | pendingInvoices (Job Sheet ber-DO tanpa invoice), completedInvoices | `finance.invoices.create` | ✓ | baca saja |
| Invoices/Create | jobSheet, generatedInvoiceNumber | `finance.invoices.store` (13 field; DPP = (subtotal−DP)×11/12, PPN 12%, grand total = subtotal − DP + diskon + PPN + ongkir) | ✓ | 403 |
| Receipts/Index | pendingInvoices, receipts | `finance.receipts.approve-dp`, `.reject`, `.create` | ✓ | baca saja |
| Receipts/Create | invoice, initialPaymentFor | `finance.receipts.store` (5 field read-only, terbilang), `.reject` | ✓ | 403 |
| VendorPayments/Index | vendorPayments | `finance.vendor-payments.pay` (PATCH) | ✓ | baca saja |
| Invoices/Print, Receipts/Print | — | dokumen resmi, tidak diubah | — | — |

Alur pembayaran tetap: customer unggah bukti → Finance verifikasi/ tolak DP atau tolak pelunasan →
`paid` hanya melalui penerbitan Kuitansi. Route `markAsPaid` tidak dikembalikan.

## Perubahan
- Semua halaman: PageHeader editorial, Section, QueueRow, StatusBadge (`lib/status`), DocNumber,
  Money (rata kanan), DateText, EmptyState, ikon cetak bernama, aksi utama 40–44 px.
- Receipts/Index: filter antrean nyata (Semua / Perlu Verifikasi / Menunggu Customer), status pada
  setiap antrean, **konfirmasi sebelum Verifikasi/Tolak DP** (sebelumnya langsung POST) dan
  penguncian double submit — route & payload sama.
- VendorPayments: ringkasan jumlah & total antrean (dihitung dari props), dialog rincian `<dl>`.
- Invoices/Create & Receipts/Create: section bernomor (FormSection), FormField (label terlihat,
  `aria-invalid`, `aria-describedby`, error `role=alert`), bar ringkasan sticky (Grand Total live,
  `aria-live`), tombol `loading` mencegah double submit. Seluruh logika di atas `return` identik
  byte-per-byte (diverifikasi dengan diff).
- Komponen baru: `FormSection`, `FormField` (re-export AuthField).
