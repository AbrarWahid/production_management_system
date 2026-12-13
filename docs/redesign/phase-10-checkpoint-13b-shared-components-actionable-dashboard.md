# Fase 10 · Checkpoint 13B — Shared Components & Dashboard yang Actionable

UI-only. Tidak ada perubahan backend, controller, model, route, migration, Finance, workflow, otorisasi, atau template cetak. Baseline visual **tidak** diperbarui. Production tidak diakses.

## 1. Executive summary

- **Koreksi atas temuan 13A F1:** kartu KPI dashboard **sudah** berupa tautan Inertia ke rute yang valid. 13A hanya memeriksa `StatCard.jsx` dan melewatkan pembungkus `Link` di `Dashboard.jsx`. Masalah sebenarnya adalah **affordance**: kartu tidak terlihat bisa diklik (hanya perubahan border saat hover) dan tujuannya tidak disebut.
- **Kartu KPI:** kini menampilkan isyarat tujuan yang terlihat ("Buka daftar Invoice ↗"), elevasi saat hover/fokus, dan umpan balik tekan. Animasi transform hanya berjalan bila `motion-safe`.
- **Label status:** dilokalkan ke bahasa Indonesia tanpa mengubah nilai internal.
- **Regresi:** Laravel 532/532; smoke 57, print 5, quality 449 (termasuk test baru), mutation 26. Visual: 8 snapshot berbeda **sesuai desain** (§12); baseline belum diperbarui dan menunggu persetujuan.

## 2. Scope implementasi

| Temuan 13A | Status 13B |
|---|---|
| F1 KPI tidak bisa diklik | **dikoreksi**: sudah tautan; affordance diperbaiki |
| F4 label status campur bahasa | **selesai** |
| F10 umpan balik navigasi | sudah ada (progress Inertia `#1F4FCC`, delay bawaan 250 ms); **tidak diubah** |
| F6 header, F11 skeleton, F13 sidebar | **ditunda** (§14) |

## 3. Audit komponen existing

- `Dashboard.jsx`: `DIVISIONS[*].stats` sudah memuat `route`; kartu dibungkus `<Link href={route(...)}>` dengan teks sr-only ", buka modul".
- `StatCard`: count-up menghormati `useReducedMotion`; tidak punya isyarat aksi.
- **Filter via URL:** tidak ada halaman daftar yang membaca query parameter (tidak ada `URLSearchParams`/`params.get`). Karena itu kartu membuka **daftar**, bukan data terfilter, dan labelnya tidak mengklaim terfilter.
- `status.js`: sumber tunggal label (audience `internal`/`customer`/`board`).
- Progress navigasi: `createInertiaApp({ progress: { color: '#1F4FCC' } })`.

## 4. KPI dan tujuan navigasi

| KPI | Rute | Label yang tampil |
|---|---|---|
| DPB: Total Pengajuan | `dpb.inquiries.index` | Buka daftar Inquiry |
| DPB: Quotation Aktif | `dpb.quotations.index` | Buka daftar Quotation |
| DPB: PO Menunggu Proses, Job Sheet Aktif | `dpb.job-sheets.index` | Buka daftar Job Sheet |
| PPC: Antrean, Sedang Diproses, Selesai | `ppc.job-sheets.index` | Buka papan produksi |
| Logistik: Antrean PO Vendor, Menunggu Vendor | `logistik.outbound-pos.index` | Buka daftar PO Vendor |
| Logistik: Siap Kirim, DO Terbit | `logistik.delivery-orders.index` | Buka daftar Surat Jalan |
| Finance: Antrean Invoice, Invoice Belum Lunas | `finance.invoices.index` | Buka daftar Invoice |
| Finance: Verifikasi Pembayaran | `finance.receipts.index` | Buka daftar Kuitansi |
| Finance: Tagihan Vendor | `finance.vendor-payments.index` | Buka pembayaran vendor |

Rute dan perhitungan KPI tidak berubah. **Kebutuhan lanjutan:** filter via query parameter di halaman tujuan (mis. Invoice "belum lunas") agar kartu membuka data terfilter. Ini perlu perubahan halaman daftar dan dicatat untuk 13C/13E.

## 5. Perubahan shared components

- **`StatCard`:** prop opsional `actionLabel`, berupa teks aksi + ikon `ArrowUpRight` (ikon `aria-hidden`). Ikon bergeser 2 px saat hover/fokus pada `group` (`motion-safe` saja). Tanpa `actionLabel`, tampilannya sama seperti sebelumnya.
- **`Dashboard`:**
  - kartu memberi `actionLabel` = `Buka <tujuan>`;
  - `group-hover`/`group-focus-visible` memakai token `shadow-raised`;
  - tekan: `motion-safe:active:scale-[0.99]`;
  - teks sr-only ", buka modul" dihapus karena nama aksesibel kini memuat teks aksi yang terlihat.
- Tidak ada token baru.

## 6. Pemetaan lokalisasi status (presentasi saja)

