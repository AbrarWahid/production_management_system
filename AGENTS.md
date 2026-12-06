# AGENTS.md

Production Management System Polman — Laravel 13 + Inertia 2 + React 18 (JSX) + Tailwind v4 + shadcn (base-ui) + Framer Motion. Database pengembangan: PostgreSQL (`.env`).

## Verifikasi wajib

- `npm run build`
- `php artisan test` (SQLite in-memory; termasuk `RoleAccessMatrixTest`)
- `npm run test:e2e:smoke` dan `npm run test:e2e:print` (butuh `npm run build` dulu)
- `npm run test:e2e:visual` untuk perubahan tampilan; tinjau `playwright-report/`

## Aturan

- Jangan pernah menjalankan seeder/migrasi pengujian ke PostgreSQL. E2E memakai `database/e2e.sqlite` lewat `tests/e2e/support/env.mjs`; `E2EBaselineSeeder` hanya untuk SQLite testing/e2e.
- Route baru wajib ditambahkan ke `tests/Support/RouteAccessMatrix.php`.
- Dokumen cetak (`*/Print.jsx`) dikunci 0 piksel; jangan ubah formatnya dan jangan perbarui baseline `tests/e2e/__screenshots__/print` tanpa persetujuan.
- Redesign mengikuti `docs/redesign/`: token di `resources/css/design-system/`, motion di `resources/js/lib/motion.js`. Nama token spacing/container tidak boleh sama dengan nama utility Tailwind (mis. `block`, `flex`, `grid`).
- Tidak menambah GSAP/Three.js; tidak mengubah business logic, hak akses, atau backend tanpa persetujuan.
