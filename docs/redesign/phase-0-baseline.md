# Fase 0 — Jaring Pengaman (Baseline Redesign)

Dokumen ini mencatat kondisi awal Production Management System sebelum redesign
"Engineered Clarity", beserta perangkat regresi yang melindungi alur bisnis,
hak akses, dan dokumen cetak. Baseline diambil dari commit `a2fd049` (branch `main`)
pada branch kerja `redesign/foundation`.

## 1. Cara menjalankan

| Perintah | Fungsi |
|---|---|
| `php artisan test` | Seluruh test Laravel (SQLite in-memory, tidak menyentuh PostgreSQL) |
| `php artisan test --filter=RoleAccessMatrixTest` | Regression test hak akses 9 role + tamu |
| `npm run build` | Wajib sebelum E2E (server E2E memakai `public/build`) |
| `npm run e2e:db` | Menyiapkan ulang database E2E (`database/e2e.sqlite`) saja |
| `npm run test:e2e:smoke` | Semua halaman dirender tanpa error, komponen Inertia sesuai |
| `npm run test:e2e:print` | Dokumen cetak resmi — toleransi **0 piksel** (layar & media print) |
| `npm run test:e2e:visual` | Perbandingan visual desktop 1440px & mobile 390px |
| `npm run test:e2e:baseline` | Menulis ulang baseline (hanya setelah perubahan visual disetujui) |

Laporan HTML Playwright: `playwright-report/index.html`.

## 2. Pengaman database pengembangan

Pengujian tidak pernah memakai database PostgreSQL pengembangan:

1. **PHPUnit** memakai `DB_CONNECTION=sqlite` + `:memory:` (`phpunit.xml`).
2. **E2E** menjalankan server dan artisan dengan *environment variable* nyata
   (`tests/e2e/support/env.mjs`) yang mengunci `DB_CONNECTION=sqlite` dan
   `DB_DATABASE=database/e2e.sqlite`. Variabel nyata selalu menang atas isi `.env`.
3. Sebelum `migrate:fresh`, `prepare-database.mjs` memverifikasi koneksi default lewat
   `php artisan db:show --json`; bila bukan `sqlite:database/e2e.sqlite`, proses dihentikan.
4. `migrate:fresh` dipanggil dengan `--database=sqlite` secara eksplisit.
5. `E2EBaselineSeeder` menolak berjalan kecuali driver SQLite **dan** environment
   `testing`/`e2e` **dan** database `:memory:` atau `*e2e.sqlite`
   (dibuktikan oleh `E2EBaselineSeederGuardTest`).
6. Sesi E2E memakai driver `cookie`, cache `array`, log `stderr` — tidak ada tulisan ke
   tabel sesi/cache maupun `storage/logs` milik pengembangan.

## 3. Data baseline (deterministik)

`E2EBaselineSeeder` membuat 9 akun role (`RoleSeeder`, kata sandi `password`), 1 customer
kedua (uji kepemilikan dokumen), 1 customer belum terverifikasi, 2 vendor, dan 18 RFQ yang
mencakup setiap tahap alur:

| RFQ | Tahap | Dipakai untuk |
|---|---|---|
| RFQ26.0001–0003 | Inquiry pending / Konsultasi / ditolak | Customer edit, DPB kajian |
| RFQ26.0004 | Layak inhouse, belum ada quotation | Antrean quotation DPB |
| RFQ26.0005–0006 | Quotation menunggu customer / ditolak + alasan | Customer approve/reject, revisi DPB |
| RFQ26.0007 | Quotation disetujui, PO tanpa Job Sheet | Antrean Job Sheet DPB |
| RFQ26.0008–0010 | Job Sheet inhouse pending / diproses / selesai | Kanban PPC, antrean DO |
| RFQ26.0011–0013 | Job Sheet outhouse: belum PO vendor / PO vendor pending / vendor selesai + DO | Logistik, pembayaran vendor |
| RFQ26.0014 | Invoice dengan DP dua tahap (belum dibayar) | Tagihan customer tahap DP |
| RFQ26.0015 | Invoice menunggu verifikasi | Antrean kuitansi |
| RFQ26.0016 | Invoice lunas + kuitansi | Cetak invoice/kuitansi/DO |
| RFQ26.0017–0018 | Milik customer kedua | Uji larangan akses lintas customer |

Semua tanggal dibekukan (basis 2 Nov 2026) dan jam browser E2E dibekukan ke
1 Des 2026 09:00 WIB, sehingga screenshot dapat dibandingkan antar fase.
Catatan: nomor dokumen yang di-*generate* server pada halaman Create (mis. `Q26.xxxx`)
bergantung pada tahun berjalan; baseline perlu diperbarui saat pergantian tahun.

