# Fase 10 · Checkpoint 13A — Audit UI/UX Premium & Proposal Desain

Hanya audit dan proposal. Tidak ada perubahan UI, kode, baseline screenshot, migration, atau data. Production tidak diakses.

## 1. Executive summary

PMS sudah berada di level **"aplikasi operasional yang rapi dan konsisten"**: token desain matang, tipografi Geist berskala jelas, identitas Navy Polman kuat, tabel padat dan mudah dipindai, motion terkendali dengan dukungan `prefers-reduced-motion`, dan aksesibilitas otomatis bersih. PMS **belum** mencapai level **premium industri** seperti referensi, karena empat hal:

1. **Dashboard tidak actionable.** Kartu KPI hanya angka (tidak bisa diklik), tanpa daftar tindakan berikutnya, dan separuh bawah layar kosong.
2. **Landing kuat secara visual, tetapi storytelling-nya tipis.** Tidak ada bukti/kredibilitas (fasilitas, kapabilitas, capaian) dan ritme scroll-nya generik.
3. **Daftar operasional tanpa pagination server.** Semua baris dimuat sekaligus; risiko nyata pada volume production.
4. **Inkonsistensi kecil yang menurunkan kesan premium.** Contohnya label status berbahasa Inggris di UI berbahasa Indonesia, header aplikasi yang nyaris kosong, dan Kanban mobile tanpa penanda kolom.

Tidak ada temuan P0. Ada 5 temuan P1; sebagian besar dapat diperbaiki lewat shared components **tanpa backend**.

## 2. Metodologi

- **Screenshot existing (8, tanpa screenshot baru):**
  - `tests/e2e/__screenshots__/desktop/publik-landing.png`
  - `tests/e2e/__screenshots__/mobile/publik-landing.png`
  - `tests/e2e/__screenshots__/desktop/finance-finance-dashboard.png`
  - `tests/e2e/__screenshots__/desktop/ppc-ppc-dashboard.png`
  - `tests/e2e/__screenshots__/desktop/dpb-dpb-inquiries-index.png`
  - `tests/e2e/__screenshots__/desktop/dpb-dpb-quotations-create.png`
  - `tests/e2e/__screenshots__/mobile/ppc-ppc-kanban.png`
  - `tests/e2e/__screenshots__/desktop/logistik-logistik-dashboard.png` (path saja; komposisi sama dengan dashboard lain, dari kode)
- **Source code:**
  - layout: `resources/js/Layouts/AppShell.jsx`;
  - halaman: `Pages/Dashboard.jsx`, `Pages/Landing.jsx`;
  - komponen: `Components/system/*`, `Components/ui/*`;
  - token: `resources/css/design-system/{tokens,theme}.css`;
  - motion: `resources/js/lib/motion.js`;
  - data dashboard: `routes/web.php`;
  - controller (pagination).
- **Evidence sebelumnya:**
  - 12M: visual desktop 51/51, mobile 13; quality/axe 448/448; responsif 390–1440 px;
  - build (`public/build/assets`).
- **Referensi:** struktur konten `loopindustries.com` (diambil teks). Karakter visual detail (video, animasi) **tidak** diamati langsung.
- **NOT REVIEWED** (tanpa browser interaktif pada checkpoint ini):
  - rasa animasi saat runtime;
  - hover/press state live;
  - screen reader manual;
  - tablet 768 px secara visual.

## 3. Penilaian UI saat ini

| Dimensi | Nilai | Catatan |
|---|---|---|
| Identitas Polman | Kuat | Navy `#003780` sebagai kartu sorotan dan CTA, biru aksi `#1F4FCC`, logo dan foto kampus di hero |
| Hierarki tipografi | Baik | `text-display-lg` untuk judul, eyebrow kapital, nomor dokumen monospace |
| Konsistensi komponen | Baik | 15 komponen sistem (StatCard, StatusBadge, QueueRow, ProcessRail, FormSection, dll.) dipakai lintas modul; warna hardcoded hanya pada 5 template cetak (terkunci) |
| Produktivitas | Cukup | Tabel padat dan filter berhitung; dashboard belum mengarahkan tindakan |
| Kesan premium | Sedang | Rapi, tetapi komposisi dashboard dan landing masih "template-like" di bagian bawah halaman |

