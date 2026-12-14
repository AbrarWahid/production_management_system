# Fase 1 — Fondasi Design System "Engineered Clarity"

Fase ini hanya memasang fondasi (token, font, global styling, motion). Belum ada
halaman yang didesain ulang; seluruh 41 halaman tetap dirender dengan markup lama,
sehingga perubahan yang terlihat terbatas pada **font (Inter → Geist)** dan
**warna aksi (`--primary` #003780 → #1F4FCC)**.

## 1. Struktur file

| File | Isi |
|---|---|
| `resources/css/app.css` | Entry: import Tailwind, shadcn, font, design system; base layer; reduced-motion |
| `resources/css/design-system/theme.css` | `@theme static` → utility Tailwind (warna semantik, tipografi, radius, spacing, shadow, easing) + `@utility` kustom |
| `resources/css/design-system/tokens.css` | Primitive `--pms-*`, durasi motion, variabel shadcn, kunci permukaan dokumen, blok `.dark` (belum dipakai) |
| `resources/js/lib/motion.js` | Token motion untuk Framer Motion (easing, durasi, tier, variants) |
| `resources/js/lib/surface.js` | Penanda permukaan `app` / `document` untuk halaman cetak |

## 2. Warna

Primitive (`--pms-*`) tidak dipakai langsung di markup; gunakan token semantik.

| Utility | Nilai | Peran |
|---|---|---|
| `bg-canvas` | #F5F5F7 | Latar aplikasi (dipakai mulai Fase 3) |
| `bg-surface` / `bg-surface-sunken` | #FFFFFF / #EDEDF0 | Panel / area tenggelam |
| `border-line` / `border-line-strong` | #E3E3E8 / #C9C9D1 | Garis |
| `text-ink` / `-secondary` / `-muted` / `-subtle` | #111111 / #3A3A40 / #6B6B73 / #9A9AA3 | Teks (subtle hanya dekoratif, < 4.5:1) |
| `bg-signal` (+`-hover`, `-pressed`, `-tint`, `-soft`) | #1F4FCC (#183FA6, #143388, #EEF2FF, #DCE4FC) | **Warna aksi utama** (≈7:1 terhadap putih) |
| `bg-brand` (+`-strong`, `-deep`) | #003780 (#002A63, #001A3D) | **Identitas Polman** (logo, footer, panel brand) |
| `{bg,text,border}-status-{tone}-{bg,fg,dot,line}` | 5 tone | Status semantik |

Status semantik (kontras fg/bg ≥ 6,5:1):

| Tone | Contoh status bisnis (pemetaan final di Fase 2) |
|---|---|
| `neutral` | Antrean, draft, pending produksi |
| `info` | Sedang diproses, menunggu verifikasi |
| `warning` | Menunggu customer, belum lunas, tahap DP |
| `success` | Disetujui, selesai, terkirim, lunas |
| `danger` | Ditolak, pembayaran gagal |

Variabel shadcn (`--primary`, `--ring`, `--border`, dst.) dipetakan ke palet baru,
sehingga komponen `Components/ui/*` otomatis mengikuti. `--background` sengaja tetap
putih pada Fase 1 (kanvas abu diterapkan bersama AppShell di Fase 3).

## 3. Tipografi

- **Geist Variable** (`font-sans`, `font-display`) dan **Geist Mono Variable** (`font-mono`),
  paket `@fontsource-variable/geist@5.3.0` & `geist-mono@5.3.0`, lisensi **SIL OFL 1.1**,
  di-bundle lokal (tanpa CDN). Versi 5.3.1 tidak dipakai karena baru terbit < 7 hari.
- Skala (`text-*`, ukuran fluid dengan `clamp`, line-height/letter-spacing/weight ikut):

| Utility | Desktop → mobile | Pemakaian |
|---|---|---|
| `text-display-2xl` | 96 → 48px | Hero Landing |
| `text-display-xl` | 64 → 36px | Judul section expressive |
| `text-display-lg` | 48 → 28px | Kalimat pernyataan, angka statistik |
| `text-heading-1` | 32 → 24px | Judul halaman |
| `text-heading-2` / `-3` | 24px / 18px | Judul section / kartu |
| `text-body-lg` / `body` / `body-sm` | 18 / 16 / 14px | Teks |
| `text-caption` | 12px | Keterangan |
| `eyebrow` | 12px uppercase +0.08em | Label kecil ala "MAKING A DIFFERENCE" |
| `text-data` + `doc-number` / `numeric` | 14px mono, tabular | No. SPK/PO/DO/INV, nominal Rupiah |

## 4. Radius, spacing, elevasi

- Radius: `rounded-sm` 6px · `rounded-md` 8px (default, ciri Loop) · `rounded-lg` 12px (panel) ·
  `rounded-xl` 16px (media/hero). Nilai lama: 6/8/10/14px — pergeseran maksimal 2px.
- Spacing semantik: `*-gutter` (16→32px fluid), `*-panel-gap` (16px), `*-stack` (32→48px),
  `*-section` (64→128px). Contoh: `px-gutter`, `gap-panel-gap`, `space-y-stack`, `py-section`.
- Container: `max-w-content` 80rem · `max-w-form` 56rem · `max-w-prose` 42rem.
- Elevasi datar: `shadow-raised` (hairline) dan `shadow-overlay` (popover/dialog/menu saja).
- Utility: `surface-panel`, `transition-ui`, `focus-ring`.

> **Aturan penamaan token:** nama token spacing/container tidak boleh sama dengan kata
> kunci utility Tailwind. Saat implementasi, `--spacing-block` sempat membuat utility
> `inline-block` ikut mendapat `inline-size` dan menggeser judul Invoice cetak —
> terdeteksi oleh test cetak 0-piksel, lalu diganti menjadi `--spacing-stack`. Setiap
> perubahan token wajib diverifikasi dengan diff selector CSS (lihat §8).

## 5. Motion

| Token | CSS | JS (`lib/motion.js`) |
|---|---|---|
| Easing presisi (kurva Loop) | `ease-precise` = `cubic-bezier(0.2,0.03,0.02,0.99)` | `ease.precise` |
| Easing standar / keluar | `ease-standard`, `ease-exit` | `ease.standard`, `ease.exit` |
| Durasi | `--duration-instant` 120 · `fast` 200 · `base` 320 · `slow` 600 · `reveal` 800 ms | `duration.*` (detik) |

- Tier `operational` (antrean, tabel, form, Kanban): ≤ 200–320 ms, jarak gerak 4px,
  tanpa reveal saat scroll. Tier `expressive` (Landing, Auth, hero dashboard): 800 ms, 16px, stagger 0,1 s.
- Reduced motion: `MotionConfig reducedMotion="user"` (transform/layout Framer Motion dilewati,
  terverifikasi: 14 frame animasi → 2 nilai) + CSS global yang memangkas durasi animasi/transisi;
  spinner `animate-spin` tetap berputar sebagai indikator proses.
- Tidak ada GSAP/Three.js; Framer Motion yang sudah ada dipakai.

## 6. Global styling & perlindungan dokumen cetak

- `<html lang="id">` (APP_LOCALE tidak diubah), `<meta name="color-scheme" content="light">`.
- Toaster dikunci `theme="light"` (sebelumnya mengikuti tema OS tanpa ThemeProvider).
- Progress bar Inertia memakai `#1F4FCC`.
- `<html data-surface="document">` di-render server-side untuk setiap komponen `*/Print`
  (diperbarui juga saat navigasi Inertia). Pada permukaan ini font (Inter, monospace sistem),
  radius, dan seluruh variabel warna shadcn dikunci ke nilai lama → 5 dokumen resmi tetap
  identik 0 piksel di layar maupun `@media print`.

## 7. Pembersihan (setelah verifikasi tidak ada dependensi aktif)

| Dihapus | Bukti tidak terpakai |
|---|---|
| `<link>` Figtree (bunny.net) di `app.blade.php` | Tidak ada di CSS hasil build; font aktif Inter/Geist |
| `tailwind.config.js` (gaya v3) | Tailwind v4 tidak memuatnya (tanpa `@config`); Figtree tidak muncul di CSS build |
| `@tailwindcss/forms` | Hanya diimpor oleh `tailwind.config.js` |
| `@fontsource/roboto` | Tidak ada referensi di `resources/` |
| `components.json` → `"config": ""` | Konvensi shadcn untuk Tailwind v4 |

Dipertahankan: `@fontsource-variable/inter` (wajib untuk permukaan dokumen),
`next-themes` (tidak lagi diimpor; kandidat dihapus atau dipakai saat dark mode).

## 8. Verifikasi

| Pemeriksaan | Hasil |
|---|---|
| `npm run build` | Lulus. CSS 134,28 → 144,16 kB (gzip 21,96 → 23,74 kB; +1,8 kB untuk token statis & @font-face) |
| Font yang diunduh halaman aplikasi | Geist latin 29,4 kB (sebelumnya Inter latin 48,3 kB) |
| `php artisan test` | 39/39 lulus, 1.882 assertion |
| Playwright smoke | 53/53 halaman & state dirender tanpa error, komponen Inertia sama |
| Playwright print | 10/10 identik 0 piksel |
| Diff selector CSS lama vs baru | Hanya penambahan token `:root`; 2 selector hilang (`.accent-foreground`, `.ring`) berasal dari kata di `tailwind.config.js` yang dipindai otomatis, tidak dipakai markup |
| Playwright visual | 57 dari 58 berbeda 1–5% piksel (font & warna aksi, sesuai harapan); 1 identik (cetak Quotation versi customer) |

Baseline visual **belum** diperbarui agar dapat ditinjau. Setelah disetujui:
`npm run test:e2e:baseline` (hanya desktop & mobile). Baseline dokumen cetak tidak
boleh diperbarui tanpa persetujuan eksplisit.
