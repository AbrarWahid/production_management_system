# Fase 9 · Checkpoint 4B — T2 Legacy Cleanup & minimatch Remediation

## Tahap A — minimatch (commit `3c43b19`)
- `package.json`: blok baru `"overrides": { "minimatch": "11.0.10" }` (sebelumnya tidak ada overrides).
- `package-lock.json`: 3 baris; **1 dari 399 paket berubah** — `node_modules/minimatch` 11.0.9 → 11.0.10 (`npm ls`: `minimatch@11.0.10 overridden`, jalur `shadcn` → `ts-morph` → `@ts-morph/common`).
- `npm install` biasa (tanpa `--force`), tanpa upgrade major, tanpa dependency langsung baru, package manager tetap npm. CLI `shadcn` 4.23.1 tetap berjalan.
- `npm audit`: 1 low → **0**. `composer audit`: 0.

## Tahap B — legacy Requests (commit `b61b2f6`)
Dihapus (sesuai persetujuan): `app/Http/Controllers/ServiceRequestController.php`, `resources/js/Pages/Requests/Index.jsx`, `resources/js/Pages/Requests/Create.jsx`, `User::serviceRequests()`.
- Pemeriksaan ulang sebelum hapus: `route:list` 82, 0 route `requests.*`; satu-satunya referensi luar = method `User::serviceRequests()`.
- Sesudah: route tetap **82**; 0 referensi tersisa (termasuk `vendor/composer/autoload_classmap.php` setelah `composer dump-autoload`); manifest build 0 chunk `Pages/Requests` (111 entri).
- Dipertahankan: model `Payment`, tabel & migration `payments`, seluruh komponen UI bersama, `LegacyInvoiceCalculator`, `LegacyTerbilang`.

## Risiko tersisa
- FK `outbound_pos.vendor_id` `cascadeOnDelete` (butuh migration terpisah + persetujuan).
- Terbilang untuk nominal desimal/nol/≥10^15 (format resmi belum ditetapkan).
- Migration unique Finance belum dijalankan di PostgreSQL pengembangan/produksi.
- 38 baseline visual mobile sengaja tidak ada; audit trail pergantian vendor belum ada.
