# Fase 9 · Checkpoint 12L — Isolasi Storage E2E & Keandalan Inventaris File

## 1. Executive summary

- **Isolasi per run:** setiap run E2E kini memakai disk `public` miliknya sendiri, `storage/framework/testing/e2e-storage/run-<port>` (di-gitignore). Root diteruskan ke server `php artisan serve` dan semua proses PHP E2E lewat `FILESYSTEM_PUBLIC_ROOT`.
- **Guard fail-closed** (`tests/e2e/support/storage-guard.mjs`) memverifikasi path kanonis sebelum menulis atau membersihkan apa pun. Persiapan database juga memastikan aplikasi benar-benar me-resolve root yang sama.
- **Bukti:** storage development (123 file, termasuk `.gitignore`) **identik** sebelum dan sesudah Laravel penuh, smoke/print/quality, dan mutation, diukur dari path, ukuran, mtime, dan sha256. Upload E2E (Inquiry baru, penggantian lampiran, dokumen PO, bukti DP) muncul hanya di root E2E. Self-test guard **9/9**.
- **Tidak berubah:** perilaku aplikasi, workflow, migration, dan file development (tidak ada yang dihapus atau dipindah). Migration 12J tetap pending di development; production tidak diakses.

## 2. Root cause storage bersama

`config/filesystems.php` mengunci root disk `public` ke `storage_path('app/public')`. Lingkungan E2E (`tests/e2e/support/env.mjs`) memisahkan database (`database/e2e.sqlite`), tetapi tidak memisahkan storage. `APP_ENV=e2e` tidak memengaruhi disk. Akibatnya, upload dari test mutation tertulis ke storage development (12K).

Test PHPUnit tidak terdampak, karena test yang menulis file memakai `Storage::fake('public')`.

## 3. Konfigurasi sebelum perubahan

| Komponen | Sebelum |
|---|---|
| Disk `public` | root tetap `storage/app/public` |
| Server E2E | `php artisan serve` dengan `E2E_ENV` (DB SQLite, tanpa variabel storage) |
| `prepare-database.mjs` | guard target database saja |
| Symlink `public/storage` | → `storage/app/public` (tidak diubah) |

## 4. Desain isolasi

- **`config/filesystems.php`:** `'root' => env('FILESYSTEM_PUBLIC_ROOT', storage_path('app/public'))`. Bila variabel tidak diset, perilakunya **identik**; development dan production tidak mengeset variabel ini. Ini satu-satunya perubahan di luar `tests/`.
- **`env.mjs`:** `STORAGE_ROOT = verifyStorageRoot(e2eStorageRoot(PORT), { create: true })`, lalu `FILESYSTEM_PUBLIC_ROOT` dimasukkan ke `E2E_ENV`. `E2E_ENV` dipakai webServer Playwright dan semua `artisan`/skrip PHP E2E, sehingga semua proses dalam satu run memakai root yang sama.
- **Paralel:** root dibedakan per port (`run-18024`, `run-8010`, …). Reset satu run tidak menyentuh run lain.
- **URL `/storage/...`** tetap menunjuk symlink development. Tautan unduhan file hasil upload E2E tidak dilayani, tetapi tidak ada test yang mengunduhnya. Dokumen cetak tidak memakai file fisik.

## 5. Verifikasi path kanonis

`verifyStorageRoot(root)` mensyaratkan:
- path absolut tanpa `..`;
- secara leksikal berada di bawah `storage/framework/testing/e2e-storage` (bukan base itu sendiri);
- base dan leluhurnya di dalam repo bukan symlink;
- root bukan symlink;
- `realpath` berada di dalam base dan **terpisah** dari `realpath(storage/app/public)` (bukan sama, bukan di dalamnya, dan bukan induknya).

Pemeriksaan tujuan (keluar dari base, symlink) dilakukan **sebelum** `mkdir`.

## 6. Guard fail-closed

| Lapisan | Pemeriksaan |
|---|---|
| saat `env.mjs` dimuat (config Playwright, prepare) | `verifyStorageRoot`; error → Playwright tidak memulai server |
| `prepareDatabase()` | `assertSafeTarget` (DB) + **`assertIsolatedStorage`**: `storage-root.php` dengan env E2E harus me-resolve root yang persis sama, atau proses berhenti |
| pembersihan | `resetStorageRoot` hanya setelah verifikasi; dibuat ulang lalu diverifikasi lagi. Tidak ada recursive delete pada path yang belum diverifikasi |

## 7. Kompatibilitas fixture

- `E2EBaselineSeeder` tidak membuat referensi file.
- `E2EDpScenarioSeeder` sengaja menulis `dp_proof_path = payment_proofs/e2e-dp-N.pdf` **tanpa** file fisik. Ini kasus uji UI (status DP), bukan unduhan, dan tetap dibiarkan. Inventaris melaporkannya sebagai 1 referensi tanpa file.
- Mutation membuat file nyata lewat HTTP di root E2E. Asersi bisnis tidak berubah.

