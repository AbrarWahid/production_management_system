# AGENTS.md

Production Management System Polman — Laravel 13 + Inertia 2 + React 18 (JSX) + Tailwind v4 + komponen UI internal PMS (`resources/js/Components/system`; Dialog/Popover/Select/Checkbox/Radio memakai @base-ui/react sebagai primitive aksesibel) + Framer Motion. Database pengembangan: PostgreSQL (`.env`).

## Verifikasi wajib

- `npm run build`
- `php artisan test` (SQLite in-memory; termasuk `RoleAccessMatrixTest`)
- `npm run test:e2e:smoke` dan `npm run test:e2e:print` (butuh `npm run build` dulu)
- `npm run test:e2e:visual` untuk perubahan tampilan; tinjau `playwright-report/`
- `npx playwright test --project=quality` (axe-core WCAG 2.2 AA, keyboard, responsif)
- Galeri komponen: `/_design-system` (hanya local/testing/e2e, login staf). Komponen baru di `resources/js/Components/system/`, label status di `resources/js/lib/status.js`.

## Aturan

- Jangan pernah menjalankan seeder/migrasi pengujian ke PostgreSQL. E2E memakai `database/e2e.sqlite` lewat `tests/e2e/support/env.mjs`; `E2EBaselineSeeder` hanya untuk SQLite testing/e2e.
- Route baru wajib ditambahkan ke `tests/Support/RouteAccessMatrix.php`.
- Dokumen cetak (`*/Print.jsx`) dikunci 0 piksel; jangan ubah formatnya dan jangan perbarui baseline `tests/e2e/__screenshots__/print` tanpa persetujuan.
- Redesign mengikuti `docs/redesign/`: token di `resources/css/design-system/`, motion di `resources/js/lib/motion.js`. Nama token spacing/container tidak boleh sama dengan nama utility Tailwind (mis. `block`, `flex`, `grid`).
- Tidak menambah GSAP/Three.js; tidak mengubah business logic, hak akses, atau backend tanpa persetujuan.

## Proyek Playwright
- `quality` memuat spec per modul (`finance`, `dpb`, `ppc-logistik`, `customer`, `profile`, …).
- `mutation` (`tests/e2e/mutation.spec.js`) menulis data dan bergantung pada semua proyek snapshot sehingga selalu terakhir; jalankan sendiri dengan `node tests/e2e/support/prepare-database.mjs && npx playwright test --project=mutation --no-deps`.
- State DB untuk asersi: `tests/e2e/support/record-state.php` dan `invoice-state.php` (read-only, hanya e2e.sqlite). Skenario tambahan: `E2EDpScenarioSeeder`.
- Pengecualian yang disetujui (Fase 9 CP2D): database PostgreSQL terisolasi `production_management_test` boleh dimigrasi untuk uji concurrency (`php tests/Concurrency/pgsql/run.php`). Jangan pernah memakai `production_management` (pengembangan) atau database proyek lain.