| Domain · nilai | Sebelum (internal) | Sesudah |
|---|---|---|
| inquiry · `pending` | Pending Approval | **Menunggu Kajian** |
| inquiry · `feasible_inhouse` | Approved (Inhouse) | **Layak (Inhouse)** |
| inquiry · `feasible_outhouse` | Approved (Outhouse) | **Layak (Outhouse)** |
| inquiry · `rejected` | Rejected | **Ditolak** |
| quotation · `pending_customer_approval` | Pending Approval | **Menunggu Persetujuan Customer** |
| quotation · `draft` | Draft | **Draf** |
| filter Inquiry DPB | Pending / Rejected | Menunggu / Ditolak |
| filter Quotation DPB | Pending Approval | Menunggu Persetujuan |

- **Alasan kosakata:** keputusan DPB adalah kajian *kelayakan*, sehingga "Layak". Istilah "Inhouse/Outhouse" dipertahankan karena itu kosakata modul (tab, editor, Kanban). Label customer tidak berubah.
- **Yang tidak berubah:** nilai enum, filter (`value`), API, cetak.

## 7. Umpan balik loading dan navigasi

Progress bar Inertia sudah aktif (biru aksi, muncul setelah 250 ms), jadi tidak ada perubahan. Skeleton bersama **tidak** ditambahkan, karena halaman dirender server lewat Inertia dengan data lengkap; skeleton akan menjadi "palsu". Skeleton hanya relevan untuk muatan parsial di masa depan.

## 8. Perilaku motion

Hanya transform/opacity berdurasi `--duration-fast` (200 ms) dengan `ease-precise`; elevasi lewat bayangan, tanpa perubahan ukuran layout. Semua transform memakai prefix `motion-safe:`. Count-up dan stagger yang sudah ada tetap menghormati `MotionConfig reducedMotion="user"`.

## 9. Perilaku responsif

Teks aksi berukuran `text-caption`, satu baris pendek, sehingga kartu tidak overflow. Quality (390–1440 px: tanpa overflow, target ≥ 44 px) lulus, termasuk dashboard per peran. Mobile dashboard Finance berubah tinggi sedikit (§12).

## 10. Aksesibilitas

- **Temuan saat implementasi:** `aria-label` eksplisit pada tautan KPI memicu axe `label-content-name-mismatch` (WCAG 2.5.3). `aria-label` dihapus; nama aksesibel kini berasal dari konten yang terlihat (label, nilai sr-only, deskripsi, teks aksi).
- **Hasil:** axe 0 pelanggaran di semua dashboard (`dashboard.spec.js`, 9 peran).
- **Belum diperiksa:** screen reader manual.

## 11. Hasil test

| Suite | Hasil |
|---|---|
| Build | lulus |
| Laravel | 532/532 |
| Playwright smoke / print / quality | 57/57 · 5/5 · 449/449 |
| Test baru (`dpb.spec.js`) | 4 KPI adalah tautan dengan nama dan teks "Buka …", tiap rute HTTP 200, Enter pada KPI pertama → `/dpb/inquiries` |
| Test diperbarui (`dpb.spec.js`) | asersi teks filter "Pending Approval" → "Menunggu Kajian". Nilai filter tidak berubah; hanya label tampilan |
| Otorisasi | `dashboard.spec.js`: setiap tautan di dashboard tiap peran < 400 (tanpa 403) |
| Mutation | 26/26 |

## 12. Perbedaan regresi visual (disengaja; baseline TIDAK diperbarui)

**8 snapshot berbeda:**
- desktop: `dpb-dashboard`, `ppc-dashboard`, `logistik-dashboard`, `finance-dashboard` (teks aksi pada KPI);
- desktop: `dpb-inquiries-index`, `dpb-quotations-index`, `dpb-quotations-index-ketua` (label status dan filter);
- mobile: `finance-dashboard`.

**Lulus tanpa perubahan:** 48 snapshot lain dan 38 dilewati sesuai desain. Print 5/5 dengan 0 piksel.

Gambar aktual ada di `docs/redesign/evidence/phase-10/13b-visual-diff/`. Pembaruan baseline (`--update-snapshots` hanya untuk 8 nama ini) **menunggu persetujuan**.

## 13. File yang berubah

- `resources/js/Components/system/StatCard.jsx`
- `resources/js/Pages/Dashboard.jsx`
- `resources/js/lib/status.js`
- `resources/js/Pages/DPB/Inquiries/Index.jsx`
- `resources/js/Pages/DPB/Quotations/Index.jsx`
- `tests/e2e/dpb.spec.js`
- `docs/redesign/evidence/phase-10/13b-visual-diff/*` (8 PNG)
- dokumen ini

## 14. Isu yang tersisa

- Kartu belum membuka data **terfilter**, karena halaman tujuan tidak mendukung filter URL (perlu checkpoint terpisah).
- Header aplikasi (F6) dan sidebar kosong (F13) belum diubah. Ini butuh keputusan konten aksi per halaman, dan 13B dibatasi pada komponen yang terbukti bermasalah.
- 8 baseline visual perlu disetujui.
- Screen reader manual dan tablet 768 px secara visual: NOT REVIEWED.

## 15. Checkpoint berikutnya yang direkomendasikan

1. **Persetujuan baseline 8 snapshot** (tinjau gambar di evidence).
2. **13C — panel "Perlu tindakan"**, dengan persetujuan perubahan backend props; sekalian filter URL untuk tujuan KPI.

## 16. Keputusan GO/NO-GO

| Keputusan | Status |
|---|---|
| 13B (UI) | **PASS**, dengan syarat persetujuan baseline visual |
| Production | tetap **NO-GO** |
