# Fase 9 · Checkpoint 4 — Audit Legacy Code & Dependency Security (AUDIT-ONLY)

Tidak ada kode, route, dependency, lockfile, schema, atau data yang diubah.

## Fakta lingkungan
- Package manager: **npm** (`package-lock.json`). Tidak ada lockfile Bun/Yarn/pnpm.
- Composer: `composer.lock`. Route aktif: 82 (`php artisan route:list`).

## T2 — Modul legacy Requests
| Artefak | Referensi ditemukan | Bukti |
|---|---|---|
| `app/Http/Controllers/ServiceRequestController.php` | tidak ada di `routes/*.php`; satu-satunya controller tanpa route | `route:list` 82 route, 0 mengandung `request`; route dihapus di `04a77f6` (2026-07-21) |
| `resources/js/Pages/Requests/Index.jsx`, `Create.jsx` | hanya di-render oleh controller di atas; tidak ada link/nav/redirect | `Create.jsx` memanggil `route('requests.store')` yang **tidak ada** di Ziggy → halaman akan error bila dirender |
| `App\Models\ServiceRequest` | **file tidak ada** | `use` di controller & relasi `User::serviceRequests()` merujuk class yang tidak ada |
| `User::serviceRequests()` | dipanggil hanya oleh controller di atas | — |
| Tabel `service_requests` | tidak ada migration; tidak ada di PostgreSQL pengembangan (`to_regclass` = null) | — |
| Middleware/policy/test/seeder | tidak ada | grep `app routes resources config database tests bootstrap` |
| Komponen UI yang diimpor halaman Requests (`ui/card`, `badge`, `table`, `popover`, `label`, `textarea`, `calendar`) | masing-masing masih dipakai 2–10 file lain | aman tetap ada setelah Requests dihapus |
| Bundle | dua chunk lazy via `import.meta.glob('./Pages/**/*.jsx')`, tidak pernah dimuat | — |

**Kesimpulan:** tidak ada endpoint aktif, URL lama sudah 404 sejak Juli 2026, tidak ada data historis/tabel. **Aman dihapus (Kategori A)** setelah persetujuan.

## Inventaris dead code
**A — Confirmed dead (hapus setelah persetujuan)**
| File | Fungsi | Bukti | Risiko |
|---|---|---|---|
| `ServiceRequestController.php` | CRUD permintaan lama | tanpa route; model tidak ada | rendah |
| `Pages/Requests/Index.jsx`, `Create.jsx` | UI permintaan lama | hanya dari controller tanpa route; route Ziggy tidak ada | rendah |
| `User::serviceRequests()` | relasi ke class tidak ada | hanya dipanggil controller A | rendah |

**B — Potentially unused (pertahankan; tinjau)**
| Item | Keterangan |
|---|---|
| `App\Models\Payment` (model kosong) | tidak ada referensi kode; tabel `payments` (polimorfik `reference_id/reference_type`, `amount_paid`, `proof_of_payment`) ada di migration, 0 baris di DB pengembangan. **Tabel & migration wajib dipertahankan**; model boleh dihapus hanya bila tidak ada rencana alur pembayaran memakai tabel ini |
| `lib/format.js` `formatDateTime`, `toDate`; `lib/status.js` `STATUS_TONES`, `purchaseOrderStageOf`; `lib/motion.js` `tiers`; `lib/navigation.js` `NAVIGATION`; `PrintToolbar` `printFallbackRoute` | ekspor API design system; sebagian dipakai di file sendiri, `purchaseOrderStageOf` terdokumentasi di `DESIGN-SYSTEM.md` §7. Tidak perlu dihapus |

**C — Compatibility code**: tidak ditemukan route/redirect kompatibilitas URL lama. `LegacyInvoiceCalculator` dan `LegacyTerbilang` bernama "Legacy" tetapi **aktif** (sumber kebenaran Finance) — bukan kandidat penghapusan.

**D — Active (jangan dihapus)**: seluruh controller lain (terdaftar di route), semua halaman lain (di-render controller), semua modul non-halaman di `resources/js` (≥ 1 importer), middleware `EnsureRole`, `HandleInertiaRequests`, `InternalTools` (galeri `/_design-system`, local/testing/e2e), form request `LoginRequest`/`ProfileUpdateRequest`.

