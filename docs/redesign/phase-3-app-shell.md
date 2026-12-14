# Fase 3 — App Shell, Navigation Architecture & Responsive Navigation

## Arsitektur

```
AuthenticatedLayout ─┐                        ┌─ StaffShell    (sidebar panel + top bar + drawer)
                     ├─ AppShell(frame) ──────┤
CustomerLayout ──────┘   · useFlashToasts     └─ CustomerShell (floating top nav + profile menu + drawer)
                         · navigationFor(role) / resolveLocation()  ← lib/navigation.js
```

- `resources/js/lib/navigation.js` — satu sumber navigasi untuk 9 role (5 area), label role,
  `isMonitorRole` (Ketua), judul halaman & breadcrumb. Hanya tampilan; middleware backend tetap otoritas.
- `resources/js/Layouts/AppShell.jsx` — shell tunggal. `AuthenticatedLayout`/`CustomerLayout`
  kini pembungkus tipis sehingga 30 halaman tidak perlu diubah. Persistent layout tetap ditunda.
- `resources/js/Components/shell/ShellParts.jsx` — Brand, NavList (indikator aktif), Breadcrumb,
  MonitorChip ("Mode Pantau"), Avatar, UserMenu (base-ui Menu), logout.
- `resources/js/Components/shell/MobileMenu.jsx` — drawer base-ui Dialog: focus trap, Escape,
  scroll lock, fokus kembali ke pemicu, tertutup saat navigasi.

## Navigasi per role (tidak ada menu yang hilang/bertambah — diuji `shell.spec.js`)

| Role | Menu |
|---|---|
| Customer | Beranda, Inquiries, Quotations, Purchase Orders, Tagihan + CTA "Ajukan Layanan" (`inquiries.create`) |
| Staff/Ketua DPB | Dashboard, Inquiry, Quotation, Job Sheet |
| Staff/Ketua PPC | Dashboard, Manajemen Produksi |
| Staff/Ketua Logistik | Dashboard, Manajemen Vendor, Pengiriman (DO) |
| Staff/Ketua Finance | Dashboard, Invoice, Kuitansi, Pembayaran Vendor |

Semua role: Profil & Keluar. Ketua: chip "Mode Pantau" (top bar & menu akun).
Accordion "Dashboard" dihapus; Dashboard menjadi item biasa.

## Motion
Sidebar masuk sekali per sesi (Framer Motion, `transition.slow`); indikator aktif (bar signal, scale);
drawer & dropdown (CSS `data-starting/ending-style`, `--duration-base`/`fast`, `ease-precise`);
underline hover nav customer (hanya perangkat hover — varian `hover:` Tailwind v4). Reduced motion dihormati.

## Perubahan lain
- PPC Kanban: label "Nama Proyek" → "Jenis Layanan" (sumber tetap `request_type`).
- DO Index: status tampil "Terkirim" via `StatusBadge` (nilai `delivered` tetap).
- `shadcn` dipindah ke `devDependencies` (hanya `shadcn/tailwind.css` saat build).
- Skip link "Lewati ke konten utama"; `scroll-padding-top` pada permukaan app.

## Penyimpanan baseline & evidence (audit)
| Lokasi | Ukuran | Fungsi |
|---|---|---|
| `tests/e2e/__screenshots__/desktop` | 11 MB | baseline regresi (wajib) |
| `…/mobile`, `…/quality`, `…/print` | 2,2 MB · 0,65 MB · 0,74 MB | baseline regresi (wajib) |
| `docs/redesign/evidence/phase-1..3` | 3,2 · 1,1 · 2,7 MB | bukti tinjauan (JPEG) |

Rekomendasi tanpa LFS/rewrite: (1) evidence fase berikutnya cukup lampiran PR/artefak
`playwright-report` (gitignored) + README berisi tabel diff, hanya 3–5 composite kunci di repo;
(2) baseline desktop non-representatif dapat diganti screenshot viewport (bukan full page)
saat halaman dimigrasi; (3) kompres evidence ke WebP; (4) LFS dipertimbangkan bila repo > 100 MB.