## 4. Perbandingan dengan Loop Industries

Struktur referensi:
- hero satu kalimat ("PET packaging & Polyester fiber, reinvented.");
- narasi singkat "Making a difference";
- slider sektor bernomor (01 / 02);
- timeline "Strategic Evolution" 01–05;
- kartu produk;
- berita terbaru sebagai bukti kredibilitas.

| Aspek | Loop | PMS | Kesenjangan |
|---|---|---|---|
| Hero statement | sangat ringkas, editorial | ringkas dan kuat ("Rekayasa presisi, dari permintaan hingga pengiriman.") | kecil |
| Narasi bertahap | sektor → evolusi → produk → bukti | layanan → alur 7 tahap → CTA | **tidak ada lapisan bukti** (fasilitas, mesin, kapabilitas, klien) |
| Penomoran ritmis | slider 01/05 | kartu alur 01–07 statis | ritme scroll datar |
| Kredibilitas | berita, kolaborasi | tidak ada | perlu konten nyata Polman |

PMS tidak perlu meniru slider atau berita. Yang diambil adalah **prinsip**: narasi berlapis, bukti nyata, dan ritme.

## 5. Temuan landing page

- **Komposisi:** hero foto gedung dengan overlay navy, headline 3 baris, panel CTA kanan; grid dan whitespace matang. Gambar sudah dioptimalkan (`<picture>` WebP 560/960/1442, `fetchpriority="high"`; PNG 1,6 MB hanya fallback).
- **Storytelling:** layanan (3 kartu) dan alur 7 tahap jelas, tetapi identitas *manufaktur* hanya muncul lewat satu foto gedung. Tidak ada visual mesin/proses, angka kapabilitas, atau contoh hasil produksi.
- **Mobile:** satu kolom sepanjang 5.810 px; 7 tahap ditumpuk sebagai kartu penuh, sehingga scroll panjang tanpa ringkasan.
- **Motion:** 21 elemen `motion` dengan tier `expressive`, sudah mengikuti reduced motion.
- **Footer:** wordmark besar "Produksi Polman" berkarakter. CTA "Pantau penawaran…" berposisi baik.

**Lima peningkatan paling berdampak:**

| No. | Peningkatan | Manfaat | Risiko |
|---|---|---|---|
| 1 | Section **"Kapabilitas"** dengan foto mesin/bengkel nyata dan 3–4 angka faktual | kredibilitas industri | butuh konten dan izin foto dari Polman |
| 2 | Alur 7 tahap menjadi **stepper berprogres** saat scroll (desktop) dan **accordion/stepper ringkas** (mobile) | ritme dan pemahaman; mobile ±40% lebih pendek | layout shift bila tidak dibatasi; wajib fallback reduced motion |
| 3 | Hero: **reveal headline per baris** + parallax ringan pada foto (`transform` saja) | kesan premium | performa pada perangkat lemah; parallax dimatikan di reduced motion/mobile |
| 4 | **Bukti/kemitraan** (logo mitra/klien bila diizinkan) sebelum CTA akhir | kepercayaan | konten |
| 5 | Kartu layanan dengan **visual spesifik per layanan** (bukan ikon generik) | diferensiasi | aset gambar |

## 6. Temuan dashboard

Data: `routes/web.php` hanya mengirim **hitungan** per peran (mis. `finance_pending_invoices`, `ppc_in_progress`).