## 4. Inventaris halaman & route aktual

82 route terdaftar; 79 milik aplikasi (3 milik framework: `/up`, `sanctum/csrf-cookie`,
`storage/{path}`). 41 halaman Inertia ter-route, seluruhnya tercakup oleh smoke test dan
baseline visual desktop (`tests/e2e/support/pages.mjs`).

| Alur | Halaman (komponen Inertia) |
|---|---|
| Publik | Landing (+ state modal RFQ) |
| Autentikasi | Auth/Login, Register, ForgotPassword, ResetPassword, VerifyEmail, ConfirmPassword |
| Bersama | Dashboard (5 varian role), Profile/Edit |
| Customer | Inquiries/Index, Create, Edit · Quotations/Index, Show (pending & ditolak) · PurchaseOrders/Index · Customer/Invoices/Index |
| DPB | DPB/Inquiries/Index, Show · DPB/Quotations/Index (staff & ketua), Create, Edit · DPB/JobSheets/Index, Create, Edit |
| PPC | PPC/JobSheets/Index (staff, ketua, state dialog "Mulai Produksi") |
| Logistik | Logistik/OutboundPos/Index, Create, Edit · Logistik/DeliveryOrders/Index (staff & ketua), Create, Edit |
| Finance | Finance/Invoices/Index (staff & ketua), Create · Finance/Receipts/Index, Create · Finance/VendorPayments/Index |
| Dokumen cetak | Quotations/Print, PPC/JobSheets/Print, Logistik/DeliveryOrders/Print, Finance/Invoices/Print, Finance/Receipts/Print |

Tidak ter-route (di luar lingkup): `Pages/Requests/Index.jsx`, `Pages/Requests/Create.jsx`,
`ServiceRequestController` (model `ServiceRequest` tidak ada).

## 5. Matriks akses 9 role

Sumber kebenaran: `tests/Support/RouteAccessMatrix.php` (diuji oleh `RoleAccessMatrixTest`;
test gagal bila ada route baru yang belum masuk matriks).
✅ diizinkan · ⛔ 403 · ↪ redirect (tamu ke login / pengguna login keluar dari halaman khusus tamu).

