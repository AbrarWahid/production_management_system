# Fase 4 — Landing, Public Experience & Authentication

## Landing (`Pages/Landing.jsx`)
Komposisi editorial: header melayang → panel hero media (foto lokal, gradasi brand-deep, headline
display-2xl kiri-bawah, panel ringkasan + CTA kanan) → pernyataan display-lg → `01 Layanan`
(kartu brand besar + 2 kartu, ikon + → ↗) → `02 Alur Layanan` (7 tahap nyata sesuai route:
RFQ, kajian kelayakan, penawaran, PO, produksi internal/vendor, surat jalan, invoice & kuitansi)
→ `03` panel CTA gradasi signal→brand → footer brand-deep dengan wordmark besar.
Tanpa statistik atau klaim yang tidak didukung data.

## Hero & aset
`public/images/hero/polman-{960,1442}.webp` + crop mobile `polman-mobile-560.webp` (`<picture>`,
`fetchpriority="high"`, width/height eksplisit). PNG 1.617 kB → WebP 172 kB (desktop) / 84 kB (mobile).
AVIF tidak tersedia di tooling lokal (Pillow tanpa AVIF). Keterbatasan: foto sumber hanya
1442×648 px — memadai hingga 1440 px, tetapi lunak di layar retina/≥1600 px. Rekomendasi:
foto resmi Polman ≥ 2880 px (gedung + lantai produksi/mesin + aktivitas pelatihan).

## Motion
Intro hero sekali per sesi (`sessionStorage`), dilewati penuh untuk reduced-motion; baris headline
naik dari mask (clip), panel CTA fade-up tertunda. Gambar hero tidak pernah disembunyikan
(LCP = gambar, tidak menunggu animasi). Reveal section `whileInView` sekali, stagger 80 ms;
hover kartu (ikon + → ↗, panah geser); underline nav; dialog RFQ scale/fade via base-ui.

## RFQ dialog (`Components/landing/RfqDialog.jsx`)
Headless UI → base-ui Dialog. Logika `useForm`, field, `forceFormData`, route
`public-inquiry.store`, validasi, error & loading disalin apa adanya. Baru: indikator 2 langkah
(`aria-current="step"`), judul/deskripsi dialog semantik, tombol tutup berlabel, semua label
terhubung ke kontrolnya, popup tidak melebihi `100dvh`, area isi scroll sendiri.

## Autentikasi (6 halaman)
`GuestLayout`: kolom form + panel media inset (lg+), tombol kembali ke Beranda.
`Components/auth/AuthKit.jsx`: `AuthHeader`, `AuthField` (label selalu terlihat, `aria-invalid`,
`aria-describedby`, error `role="alert"`), `AuthNotice` (`role="status"`). Field, route,
`reset()` dan toast tiap halaman tidak berubah. Teks Breeze berbahasa Inggris diterjemahkan.
