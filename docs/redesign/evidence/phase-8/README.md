# Bukti Fase 8

- `baseline.md` — kondisi awal.
- `print-*-screen-toolbar.webp` — toolbar cetak lama (atas) vs baru (bawah); diff hanya pada pita toolbar y ≤ 111 px. `*.print.png` 0 piksel.
- `performance-slow4g-cpu4x.json`, `performance-cpu4x.json` — audit lab (5 run, median).
- Composite di bawah: 12 baseline layar yang ditinjau sebelum diperbarui.

| Viewport | Halaman | Ukuran lama | Ukuran baru | Piksel berubah | Penyebab |
|---|---|---|---|---|---|
| desktop | `cetak-print-quotation-customer` | 1440×1187 | 1440×1187 | 0.5% | toolbar cetak |
| mobile | `customer-customer-quotations-show-pending` | 390×1708 | 390×1712 | 10.2% | target sentuh 44 px (pointer-coarse) + perbaikan tombol bertumpuk |
| mobile | `customer-customer-dashboard` | 390×1366 | 390×1362 | 6.8% | target sentuh 44 px (pointer-coarse) |
| desktop | `customer-customer-inquiries-create` | 1440×900 | 1440×900 | 13.5% | Inquiries Create redesign |
| mobile | `customer-customer-inquiries-index` | 390×5437 | 390×5457 | 10.6% | target sentuh 44 px (pointer-coarse) |
| mobile | `customer-customer-invoices` | 390×1813 | 390×1841 | 11.8% | target sentuh 44 px (pointer-coarse) |
| mobile | `customer-customer-purchase-orders` | 390×5536 | 390×5564 | 10.9% | target sentuh 44 px (pointer-coarse) |
| mobile | `publik-auth-login` | 390×844 | 390×844 | 5.1% | target sentuh 44 px (pointer-coarse) |
| mobile | `publik-landing` | 390×5814 | 390×5810 | 3.1% | target sentuh 44 px (pointer-coarse) |
| mobile | `internal-design-system` | 390×10950 | 390×11078 | 8.4% | target sentuh 44 px (pointer-coarse) |
| mobile | `finance-finance-invoices-index` | 390×946 | 390×1010 | 6.1% | target sentuh 44 px (pointer-coarse) |
| mobile | `ppc-ppc-kanban` | 390×1713 | 390×1730 | 0.9% | target sentuh 44 px (pointer-coarse) |
