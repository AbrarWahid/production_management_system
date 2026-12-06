# Audit Keamanan Dependency — Fase 2 (6 Des 2026)

Prinsip: hanya pembaruan patch/minor di jalur versi yang sama, setiap versi baru
minimal 7 hari sejak rilis (`npm --before=2026-11-28`, pin eksplisit untuk Composer),
tanpa `npm audit fix --force` atau `composer update` massal. Setiap langkah diverifikasi
dengan `php artisan test`, `npm run build`, smoke (54) dan print (5 dokumen, 0 piksel).

## Ringkasan

| Ekosistem | Sebelum | Sesudah | Sisa |
|---|---|---|---|
| Composer (runtime server) | 9 paket, 60+ advisory (1 critical, ±14 high) | **0** | — |
| npm | 22 (4 critical, 10 high, 8 moderate) | **2** (1 critical, 1 low) | Hanya di CLI `shadcn` (dev), fix < 7 hari |

## Composer — runtime (paling berisiko, semuanya diperbaiki)

`composer.json` tidak diubah; hanya `composer.lock` (52 paket naik patch/minor, 1 polyfill baru).

| Paket | Versi lama → baru | Advisory terpenting | Risiko aktual sebelum diperbarui |
|---|---|---|---|
| laravel/framework | 13.19.0 → **13.44.1** | Critical CVE-2026-114509 (TokenGuard bypass, tidak dipakai — auth berbasis sesi); High CVE-2026-142610 & -142612 (DoS validasi numerik / body JSON); Medium: bypass validasi `in`/`exists`/file, SQL injection PostgreSQL grammar (CVE-2026-142650), XSS atribut Blade, bypass mass-assignment | **Tinggi** — aplikasi memakai validasi request & PostgreSQL di production |
| guzzlehttp/guzzle | 7.14.1 → 7.17.0 (tetap 7.x) | High CVE-2026-69246 host non-kanonik | Rendah (tidak ada HTTP client keluar di kode aplikasi) |
| league/commonmark | 2.8.3 → 2.10.10 | Beberapa High DoS & XSS AttributesExtension | Rendah (dipakai `Str::markdown` framework, tidak dipakai aplikasi) |
| league/flysystem | 3.35.2 → 3.35.3 | Low normalisasi path | Rendah–sedang (upload file Inquiry/PO/bukti bayar) |
| symfony/http-foundation, http-kernel, routing, mailer, mime | 8.1.x → 8.1.12 (tetap 8.1) | Trusted proxies, URL host injection, ReDoS header, MIME header injection, `require_tls` mailer | Sedang (tergantung konfigurasi proxy/mail di server) |

Tidak dinaikkan (menghindari breaking change): Symfony 8.2, Guzzle 8, `guzzlehttp/uri-template` 2.x, `brick/math` 1.x.

## npm — seluruhnya tooling, tidak ada di bundle produksi

Bundle browser hanya berisi kode yang diimpor `resources/js` (React, Inertia, axios, qs,
base-ui, framer-motion, dll.). Node tidak berjalan di server produksi.

| Paket | Jalur | Severity | Lingkup | Tindakan |
|---|---|---|---|---|
| vite | langsung | High (launch-editor, Windows) | Dev server | 8.2.2 → **8.2.6** (patch) |
| concurrently / shell-quote | langsung | Critical (command injection) | Skrip `npm run dev` | 9.2.x → **9.2.5**, shell-quote 1.12.0 |
| shadcn (CLI) + MCP SDK, express, body-parser, proxy-addr, hono, zod, ts-morph, dotenvx, undici, systeminformation, fast-uri, ip-address | `shadcn` | Critical–moderate | CLI generator komponen (aplikasi hanya mengimpor `shadcn/tailwind.css`) | shadcn 4.21.0 → **4.23.1** + update transitif dalam range |
| @inertiajs/react → core, axios, qs, follow-redirects | runtime | Moderate (qs `arrayFormat: comma`), High follow-redirects (khusus Node) | qs dibundel; follow-redirects tidak dipakai di browser | Inertia 2.3.27 → **2.3.29**, axios 1.21.x, qs 6.17.x, follow-redirects 1.16.3 |
| source-map-js / postcss | build | High (DoS) | Build | 1.2.2+ / 8.5.x |

### Sisa (dilaporkan, belum diperbaiki)

| Paket | Severity | Alasan ditunda |
|---|---|---|
| cross-spawn 7.0.6 (via shadcn → @dotenvx) | Critical | Advisory khusus Windows; hanya CLI dev. Versi perbaikan 7.1.1 dirilis 28 Nov 2026 (< 7 hari). Perbarui setelah 5 Des: `npm update cross-spawn` |
| minimatch 11.0.9 (via shadcn → ts-morph) | Low | Perbaikan 11.0.10 dirilis 30 Nov 2026 (< 7 hari) |

Rekomendasi lanjutan: pindahkan `shadcn` dari `dependencies` ke `devDependencies`
(perlu persetujuan; tidak memengaruhi build karena hanya `shadcn/tailwind.css` yang diimpor).