## 8. Bukti upload dan penggantian lewat HTTP

Hasil Playwright mutation 26/26 pada `E2E_PORT=18024`:

| Skenario | Bukti |
|---|---|
| S1 upload (Inquiry baru, dokumen PO, bukti DP) | root E2E: `inquiries/` 2, `po-documents/` 1, `payment_proofs/` 1 |
| S2 penggantian lampiran Inquiry | file baru di root E2E; lampiran lama dihapus aplikasi dari root E2E |
| S3 hapus | penghapusan Inquiry (R2) mempertahankan lampiran (12K) di root E2E; 1 kandidat tak dirujuk di sana |
| S4 kegagalan setelah upload | cleanup aplikasi memakai disk `public` yang sama (root E2E); logika cleanup diuji di Laravel (12C/11C/11D/12J/12K) |
| S7 inventaris | storage development identik sebelum dan sesudah (§13) |

## 9. Eksekusi paralel (S6)

Self-test: root dua run berbeda. Reset run A menghapus file A, sedangkan file B tetap ada. Database SQLite E2E tetap satu per repo; run paralel penuh tetap dibatasi oleh database itu, bukan oleh storage.

## 10. Uji konfigurasi tidak valid (S5, `storage-guard.selftest.mjs`, 9/9)

Semua kasus berikut ditolak **sebelum** ada penulisan:

| Kasus | Hasil |
|---|---|
| root = storage development | ditolak |
| root di dalam storage development | ditolak |
| path dengan `..` | ditolak |
| path di luar base (`/tmp/...`) | ditolak |
| base itu sendiri | ditolak |
| symlink di base yang menunjuk storage development | ditolak; hanya symlink buatan test yang dilepas, targetnya tidak disentuh |
| root yang tidak dapat di-resolve | ditolak |

Listing storage development juga identik sebelum dan sesudah self-test.

## 11. Hasil inventaris

`file-reference-inventory.php` kini menerima `--disk-root=PATH`:
- hanya root disk `public` terkonfigurasi atau direktori di bawah base E2E yang diterima;
- `/tmp` ditolak (exit 2);
- symlink ke development di-resolve ke root terkonfigurasi, sehingga tetap inventaris read-only yang sah;
- menandai `candidates_definitive: false` beserta catatan bahwa hanya satu database yang dibandingkan.

Script ini tetap read-only.

| Inventaris | Hasil |
|---|---|
| Development (DB dev, root dev) | identik dengan 12K: 122 file, 0 dirujuk, 118 kandidat ≥ 24 jam, tidak ada yang dihapus |
| Run E2E (DB e2e, root run-18024) | 4 file, 4 path dirujuk, 1 kandidat (lampiran Inquiry yang dihapus), 1 referensi tanpa file (fixture DP, disengaja), 0 shared |

## 12. Hasil regresi

| Suite | Hasil |
|---|---|
| Laravel penuh (lampiran Inquiry, dokumen PO, bukti bayar, RFQ publik, 12J, karakterisasi 12K) | 532/532 |
| Build | lulus |
| Playwright smoke / print / quality | 510/510 (57 + 5 + 448) |
| Playwright mutation | 26/26 |
| PostgreSQL | tidak dijalankan: perubahan tidak menyentuh database atau harness PostgreSQL; disk default tidak berubah |
| Visual | tidak dijalankan: tidak ada perubahan UI |

Ringkasan ada di `evidence/phase-9/12l-storage-isolation.json`.

## 13. Storage development sebelum/sesudah

Sidik jari `d34e0f2c…` (sha256 dari isi + path + ukuran + mtime, 123 file) **identik** sebelum dan sesudah seluruh run di atas. Tidak ada file development yang ditulis, diubah, dihapus, atau dipindah.

## 14. Verifikasi database development (read-only)

- `upstream-restrict-dev-verify.php`: **15/16**. Satu-satunya FAIL adalah migration 12J yang pending dengan sengaja. Evidence yang tertimpa oleh verifier dikembalikan.
- `feasibility-integrity-readonly.sql`: 10/10 = 0. `one-to-one-integrity-readonly.sql`: 10/10 = 0.

## 15. Risiko residual

- 122 file lama di storage development tetap ada (keputusan: tidak dihapus; retensi belum ditetapkan).
- URL `/storage` untuk file hasil upload E2E tidak dilayani dari root E2E.
- Root E2E per port tidak dihapus otomatis setelah run; dikosongkan saat run berikutnya pada port yang sama.
- Runner atau skrip baru yang tidak memakai `E2E_ENV` akan kembali ke disk default. `prepareDatabase()` menangkap ini untuk alur standar.

## 16. Status production

Tidak diakses. Konfigurasi production tidak berubah (variabel tidak diset → default). Tidak ada migration. **NO-GO.**

## 17. Commit lokal

Commit "test(e2e): isolate E2E public storage per run with a fail-closed guard (CP12L)" (basis `9854ca8`).
