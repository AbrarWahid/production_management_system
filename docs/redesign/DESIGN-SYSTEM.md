# Engineered Clarity — Panduan Design System PMS Polman

Panduan utama. Dokumen per fase (`phase-*.md`) dan folder `evidence/` dipertahankan sebagai riwayat dan bukti pengujian.

## 1. Prinsip
1. **Ekspresif di pintu masuk, tenang di operasional.** Landing, auth, dan sapaan dashboard boleh editorial; antrean, tabel, form, dan Kanban mengutamakan kepadatan dan keterbacaan.
2. **Alur nyata sebagai narasi.** Inquiry → Quotation → PO → Job Sheet → Produksi/Vendor → Surat Jalan → Invoice → Kuitansi. Jangan menampilkan tahap fiktif atau tahap yang belum tercapai sebagai selesai.
3. **Satu sumber kebenaran.** Warna dari token, label status dari `lib/status.js`, format dari `lib/format.js`, motion dari `lib/motion.js`.
4. **Backend tetap penentu.** Menyembunyikan tombol bukan otorisasi; setiap aksi tetap dilindungi route/middleware dan diuji (matriks akses + E2E 403).

## 2. Token warna (`resources/css/design-system/`)
| Peran | Utility | Pemakaian |
|---|---|---|
| Kanvas & permukaan | `bg-canvas`, `bg-surface`, `bg-surface-sunken` | latar halaman, panel, area tenggelam |
| Tinta | `text-ink`, `text-ink-secondary`, `text-ink-muted`, `text-ink-subtle`, `text-ink-inverse` | hierarki teks (muted ≥ 4.5:1 di surface) |
| Garis | `border-line`, `border-line-strong` | pembatas, hover |
| Signal (aksi) | `bg-signal`, `text-signal`, `bg-signal-tint`, `hover:text-signal-hover` | CTA, tautan, fokus (`ring-ring`) |
| Brand (identitas) | `bg-brand`, `text-ink-inverse` | hero, kartu unggulan, bar ringkasan sticky |
| Status | `status-{neutral,info,success,warning,danger}-{bg,fg,dot,line}` | hanya lewat `StatusBadge` / panel status |

Dilarang: palet Tailwind langsung (`slate-*`, `blue-600`, …) di halaman aplikasi. Pengecualian terkunci: dokumen cetak resmi (`*/Print.jsx`, surface `document` memakai Inter).

## 3. Tipografi
Geist Variable + "Geist Fallback" bermetrik sama (CLS 0). Skala: `text-display-{2xl,xl,lg}`, `text-heading-{1,2,3}`, `text-body-lg`, `text-body`, `text-body-sm`, `text-caption`, `text-eyebrow`, `text-data`. Angka/nomor dokumen: `numeric` / `DocNumber` (Geist Mono, tabular). `cn()` mengenali skala ini sehingga ukuran + warna tidak saling menimpa.

## 4. Spasi & layout
`px-gutter`, `space-y-stack` (antar-section), `gap-panel-gap`, `py-section`; kontainer `max-w-content` (aplikasi), `max-w-form`, `max-w-prose`. Nama token tidak boleh sama dengan utility Tailwind.

Pola halaman:
- **Daftar operasional:** `PageHeader` → `Section` antrean (`QueueRow`) → `Section` riwayat dengan `SegmentedFilter` + `SearchField` → tabel (`Money` rata kanan, aksi ikon bernama) → `EmptyState`.
- **Customer:** eyebrow "Langkah N · …", kartu berstatus dengan kalimat langkah berikutnya, CTA tunggal yang jelas.
- **Kanban:** kolom berlabel `audience: 'board'`; < lg menjadi wilayah geser horizontal (`role="region"`, fokus keyboard).

## 5. Komponen (`resources/js/Components/system/`, galeri `/_design-system`)
`PageHeader`, `Section`, `QueueRow`, `StatCard`, `StatusBadge`, `DocNumber`, `Money`, `DateText`, `SegmentedFilter`, `SearchField`, `EmptyState`, `ConfirmDialog`, `FormSection`, `FormField`, `ProcessRail`, `CtaButton`, `PrintToolbar`. Editor bersama per modul: `components/dpb/{QuotationEditor,JobSheetEditor}`, `components/logistik/{OutboundPoEditor,DeliveryOrderEditor}`.

## 6. Form
- `FormSection` bernomor hanya untuk kelompok yang nyata; label selalu terlihat; wajib = `*` + teks sr-only "(wajib)".
- `FormField` menyambungkan `id`, `aria-invalid`, `aria-describedby`, error `role="alert"`. Select/date picker: `aria-labelledby` ke label.
- Logika `useForm`, payload, `forceFormData`, dan route tidak diubah saat redesign — buktikan dengan `diff` blok di atas `return`.
- Aksi tulis lewat `ConfirmDialog` (`loading` mengunci double submit); bar aksi sticky diberi `scroll-mb` agar field terfokus tidak tertutup.
- Tanggal ditampilkan `date-fns` locale `id`, nilai terkirim tetap `yyyy-MM-dd`.

## 7. Semantik status
Label & tone dari `getStatus(domain, value, { audience, context })` — audience `internal`, `customer`, `board`. Nilai database tidak pernah diubah (mis. `delivered` tampil "Terkirim"). Tahap PO customer: `purchaseOrderStageOf()`.

## 8. Motion
`tiers.operational` (≤ durasi base, stagger 30 ms, jarak 4 px) untuk aplikasi; `tiers.expressive` hanya Landing/auth. Hanya `transform`/`opacity`, tanpa animasi tak berujung. `prefers-reduced-motion` dihormati (diuji).

## 9. Aksesibilitas (target WCAG 2.2 AA)
Satu `h1` per halaman; skip link "Lewati ke konten utama"; fokus terlihat (`ring-3 ring-ring/40`); dialog base-ui (focus trap, Escape, fokus kembali — jangan `autoFocus` di dalam dialog); tombol ikon wajib `aria-label`; target sentuh ≥ 24 px, kontrol utama 40–44 px dan `pointer-coarse:` 44 px. Uji: `npx playwright test --project=quality` (axe 44/44 + keyboard + reflow 320/640 px + touch + reduced motion).

## 10. Responsif
Lebar uji 390, 600, 768, 900, 1024, 1200, 1440 + 320 (zoom 400%), 640 (zoom 200%), landscape 844×390. Tanpa scroll horizontal halaman; yang boleh menggulir sendiri hanya tabel data, papan Kanban, dan rail filter.

## 11. Perlindungan dokumen cetak
Lima dokumen (Quotation, Job Sheet, Surat Jalan, Invoice, Kuitansi) dikunci 0 piksel di mode layar dan cetak. Isi dokumen tidak boleh diubah. Kontrol layar memakai `PrintToolbar` (`print:hidden`, fixed). Mengubah toolbar hanya boleh memperbarui `*.screen.png` setelah diff terbukti hanya di area toolbar; `*.print.png` tidak boleh berubah.

## 12. Alur baseline screenshot
1. `npm run build`.
2. Jalankan proyek terkait (`desktop`, `mobile`, `print`, `quality`).
3. Buat composite lama/baru (lihat `evidence/*/README.md`), tinjau, catat persentase piksel.
4. `--update-snapshots=changed` hanya untuk baseline yang sudah ditinjau; pastikan `git status` hanya memuat file itu dan `__screenshots__/print` bersih kecuali disetujui.
5. Jalankan dua kali berturut-turut untuk memastikan stabil.
6. Uji yang menulis data hanya di proyek `mutation` (SQLite `database/e2e.sqlite`, selalu terakhir).