- **Sapaan:** sudah memakai nama depan pengguna (`user.name.split(' ')[0]`); "Staff" di baseline berasal dari nama akun seeder.
- **Kartu KPI:** `StatCard` tidak memakai `Link`, jadi tidak bisa diklik. Pengguna melihat "1 Antrean Invoice" tetapi harus mencari menunya sendiri.
- **Tindakan berikutnya:** tidak ada daftar item yang menunggu (mis. 3 Invoice terlama yang belum terbit). "Menu Utama" menduplikasi sidebar.
- **Workflow overview:** `ProcessRail` "Posisi Divisi dalam Alur" informatif, tetapi statis (posisi, bukan beban kerja).
- **Ruang:** separuh bawah dashboard dan bagian bawah sidebar kosong. Header atas hanya berisi judul divisi.
- **Grafik:** tidak direkomendasikan otomatis.

| Usulan | Data yang tersedia | Butuh backend? |
|---|---|---|
| Finance: aging tagihan (0–7/8–30/>30 hari) | `invoices.date`, `status` | ya (query agregat baru) |
| DPB: funnel Inquiry → Quotation → PO | `feasibility_status`, relasi | ya |
| PPC: throughput mingguan | tidak ada `completed_at` (hanya `updated_at`) | ya, dan datanya kurang tepat. **Tunda** |

## 7. Temuan halaman operasional

- **Tabel** (`dpb-dpb-inquiries-index.png`): sangat baik. Kolom jelas, nomor monospace, badge status berwarna, filter tab dengan hitungan, pencarian, aksi ikon berlabel aksesibel.
- **Pagination:** **tidak ada** (`paginate()` = 0 pemakaian di controller). Semua baris dikirim, dan pencarian/filter berjalan di klien. Aman di data kecil, berisiko di production.
- **Label status bercampur bahasa:** "Approved (Inhouse)", "Pending Approval", dan "Rejected" di tengah UI berbahasa Indonesia.
- **Form editor** (`dpb-dpb-quotations-create.png`): section bernomor, ringkasan metode/nomor/jumlah baris, bar Grand Total sticky (`sticky bottom-3`, kontainer `pb-40`). Di screenshot full-page bar tampak menutupi section 02; itu artefak capture. Perlu verifikasi di tinggi layar pendek/768 px (NOT REVIEWED).
- **Kanban mobile** (`ppc-ppc-kanban.png`): kolom digulir horizontal; kolom kedua terpotong tanpa indikator jumlah atau posisi kolom.
- **Feedback:** toast via `useFlashToasts` + sonner; empty state via `EmptyState`; konfirmasi via `ConfirmDialog`. Loading skeleton tidak konsisten (Inertia memakai progress default).

## 8. Temuan design system

- **Token:** `tokens.css` + `theme.css` lengkap (warna semantik, display scale, radius, spacing, motion). Permukaan `document` memakai Inter khusus cetak (benar, terkunci).
- **Konsistensi:** tidak ada warna hardcoded di halaman aplikasi (hanya `Print.jsx`).
- **Celah:**
  - `StatCard` belum punya varian "link";
  - `StatusBadge` label campur bahasa (`resources/js/lib/status.js`);
  - header `AppShell` tanpa slot konteks yang dipakai;
  - tidak ada komponen skeleton/loading bersama.
- **State:** fokus terlihat (axe dan keyboard lulus di suite quality). Hover/press live **NOT REVIEWED**.

## 9. Temuan motion & interaksi

- **Fondasi sangat baik:** `ease.precise`; durasi 120–800 ms; tier `operational` (≤ 320 ms, jarak 4 px) vs `expressive`; `MotionConfig reducedMotion="user"` global; `useReducedMotion` di Landing dan StatCard.
- **Dipakai di:** Landing, Dashboard (fade-up dan stagger), AppShell (sidebar), StatCard (count-up), SegmentedFilter (indikator), Auth.
- **Belum ada:** transisi antarhalaman Inertia, skeleton saat navigasi, transisi kolom Kanban.

**Usulan (operasional tetap hemat):**