| Route | Method | URI | Tamu | CUS | S-DPB | K-DPB | S-PPC | K-PPC | S-LOG | K-LOG | S-FIN | K-FIN |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `landing` | GET | `/` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `public-inquiry.store` | POST | `/public-inquiry` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `dashboard` | GET | `/dashboard` | ↪ login | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `profile.edit` | GET | `/profile` | ↪ login | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `profile.update` | PATCH | `/profile` | ↪ login | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `profile.destroy` | DELETE | `/profile` | ↪ login | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `delivery-orders.print` | GET | `/delivery-orders/{delivery_order}/print` | ↪ login | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `invoices.print` | GET | `/invoices/{invoice}/print` | ↪ login | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `receipts.print` | GET | `/receipts/{receipt}/print` | ↪ login | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `login` | GET | `/login` | ✅ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ |
| `POST login` | POST | `/login` | ✅ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ |
| `register` | GET | `/register` | ✅ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ |
| `POST register` | POST | `/register` | ✅ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ |
| `password.request` | GET | `/forgot-password` | ✅ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ |
| `password.email` | POST | `/forgot-password` | ✅ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ |
| `password.reset` | GET | `/reset-password/{token}` | ✅ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ |
| `password.store` | POST | `/reset-password` | ✅ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ |
| `verification.notice` | GET | `/verify-email` | ↪ login | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `verification.verify` | GET | `/verify-email/{id}/{hash}` | ↪ login | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `verification.send` | POST | `/email/verification-notification` | ↪ login | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `password.confirm` | GET | `/confirm-password` | ↪ login | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `POST confirm-password` | POST | `/confirm-password` | ↪ login | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `password.update` | PUT | `/password` | ↪ login | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `logout` | POST | `/logout` | ↪ login | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `inquiries.index` | GET | `/inquiries` | ↪ login | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `inquiries.create` | GET | `/inquiries/create` | ↪ login | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `inquiries.store` | POST | `/inquiries` | ↪ login | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `inquiries.edit` | GET | `/inquiries/{inquiry}/edit` | ↪ login | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `inquiries.update` | PATCH | `/inquiries/{inquiry}` | ↪ login | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `quotations.index` | GET | `/quotations` | ↪ login | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `quotations.show` | GET | `/quotations/{quotation}` | ↪ login | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `quotations.print` | GET | `/quotations/{quotation}/print` | ↪ login | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `quotations.status` | POST | `/quotations/{quotation}/status` | ↪ login | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `purchase-orders.index` | GET | `/purchase-orders` | ↪ login | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `customer.invoices.index` | GET | `/customer/invoices` | ↪ login | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `customer.invoices.pay` | POST | `/customer/invoices/{invoice}/pay` | ↪ login | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.inquiries.index` | GET | `/dpb/inquiries` | ↪ login | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.inquiries.show` | GET | `/dpb/inquiries/{inquiry}` | ↪ login | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.inquiries.feasibility` | PATCH | `/dpb/inquiries/{inquiry}/feasibility` | ↪ login | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.inquiries.destroy` | DELETE | `/dpb/inquiries/{inquiry}` | ↪ login | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.quotations.index` | GET | `/dpb/quotations` | ↪ login | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.quotations.print` | GET | `/dpb/quotations/{quotation}/print` | ↪ login | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.quotations.create` | GET | `/dpb/quotations/{inquiry}/create` | ↪ login | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.quotations.store` | POST | `/dpb/quotations/{inquiry}` | ↪ login | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.quotations.edit` | GET | `/dpb/quotations/{quotation}/edit` | ↪ login | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.quotations.update` | PATCH | `/dpb/quotations/{quotation}` | ↪ login | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.quotations.destroy` | DELETE | `/dpb/quotations/{quotation}` | ↪ login | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.job-sheets.index` | GET | `/dpb/job-sheets` | ↪ login | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.job-sheets.create` | GET | `/dpb/job-sheets/{purchase_order}/create` | ↪ login | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.job-sheets.store` | POST | `/dpb/job-sheets/{purchase_order}` | ↪ login | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.job-sheets.edit` | GET | `/dpb/job-sheets/{job_sheet}/edit` | ↪ login | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.job-sheets.update` | PATCH | `/dpb/job-sheets/{job_sheet}` | ↪ login | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `dpb.job-sheets.destroy` | DELETE | `/dpb/job-sheets/{job_sheet}` | ↪ login | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `ppc.job-sheets.index` | GET | `/ppc/job-sheets` | ↪ login | ⛔ | ⛔ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ |
| `ppc.job-sheets.print` | GET | `/ppc/job-sheets/{job_sheet}/print` | ↪ login | ⛔ | ⛔ | ⛔ | ✅ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ |
| `ppc.job-sheets.status` | PATCH | `/ppc/job-sheets/{job_sheet}/status` | ↪ login | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ |
| `logistik.outbound-pos.index` | GET | `/logistik/outbound-pos` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ✅ | ⛔ | ⛔ |
| `logistik.outbound-pos.create` | GET | `/logistik/outbound-pos/{job_sheet}/create` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ |
| `logistik.outbound-pos.store` | POST | `/logistik/outbound-pos/{job_sheet}` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ |
| `logistik.outbound-pos.edit` | GET | `/logistik/outbound-pos/{outbound_po}/edit` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ |
| `logistik.outbound-pos.update` | PATCH | `/logistik/outbound-pos/{outbound_po}` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ |
| `logistik.outbound-pos.status` | PATCH | `/logistik/outbound-pos/{outbound_po}/status` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ |
| `logistik.delivery-orders.index` | GET | `/logistik/delivery-orders` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ✅ | ⛔ | ⛔ |
| `logistik.delivery-orders.create` | GET | `/logistik/delivery-orders/{job_sheet}/create` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ |
| `logistik.delivery-orders.store` | POST | `/logistik/delivery-orders/{job_sheet}` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ |
| `logistik.delivery-orders.edit` | GET | `/logistik/delivery-orders/{delivery_order}/edit` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ |
| `logistik.delivery-orders.update` | PATCH | `/logistik/delivery-orders/{delivery_order}` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ | ⛔ | ⛔ |
| `finance.invoices.index` | GET | `/finance/invoices` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ✅ |
| `finance.invoices.create` | GET | `/finance/invoices/{job_sheet}/create` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ |
| `finance.invoices.store` | POST | `/finance/invoices/{job_sheet}` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ |
| `finance.invoices.pay` | PATCH | `/finance/invoices/{invoice}/pay` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ |
| `finance.receipts.index` | GET | `/finance/receipts` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ✅ |
| `finance.receipts.create` | GET | `/finance/receipts/{invoice}/create` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ |
| `finance.receipts.store` | POST | `/finance/receipts/{invoice}` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ |
| `finance.receipts.approve-dp` | POST | `/finance/receipts/{invoice}/approve-dp` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ |
| `finance.receipts.reject` | POST | `/finance/receipts/{invoice}/reject` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ |
| `finance.vendor-payments.index` | GET | `/finance/vendor-payments` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ✅ |
| `finance.vendor-payments.pay` | PATCH | `/finance/vendor-payments/{outbound_po}/pay` | ↪ login | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ |

Aturan tambahan yang diuji:
- Customer hanya dapat melihat/cetak/mengubah dokumen miliknya (Quotation, Inquiry,
  Invoice, Kuitansi, DO) — milik customer lain → 403 tanpa perubahan data.
- Daftar Quotation, Inquiry, dan Invoice customer tidak memuat data customer lain.
- Cetak DO/Invoice/Kuitansi (`/delivery-orders|invoices|receipts/{id}/print`) terbuka untuk
  **semua role staf** lintas divisi (perilaku saat ini, dicatat apa adanya).
- Setiap request yang ditolak diverifikasi tidak mengubah 11 tabel bisnis.

## 6. Kondisi awal build & test

| Pemeriksaan | Hasil baseline |
|---|---|
| `npm run build` | Lulus, 4.496 modul, 2,5 dtk. CSS 134,28 kB (gzip 21,96 kB); chunk terbesar `jsx-runtime` 343,7 kB (gzip 112,3 kB), `Landing` 149,3 kB (gzip 46,1 kB) |
| `php artisan test` (sebelum Fase 0) | 25 test / 61 assertion lulus (bawaan Breeze) |
| `php artisan test` (setelah Fase 0) | 39 test / 1.882 assertion lulus |
| Playwright smoke | 53/53 halaman & state lulus (tanpa pageerror / HTTP 5xx) |
| Playwright visual | 48 desktop + 10 mobile baseline, deterministik (2× run identik) |
| Playwright print | 5 dokumen × (layar + media print) = 10 baseline |
| `npm audit` | 22 kerentanan pada dependensi yang sudah ada (4 critical, 10 high, 8 moderate) — tidak diubah |
| `composer audit` | 9 paket dengan advisory (laravel/framework, symfony/*, guzzle, dll.) — tidak diubah |

## 7. Masalah yang sudah ada (tidak diperbaiki pada Fase 0)

1. Route `finance.invoices.pay` (`PATCH /finance/invoices/{invoice}/pay`) menunjuk method
   `markAsPaid` yang tidak ada di `FinanceInvoiceController` (tidak dipakai frontend).
2. Kanban PPC membaca `js.purchaseOrder?.…` padahal props berbentuk `purchase_order`,
   sehingga nama customer & "Nama Proyek" pada kartu kosong (terlihat di baseline).
3. `User::serviceRequests()` mereferensikan model `ServiceRequest` yang tidak ada.
4. Halaman `Requests/*` dan `ServiceRequestController` tidak memiliki route.
5. `@tailwindcss/forms` dan `tailwind.config.js` (gaya v3) tidak dimuat oleh Tailwind v4.
6. Font Figtree dimuat dari bunny.net namun tidak dipakai; `@fontsource/roboto` tidak dipakai.
7. Toaster (`sonner`) mengikuti tema OS via `next-themes` tanpa `ThemeProvider`.
8. `<html lang>` mengikuti `APP_LOCALE=en`, padahal UI berbahasa Indonesia.

## 8. Perlindungan dokumen cetak

- Lima dokumen resmi dikunci oleh `tests/e2e/print.spec.js` dengan toleransi 0 piksel,
  baik tampilan layar maupun `@media print`.
- Mulai Fase 1, `<html data-surface="document">` dipasang server-side untuk komponen
  `*/Print`, dan token tipografi/warna untuk permukaan dokumen dikunci ke nilai lama
  (font Inter, palet lama) sehingga perubahan design system tidak merembes ke dokumen.

## 9. Aset lokal & kebutuhan

Tersedia di `public/images`: `PolmanBandung.png` (1,6 MB, foto gedung), `logo-banner.png`,
`logo-blu-speed.png`, `logo-polman.png`, `logo-polman-teks.webp`.

Belum tersedia (dibutuhkan untuk konsep Landing/Auth "industrial storytelling"):
- Foto/video bengkel & proses produksi Polman (mesin CNC, perakitan, inspeksi), minimal
  3–5 foto landscape ≥ 2400 px, beserta izin penggunaan.
- Foto per layanan: Produksi Rekayasa, Konsultasi, Pelatihan.
- Versi logo monokrom/putih (SVG) untuk panel gelap.
- Data statistik resmi (mis. jumlah proyek, tahun layanan) — **tidak akan dikarang**;
  bagian terkait tetap tanpa angka sampai data resmi tersedia.
