# Fase 2 — Reusable Components & Design System Consolidation

## 1. Ringkasan

| Area | Hasil |
|---|---|
| Utilitas | `lib/status.js`, `lib/format.js`, `lib/flow.js` |
| Primitive diperbarui | Button, Input, Textarea, Select, Badge, Card, Table, AlertDialog, Popover (API lama tetap) |
| Komponen system | PageHeader, Section, StatusBadge, SegmentedFilter, SearchField, EmptyState, QueueRow, StatCard, ConfirmDialog, Money, DateText, DocNumber, ProcessRail, CtaButton + hook `useFlashToasts` |
| Galeri | `/_design-system` (local/testing/e2e, login, role staf) |
| Percontohan | `Finance/Invoices/Index` |
| Bug | Kanban PPC (customer & proyek kosong) diperbaiki; route mati `finance.invoices.pay` dihapus |
| Keamanan | Composer 9 paket → 0 advisory; npm 22 → 2 (dev-only) — lihat `security-audit-phase-2.md` |

## 2. Utilitas

- **`lib/status.js`** — satu sumber label & tone. Domain: `inquiry`, `quotation`, `jobSheet`,
  `executionType`, `outboundPo`, `vendorPayment`, `deliveryOrder`, `purchaseOrderStage`,
  `invoice`, `invoiceSettlement`. Nilai = nilai yang disimpan backend; label disalin persis dari
  halaman saat ini per audiens (`internal`, `customer`, `board`). Label dinamis didukung
  (mis. invoice `unpaid` untuk customer: "Tahap 1: Bayar DP" bila ada DP).
  `getStatus(domain, value, { audience, context })`, `invoiceSettlementOf()`, `purchaseOrderStageOf()`
  (aturan sama dengan `PurchaseOrders/Index`).
- **`lib/format.js`** — `formatRupiah`, `formatNumber` (identik dengan `toLocaleString('id-ID')`),
  `formatDate` (`short` | `long` | `numeric`), `formatDateTime`, `isoDate`.
- **`lib/flow.js`** — `PRODUCTION_FLOW`: 8 tahap alur sesuai route/controller.

## 3. Primitive (kompatibel mundur)

| Komponen | Perubahan | Tambahan opsional |
|---|---|---|
| Button | Token warna, `transition-ui`, padding `default`/`lg` dirapikan | Varian `brand`, `subtle`, `danger`; prop `loading` (spinner, `aria-busy`, disabled) |
| Input / Textarea | Tinggi 40 px, `bg-surface`, hover, ring fokus signal, `[readonly]` abu | `fieldControlClasses` dibagikan; `forwardRef` |
| Select | Trigger 40 px, popup `shadow-overlay` | — |
| Badge | Varian lama tetap | `tone` (5 tone status) + `dot` |
| Card | Token (`border-line`, `shadow-raised`) | — |
| Table | Header `text-ink-muted`, baris `hover:bg-canvas`, sel `px-3 py-2.5` | `density` (`compact`/`default`/`comfortable`), `stickyHeader`, `containerClassName` |
| AlertDialog | Scrim `ink/40`, `shadow-overlay`, tipografi token | — |
| Popover | `rounded-lg`, `shadow-overlay`, `ease-precise` | — |

Varian & ukuran yang dipakai halaman (`outline`, `ghost`, `sm`, `lg`) tidak berubah namanya.
Audit DOM 58 kombinasi halaman/viewport membuktikan teks, kontrol, dan elemen terpotong
identik di semua halaman non-percontohan.

## 4. Komponen system (`@/components/system`)

| Komponen | Pemakaian singkat | Aksesibilitas |
|---|---|---|
| `PageHeader` | `eyebrow`, `title`, `description`, `actions` | `<h1>` default |
| `Section` | judul + ikon + aksi + konten | `<section aria-labelledby>` |
| `StatusBadge` | `domain` + `value` (+`audience`) atau `tone`+`label` | teks + warna (tidak bergantung warna saja) |
| `SegmentedFilter` | `options[{value,label,count}]`, `value`, `onChange`, `label` | `radiogroup`, panah/Home/End, roving tabindex, indikator Framer Motion |
| `SearchField` | `value`, `onChange`, `label`, `placeholder` | `role=search`, label sr-only, tombol hapus |
| `EmptyState` | `icon`, `title`, `description`, `action`, `variant` | — |
| `QueueRow` | `eyebrow`, `meta[]`, `title`, `description`, `actions` | `<article>` + `<h3>` |
| `StatCard` | `index`, `label`, `value`, `description`, `icon`, `tone` | count-up `aria-hidden` + nilai sr-only; hormati reduced motion |
| `ConfirmDialog` | `open`, `onOpenChange`, `onConfirm`, `tone`, `loading` | fokus terkunci, Escape, fokus kembali ke pemicu |
| `Money` / `DateText` / `DocNumber` | nominal, `<time dateTime>`, nomor mono | — |
| `ProcessRail` | `steps`, `current` | `<ol>`, `aria-current="step"`, status sr-only |
| `CtaButton` | CTA expressive (label bergulir, + → ↗) | efek juga saat fokus keyboard |
| `useFlashToasts(flash)` | dipakai di kedua layout (menggantikan efek duplikat) | — |