| Komponen | Trigger | Durasi / easing | Manfaat | Fallback reduced motion |
|---|---|---|---|---|
| Konten halaman | navigasi Inertia | 160 ms fade, `ease.precise` | kontinuitas | tanpa animasi |
| Progress bar Inertia | request > 250 ms | warna `#1F4FCC`, tinggi 2 px | umpan balik | tetap (non-motion) |
| StatCard link | hover/press | 120 ms, elevasi 1 tingkat | affordance klik | tanpa elevasi |

Dampak performa: hanya opacity/transform, sehingga minimal.

## 10. Responsif & aksesibilitas

| Area | Status | Evidence |
|---|---|---|
| Overflow 390–1440 px | PASS (otomatis) | quality 12M |
| Navigasi mobile | ada (`MobileMenu` drawer) | kode `AppShell.jsx` |
| Tabel di mobile | NOT REVIEWED visual (tabel desktop memakai scroll horizontal) | — |
| Kanban mobile | lemah (P2) | `mobile/ppc-ppc-kanban.png` |
| axe WCAG 2.2 AA | 0 pelanggaran otomatis | quality 448/448 |
| Screen reader manual, tablet 768 px | NOT REVIEWED | — |

Kepatuhan WCAG AA **tidak** diklaim penuh hanya dari axe.

## 11. Observasi performa

- **Bundle:** `app` 404 KB, `motion` 168 KB, CSS 128 KB, `ShellParts` 88 KB (belum gzip). Wajar; motion terpisah.
- **Gambar hero:** sudah responsif (WebP).
- **Font:** Geist + Geist Mono + Inter. Inter hanya untuk cetak; bisa dimuat khusus halaman cetak (P3).
- **Tabel panjang:** tanpa pagination, payload dan render tumbuh linear (lihat F3).

## 12. Top 15 temuan

| ID | Halaman/Komponen | Temuan | Evidence | Prioritas | Rekomendasi | Kompleksitas |
|---|---|---|---|---|---|---|
| F1 | Dashboard / `StatCard` | KPI tidak bisa diklik | `StatCard.jsx`; dashboard screenshot | P1 | varian `href` ke daftar terfilter (rute sudah ada) | S |
| F2 | Dashboard | tidak ada "tindakan berikutnya"; separuh bawah kosong; "Menu Utama" duplikat sidebar | finance/ppc dashboard | P1 | panel "Perlu tindakan" (5 item terlama per peran) | M, **backend props** |
| F3 | Semua daftar | tanpa pagination server; semua baris dikirim | `paginate()` = 0 | P1 | pagination server + filter di query | M–H, **backend** |
| F4 | `StatusBadge` / `status.js` | label status campur Inggris/Indonesia | inquiry index | P1 | kosakata Indonesia konsisten (mis. "Disetujui · Inhouse") | S, cek asersi test |
| F5 | Landing | tidak ada lapisan bukti/kapabilitas manufaktur | landing desktop | P1 | section Kapabilitas (konten nyata) | M, **konten** |
| F6 | AppShell header | header hanya judul; ruang tak terpakai | semua halaman staf | P2 | konteks halaman + aksi utama per halaman (slot `actions` sudah ada) | S |
| F7 | Landing mobile | 5.810 px; 7 tahap ditumpuk penuh | mobile landing | P2 | stepper/accordion ringkas | S–M |
| F8 | Landing hero | reveal statis; tanpa ritme scroll | `Landing.jsx` | P2 | reveal per baris + progres alur saat scroll | M |
| F9 | Kanban mobile | kolom terpotong tanpa indikator | mobile kanban | P2 | `SegmentedFilter` kolom + hitungan di mobile | M |
| F10 | Navigasi Inertia | tanpa transisi/umpan balik konsisten | `app.jsx` | P2 | progress bar bermerek + fade 160 ms | S |
| F11 | Loading state | tidak ada skeleton bersama | `Components/system` | P2 | `Skeleton` untuk tabel/kartu | S |
| F12 | Editor (Quotation dll.) | bar sticky perlu verifikasi di layar pendek | quotation create | P2 | verifikasi 768 px/tinggi 700 px; padding dinamis | S |
| F13 | Sidebar | ruang kosong di bawah menu | dashboard screenshots | P2 | ringkasan status/bantuan ringkas atau sidebar lebih ringkas | S |
| F14 | Dashboard grafik | aging Finance / funnel DPB bernilai | data `invoices.date`, `feasibility_status` | P3 | setelah F2, dengan query nyata | M, **backend** |
| F15 | Font | Inter dimuat global padahal hanya untuk cetak | `app.css` | P3 | impor Inter hanya di surface `document` | S, cek print 0 piksel |

