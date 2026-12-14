# Fase 5 — Dashboard Redesign & Operational Overview

## Audit data (route closure `dashboard` di `routes/web.php`, tidak diubah)
| Role | Props `stats` | Rute tujuan |
|---|---|---|
| customer | `null` | inquiries, quotations, purchase-orders, customer.invoices, CTA inquiries.create |
| staff/ketua DPB | total_inquiries (bulan ini), active_quotations, pending_pos, active_job_sheets | dpb.inquiries / quotations / job-sheets |
| staff/ketua PPC | ppc_pending, ppc_in_progress, ppc_completed (Inhouse) | ppc.job-sheets (Kanban) |
| staff/ketua Logistik | logistik_pending_vendor_pos, logistik_active_vendor_pos, logistik_ready_for_do, logistik_completed_dos | outbound-pos, delivery-orders |
| staff/ketua Finance | finance_pending_invoices, finance_pending_verification, finance_unpaid_invoices, finance_unpaid_vendors | finance.invoices / receipts / vendor-payments |

Semua angka adalah hitungan (count); tidak ada nominal Rupiah di props, jadi dashboard tidak menampilkan
uang. Staff dan Ketua menerima data identik; dashboard tidak memiliki aksi tulis (hanya tautan ke index
yang diizinkan untuk keduanya). Dikunci oleh `DashboardPropsTest` (9 role).

## Komposisi
Panel sapaan (eyebrow area · tanggal, display-lg) → "Ringkasan Operasional": kartu statistik pertama
berpermukaan brand navy (antrean utama), sisanya kartu permukaan; seluruh kartu menjadi tautan ke modul
terkait → "Menu Utama" berupa daftar bernomor (bukan grid kartu identik) → "Posisi Divisi dalam Alur"
(ProcessRail vertikal: tahap divisi aktif, tahap sebelumnya selesai). Customer: CTA "Ajukan Layanan",
"Akses Cepat", dan alur layanan tanpa status (tidak ada data pesanan terbaru di props).
Mobile: statistik grid 2 kolom kompak, kartu utama selebar penuh.

## Komponen
- `StatCard`: `variant="feature"`, nomor indeks `aria-hidden`, angka tetap sr-only.
- `ProcessRail`: `orientation="vertical"`.
- `lib/utils.js cn()`: tailwind-merge kini mengenali skala tipografi design system (bug laten Fase 2–4:
  `text-display-lg` + `text-ink` menghapus ukuran).

## CLS Landing mobile
Pengukuran `layout-shift` + `document.fonts` (3 run, 4× CPU, jaringan lambat): satu shift 0,0338 tepat
4 ms setelah `fonts.loadingdone`; sumber: blok konten hero (tinggi 736→703 px karena teks fallback lebih
lebar membuat baris tambahan; konten berjangkar ke bawah). Perbaikan: `@font-face 'Geist Fallback'`
(Arial/Liberation Sans dengan `size-adjust 103.5%`, ascent/descent override hasil ukur). Hasil: 0,0000
(mobile), ≤ 0,0006 (desktop), 0,0001 (login). Tampilan akhir tidak berubah.