Navigasi memakai `<a>`/`<Link>` dengan `buttonVariants(...)`, bukan `Button render=<a>`,
agar semantik link tetap benar.

## 5. Galeri `/_design-system`

- Terdaftar hanya bila `App\Support\InternalTools::enabled()` (`local`, `testing`, `e2e`);
  closure juga `abort_unless(...)` → 404 bila environment berubah. Middleware `auth` + `role`
  staf (8 role); customer → 403, tamu → login. Diuji oleh `DesignSystemRouteTest`
  dan masuk `RouteAccessMatrix`.
- Isi: tipografi, palet, tombol (varian/ukuran/state/loading/CTA), input & validasi, kartu,
  tabel (sticky/compact/filter/empty), seluruh status badge, dialog & popover, empty state,
  loading, motion (count-up, reveal, ProcessRail), responsif (indikator breakpoint).
  Data statis; form `preventDefault`, tidak ada request tulis.
- Screenshot: `tests/e2e/__screenshots__/desktop/internal-design-system.png`,
  `mobile/internal-design-system.png`, `quality/responsive-design-system-tablet.png`.

## 6. Halaman percontohan — `Finance/Invoices/Index`

Props, route, query backend, dan aturan Ketua (tanpa "Buat Invoice") tidak berubah.
Perubahan UI: PageHeader, Section, QueueRow untuk antrean, SegmentedFilter pelunasan
(Semua / Belum Lunas / Lunas — turunan status yang sama dengan badge sebelumnya),
SearchField, tabel token dengan `DocNumber`/`Money`/`StatusBadge`, nama aksesibel untuk
ikon cetak, dan `<button>` di dalam `<a>` dihapus. Screenshot:
`desktop/finance-finance-invoices-index.png`, `…-ketua.png`, `mobile/finance-finance-invoices-index.png`,
`quality/responsive-finance-invoices-index-tablet.png`.

## 7. Perbaikan bug

1. **Kanban PPC** — `js.purchaseOrder` → `js.purchase_order` (props Inertia snake_case).
   Diuji `PpcKanbanPropsTest` + E2E "kartu Kanban PPC menampilkan customer dan proyek".
2. **`finance.invoices.pay`** — audit: method `markAsPaid` ditambahkan 27 Jul 2026 (`25a7a15`)
   dan dihapus 25 Agu 2026 (`bfc859c`) bersamaan dengan diperkenalkannya alur Kuitansi;
   pemanggil di frontend ikut dihapus. Sejak itu route menghasilkan HTTP 500 untuk Staff Finance
   tanpa mengubah data. Alur pelunasan yang berlaku: customer unggah bukti
   (`pending_dp_verification` / `pending_verification`) → Finance `approve-dp` (`dp_paid`) /
   `reject` (`*_payment_failed`) / terbitkan Kuitansi (`paid`). Tindakan: route mati dihapus
   (tidak ada kemampuan bisnis yang hilang). `InvoicePaymentFlowTest` mengunci aturan bahwa
   invoice hanya menjadi `paid` melalui penerbitan Kuitansi dan alur DP dua tahap.

## 8. Pengujian

| Suite | Hasil |
|---|---|
| `php artisan test` | 48/48 (1.992 assertion) — termasuk matriks akses (80 route), alur pembayaran, Kanban props, galeri |
| Playwright smoke | 55/55 (54 halaman/state + regresi Kanban) |
| Print | 10/10 identik 0 piksel |
| Visual desktop + mobile | 60/60, stabil pada 2 run paralel berturut-turut |
| axe-core (WCAG 2.2 AA) | 0 pelanggaran: galeri, percontohan (staf & ketua), ConfirmDialog terbuka |
| Keyboard | 6/6: indikator fokus di 45 tab stop, SegmentedFilter, focus trap dialog, SearchField, percontohan |
| Responsif | 8/8: galeri & percontohan @ 390/768/1024/1440 — tanpa overflow horizontal, target ≥ 24 px |
| `npm run build` | Lulus |

Laporan axe halaman lama (belum dimigrasi, hanya laporan): 44 halaman dipindai, 9 bersih;
`color-contrast` (34 halaman, 327 node), `button-name` (27 halaman, 29 node — tombol ikon tanpa label),
`label` (8 halaman, 19 node). Detail: `evidence/phase-2/a11y-legacy-report.json`.

## 9. Temuan teknis selama Fase 2

- Teks `sr-only` (posisi absolute) di dalam `<main>` yang tidak berposisi membuat dokumen
  memiliki tinggi "hantu"; komponen yang memakai sr-only kini memberi konteks `relative`.
- `:read-only` juga cocok dengan `input[type=file]`; Input kini memakai selector `[readonly]`.
- Tangkapan layar halaman sangat tinggi (> 4.000 px) memakai teknik un-clip; halaman lain
  tetap memakai teknik perluasan viewport sehingga baseline lama tidak berubah.