## Dependency
- **Composer:** `composer audit` 0 advisory, 0 paket abandoned.
- **npm:** 1 advisory (low). Tidak ada dependency runtime yang terdampak.

### minimatch
| Item | Nilai |
|---|---|
| Advisory | GHSA-3924-r96c-gp9w / CVE-2026-141514 — *Proto Key Bypasses Cache-Key Weighting in minimatch's Shared Matcher Cache* (CWE-1321), **Low, CVSS 3.1 = 3.7** (AV:N/AC:H/PR:N/UI:N/S:U/C:N/I:L/A:N), diverifikasi di GitHub Advisory Database |
| Rentang terdampak | ≥ 11.0.6, ≤ 11.0.9; **terpasang 11.0.9** (satu salinan, `node_modules/minimatch`) |
| Versi perbaikan | **11.0.10** (rilis 2026-11-30 19:39 UTC, kini > 7 hari → memenuhi kebijakan umur); 11.0.11 rilis 2026-12-07 (< 7 hari, belum memenuhi) |
| Jalur | `shadcn@4.23.1` (devDependency) → `ts-morph@28.0.0` → `@ts-morph/common@0.29.1` → `minimatch@11.0.9`; `@ts-morph/common` meminta `^11.0.1` |
| Paparan | hanya CLI `shadcn` (tooling generator komponen); tidak ada di bundle produksi; Vite, Tailwind, Playwright, laravel-vite-plugin tidak memakai salinan ini (Vite hanya menyebut nama di `.d.ts`) |
| Dampak pembaruan | patch dalam rentang semver yang sama (`^11.0.1`), **tanpa upgrade major**; lockfile berubah satu entri (opsi 1 juga menambah blok `overrides` di `package.json`) |

**Opsi mitigasi (pilih di CP4B):**
1. *(Direkomendasikan)* `overrides: { "minimatch": "11.0.10" }` di `package.json`, lalu `npm install` → `package.json` (+1 blok) dan satu entri lockfile berubah; versi terkunci tepat pada rilis yang lolos kebijakan 7 hari. Jalankan build + seluruh test.
2. Tunggu sampai 11.0.11 berumur ≥ 7 hari (2026-12-14 18:05 UTC), lalu `npm update minimatch` → hanya lockfile berubah (tetap dalam `^11.0.1`).
3. Tunggu rilis `shadcn`/`ts-morph` yang menaikkan dependensinya — advisory tetap terbuka sementara (dev-only).
4. Terima risiko (dev-only, CVSS 3.7) dan dokumentasikan.
Tidak disarankan: `npm install minimatch@…` (menjadikannya dependency langsung), `npm update minimatch` hari ini (menarik 11.0.11 yang belum 7 hari), `npm audit fix --force`.

## Database safety (dipertahankan, tidak diubah)
- `payments` (tabel + migration) — lihat B.
- **Risiko cascade vendor:** `outbound_pos.vendor_id` → `vendors` `cascadeOnDelete`; aplikasi tidak memiliki route hapus vendor, tetapi penghapusan langsung di database ikut menghapus PO vendor (termasuk riwayat pembayaran vendor `payment_status`) dan dapat menghasilkan Job Sheet outhouse `in_progress` tanpa PO. Usulan terpisah: `restrictOnDelete` (butuh migration & persetujuan).
- Seluruh FK rantai dokumen tetap `cascadeOnDelete` (mitigasi aplikasi R2/R4 di CP1); migration unique Finance belum dijalankan di pengembangan/produksi.

## Rencana Checkpoint 4B (urutan paling aman, setelah persetujuan)
1. **minimatch → 11.0.10** (opsi 1, `overrides`) atau tunggu 11.0.11 lolos kebijakan umur (opsi 2), lalu build + Laravel + Playwright penuh.
2. **Hapus Kategori A** dalam satu commit: `ServiceRequestController.php`, `Pages/Requests/*`, `User::serviceRequests()`; verifikasi `route:list` tetap 82, build, `RoleAccessMatrixTest`, Playwright penuh.
3. **Opsional:** hapus model `Payment` (tabel tetap) — hanya bila dikonfirmasi tidak dipakai rencana pembayaran.
4. **Proposal terpisah:** FK vendor → `restrictOnDelete`.