## 13. Arah desain premium

- **Landing:** narasi berlapis "Layanan → Kapabilitas (bukti) → Alur (progres) → CTA". Hero dengan reveal per baris dan parallax ringan. Mobile memakai stepper ringkas. Butuh konten foto dan angka dari Polman; tanpa backend.
- **Dashboard:** header konteks (tanggal, peran, aksi utama); KPI sebagai pintu ke daftar terfilter (F1); panel "Perlu tindakan" menggantikan "Menu Utama" (F2, butuh props baru); ProcessRail menampilkan beban per tahap. Risiko regresi: snapshot dashboard berubah, perlu baseline baru dengan persetujuan.
- **Operasional:** kosakata status Indonesia; skeleton; header halaman dengan aksi utama; Kanban mobile bertab; pagination server (checkpoint backend terpisah).
- **Shared components:** `StatCard` link, `StatusBadge` label, `Skeleton`, `PageHeader` actions, transisi navigasi. Semua lewat `Components/system`, tanpa token baru selain bila diperlukan.

## 14. Roadmap implementasi

| Checkpoint | Scope | Target | Acceptance | Risiko | Dependensi | Kompleksitas |
|---|---|---|---|---|---|---|
| **13B** Shared components & actionability | F1, F4, F6, F10, F11, F13 | StatCard, StatusBadge, PageHeader, AppShell, Skeleton, progress | semua suite lulus; baseline baru disetujui; axe 0 | asersi teks status di test | — | S–M |
| 13C Dashboard "Perlu tindakan" | F2 (+F14 opsional) | Dashboard 5 peran | data nyata, tanpa fiktif; query teruji | **backend props** (persetujuan) | 13B | M |
| 13D Landing premium | F5, F7, F8 | Landing desktop/mobile | konten nyata disetujui; LCP tidak memburuk; reduced motion | aset konten | konten Polman | M |
| 13E Operational polish | F9, F12 | Kanban, editor | mobile 390/768 lulus | snapshot | 13B | M |
| 13F Pagination server | F3 | semua daftar | asersi bisnis tetap; RouteAccessMatrix | **backend** | persetujuan | M–H |
| 13G Final visual regression | — | semua | baseline baru ditinjau satu per satu; print 0 piksel | — | 13B–13F | S |

## 15. Risiko & dependensi

- **Baseline:** perubahan visual memerlukan pembaruan baseline desktop/mobile dengan persetujuan; print tetap 0 piksel.
- **Backend:** F2, F3, dan F14 menyentuh controller/props; perlu persetujuan terpisah karena aturan "tidak mengubah backend".
- **Konten:** F5 dan F8 bergantung pada foto/angka resmi Polman.
- **Test:** label status (F4) kemungkinan diasersi Playwright/Laravel; perubahan harus memperbarui asersi tampilan, bukan logika.

## 16. Checkpoint yang direkomendasikan

**13B — Shared Components & Dashboard Actionability.** UI-only, berdampak terbesar per usaha, tanpa backend dan konten eksternal.

## 17. Rekomendasi GO/NO-GO

| Keputusan | Status |
|---|---|
| Melanjutkan ke 13B (UI-only) | **GO** setelah persetujuan |
| 13C dan 13F | perlu persetujuan backend |
| 13D | perlu konten |
| Production deployment | tetap **NO-GO** (Fase 9 gate operator) |
