# Bukti perbandingan Fase 1 → Fase 2

Kiri = baseline Fase 1, kanan = Fase 2 (primitive diperbarui, bug Kanban diperbaiki, halaman percontohan Finance/Invoices).

Audit DOM otomatis (58 kombinasi halaman/viewport, server lama vs baru): teks, kontrol interaktif, dan elemen terpotong **identik** di semua halaman kecuali halaman percontohan `finance-invoices-index` (filter pelunasan baru, nama aksesibel pada ikon cetak, `<button>` di dalam `<a>` dihapus). Tidak ada overflow horizontal baru.

| Viewport | Halaman | Ukuran lama | Ukuran baru | Piksel berubah | Penyebab utama |
|---|---|---|---|---|---|
| desktop | `customer-customer-inquiries-edit` | 1440×1567 | 1440×1587 | 0.81% | Input 40 px / tabel / kartu (primitive) |
| mobile | `publik-auth-login` | 390×844 | 390×844 | 0.61% | Input 40 px / tabel / kartu (primitive) |
| desktop | `publik-landing-rfq-modal` | 1440×900 | 1440×900 | 5.48% | Scrim dialog |
| desktop | `dpb-dpb-quotations-index-ketua` | 1440×1302 | 1440×1306 | 5.07% | Input 40 px / tabel / kartu (primitive) |
| desktop | `finance-finance-invoices-index-ketua` | 1440×900 | 1440×900 | 4.57% | Percontohan |
| desktop | `logistik-logistik-do-index-ketua` | 1440×900 | 1440×900 | 2.85% | Input 40 px / tabel / kartu (primitive) |
| desktop | `ppc-ppc-kanban-ketua` | 1440×1620 | 1440×1720 | 1.62% | Kanban bug fix |
| desktop | `dpb-dpb-inquiries-index` | 1440×1337 | 1440×1341 | 6.79% | Input 40 px / tabel / kartu (primitive) |
| desktop | `dpb-dpb-job-sheets-edit` | 1440×1182 | 1440×1214 | 2.82% | Input 40 px / tabel / kartu (primitive) |
| desktop | `dpb-dpb-job-sheets-index` | 1440×1058 | 1440×1062 | 3.86% | Input 40 px / tabel / kartu (primitive) |
| desktop | `dpb-dpb-quotations-edit-rejected` | 1440×1461 | 1440×1493 | 1.98% | Input 40 px / tabel / kartu (primitive) |
| desktop | `dpb-dpb-quotations-index` | 1440×1302 | 1440×1306 | 5.09% | Input 40 px / tabel / kartu (primitive) |
| desktop | `finance-finance-receipts-create` | 1440×1217 | 1440×1229 | 1.06% | Input 40 px / tabel / kartu (primitive) |
| desktop | `finance-finance-invoices-index` | 1440×900 | 1440×900 | 5.31% | Percontohan |
| mobile | `finance-finance-invoices-index` | 390×844 | 390×942 | 14.83% | Percontohan |
| desktop | `finance-finance-receipts-index` | 1440×900 | 1440×900 | 1.5% | Input 40 px / tabel / kartu (primitive) |
| desktop | `logistik-logistik-outbound-index` | 1440×900 | 1440×900 | 1.58% | Input 40 px / tabel / kartu (primitive) |
| desktop | `logistik-logistik-do-create` | 1440×1188 | 1440×1220 | 2.1% | Input 40 px / tabel / kartu (primitive) |
| desktop | `logistik-logistik-do-edit` | 1440×1188 | 1440×1220 | 1.98% | Input 40 px / tabel / kartu (primitive) |
| desktop | `logistik-logistik-do-index` | 1440×900 | 1440×900 | 2.88% | Input 40 px / tabel / kartu (primitive) |
| desktop | `ppc-ppc-kanban` | 1440×1620 | 1440×1720 | 2.22% | Kanban bug fix |
| mobile | `ppc-ppc-kanban` | 390×2233 | 390×2373 | 7.59% | Kanban bug fix |
| desktop | `ppc-ppc-kanban-start-dialog` | 1440×900 | 1440×900 | 90.07% | Scrim dialog |
