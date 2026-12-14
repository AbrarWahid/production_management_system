# Fase 9 · Checkpoint 11I — Visual Regression UI Feasibility & Penutupan 11H

## 1. Executive summary

`test:e2e:visual` dijalankan sesuai `AGENTS.md`. Baseline existing lulus seluruhnya (60 lulus, 38 dilewati), dan **tampilan Inquiry yang belum terkunci tidak berubah**.

Baseline itu **tidak mencakup** state terkunci 11H, karena `dpb-inquiries-show` memakai Inquiry pending dan tidak ada baseline mobile untuk halaman ini. Karena itu ditambahkan:

- **Dua state terkunci:** Quotation pending dan Quotation approved + PO, masing-masing desktop 1440 px dan mobile 390 px. Hasilnya 4 snapshot baru yang sudah direview.
- **Uji fungsional, aksesibilitas, dan keyboard.**

Pengujian baru menemukan **kekurangan nyata pada UI 11H**: 10 radio evaluasi Langkah 1 (sifat/jenis/dasar pesanan) masih aktif pada Inquiry terkunci. Field itu bagian dari request feasibility yang sama, tetapi tidak bisa disimpan. Field tersebut kini read-only, memakai mekanisme yang sama dengan tampilan Ketua DPB.

Tidak ada snapshot existing yang diubah, dan tidak ada perubahan backend atau aturan bisnis.

## 2. Kewajiban visual `AGENTS.md`

`npm run test:e2e:visual` menjalankan `playwright test --project=desktop --project=mobile` (`visual.spec.js`, halaman dari `tests/e2e/support/pages.mjs`).

| Proyek | Viewport | Halaman |
|---|---|---|
| desktop | 1440×900 | semua halaman |
| mobile | 390×844 | hanya halaman `mobile: true` |

Laporan ada di `playwright-report/`. Snapshot tidak diperbarui massal.

## 3. Baseline visual existing

- `desktop/dpb-dpb-inquiries-show.png` memakai fixture `inquiry.pending` (RFQ26.0001, tanpa Quotation). Snapshot ini hanya memvalidasi state **belum terkunci**.
- Tidak ada baseline mobile untuk DPB Inquiry Show.
- Run awal (kode 11H, sebelum cakupan baru): desktop 49/49, mobile 11 lulus + 38 dilewati (by design), 0 diff.

## 4. Cakupan state terkunci

**Fixture** (`tests/e2e/support/fixtures.php`, hanya `e2e.sqlite`):
- `inquiry.quotedPending`: Inquiry dari Q26.0001 (Quotation pending).
- `inquiry.quotedApproved`: Inquiry dari PO/STM/2026/0107 (Quotation approved + PO).

**Halaman baru** (`pages.mjs`): `dpb-inquiries-show-locked` dan `dpb-inquiries-show-locked-approved`, keduanya `mobile: true`. Karena itu keduanya otomatis masuk smoke, visual desktop/mobile, a11y umum, dan pemeriksaan responsif DPB (390–1440 px).

**Uji fungsional** (`dpb.spec.js`, proyek `quality`):

| | Belum terkunci | Terkunci (pending & approved) |
|---|---|---|
| Kartu "Keputusan Kelayakan" | tampil | tidak ada |
| Radio aktif | ada | 0 (radio evaluasi tampil read-only) |
| Tombol simpan | ada | tidak ada |
| Panel "Keputusan kelayakan dikunci" | tidak ada | tampil, dengan penjelasan jalur koreksi dan badge feasibility |
| `main h1` | 1 | 1 |
| Keyboard (40× Tab) | — | tidak ada kontrol keputusan yang tercapai; radio evaluasi yang tetap dapat fokus diumumkan `disabled` |

## 5. Review screenshot

Keempat snapshot baru diperiksa secara visual:

- **Desktop:** header, badge "Approved (Inhouse)", kartu Langkah 1 dengan pilihan tersimpan tampil read-only (warna redup, pilihan terpilih tetap terlihat), Order Summary, dan panel kunci (ikon gembok `text-signal`, judul, penjelasan, badge) di bawah Langkah 1.
- **Mobile:** susunan satu kolom yang sama, tanpa overflow (juga dicek oleh uji responsif).
- **Stabilitas:** data berasal dari seeder E2E statis (nomor, tanggal, nama tetap), tanpa jam atau nilai acak. Snapshot dibandingkan ulang dalam run penuh dan lulus.

## 6. Hasil visual regression

| Run | Desktop | Mobile |
|---|---|---|
| Sebelum (baseline existing) | 49/49 | 11 lulus, 38 dilewati |
| Sesudah (dengan cakupan baru) | **51/51** | **13 lulus, 38 dilewati** |

0 diff pada snapshot existing. 4 snapshot baru:

- `desktop/dpb-dpb-inquiries-show-locked.png`
- `desktop/dpb-dpb-inquiries-show-locked-approved.png`
- `mobile/dpb-dpb-inquiries-show-locked.png`
- `mobile/dpb-dpb-inquiries-show-locked-approved.png`

Snapshot baru dibuat dengan `--update-snapshots=missing`, dibatasi `-g dpb-inquiries-show-locked`.

## 7. Hasil aksesibilitas

- **axe WCAG 2.2 AA:** 0 pelanggaran pada `dpb-inquiries-show`, `-locked`, dan `-locked-approved`. Satu `h1` per halaman.
- **Responsif:** tanpa overflow pada 390/600/768/900/1024/1200/1440 px; aksi utama ≥ 40 px.
- **Keyboard:** lihat §4. Kontrol keputusan tidak dirender (bukan sekadar disembunyikan). Radio evaluasi read-only tetap terlihat dan diumumkan nonaktif, konsisten dengan tampilan Ketua DPB yang sudah ada.

## 8. Smoke, print, mutation, build, Laravel

| Suite | Hasil |
|---|---|
| Build | lulus |
| Smoke | 57/57 (termasuk 2 halaman baru) |
| Print | 5/5 (baseline 0 piksel, tidak diubah) |
| Quality | 448/448 |
| Mutation | 26/26 |
| Laravel | 495/495. Dijalankan ulang karena `Show.jsx` berubah, walau PHPUnit tidak me-render JSX; backend tidak berubah |

Ringkasan ada di `evidence/phase-9/11i-visual-regression.json`.

## 9. Verifikasi development

`php tests/Preflight/upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data identik. Playwright memakai `database/e2e.sqlite`; tidak ada request ke development.

## 10. Perubahan file

| File | Perubahan |
|---|---|
| `resources/js/Pages/DPB/Inquiries/Show.jsx` | `evaluationReadOnly = isKetuaDpb \|\| feasibilityLocked` menggantikan `isKetuaDpb` pada 19 atribut `disabled` Langkah 1. Tampilan staf pada Inquiry belum terkunci dan tampilan Ketua tidak berubah |
| `tests/e2e/support/fixtures.php` | 2 fixture |
| `tests/e2e/support/pages.mjs` | 2 halaman (`mobile: true`) |
| `tests/e2e/dpb.spec.js` | 2 id di daftar axe/h1, 1 uji fungsional + keyboard |
| `tests/e2e/__screenshots__/{desktop,mobile}/dpb-dpb-inquiries-show-locked*.png` | 4 snapshot baru |

## 11. Risiko residual

- Radio read-only tetap dapat difokus (diumumkan nonaktif). Ini mengikuti perilaku Ketua DPB yang sudah ada; menghapusnya dari urutan Tab mengubah komponen bersama dan berada di luar cakupan.
- Snapshot baru bergantung pada data seeder E2E (Q26.0001, PO/STM/2026/0107). Perubahan seeder memerlukan review snapshot.
- Tidak ada baseline mobile untuk state belum terkunci (sesuai kebijakan baseline representatif); state itu dicakup oleh uji responsif.

## 12. Status production

Tidak diakses. Tidak ada migration, rollback, push, atau deploy.

## 13. Commit lokal

Commit "test(e2e): visual coverage for the locked feasibility state (CP11I)" (basis `0e021fe`).
