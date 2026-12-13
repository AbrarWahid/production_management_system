# Fase 9 · Checkpoint 12H — Stabilisasi Harness Konkurensi PostgreSQL

Khusus infrastruktur test. Tidak ada perubahan controller, model, route, middleware, validasi, workflow, Finance, migration, schema, frontend, atau template. Production tidak diakses.

## 1. Executive summary

- **Root cause 11A terbukti ulang dan diperbaiki.** `run.php` memakai offset jam dinding (`start_at + 300 ms`), `hold` berbasis `usleep`, dan asersi `ms >= 900`.
  - Sebelum: di bawah beban CPU (12 proses sibuk, 4 core) hanya **2/6** run lulus. Gagalnya 19–20/21, selalu pada skenario "request kedua menunggu" atau "lock_timeout", dan data akhir tetap benar.
  - Sesudah: **6/6** di bawah beban yang sama dan **10/10** pada pengulangan.
- **Sinkronisasi baru deterministik.** Worker pertama mengunci baris lalu menunggu *advisory gate* milik parent. Parent baru menyalakan worker kedua setelah `pg_stat_activity` + `pg_blocking_pids` menunjukkan worker pertama memegang lock, lalu memverifikasi bahwa worker kedua menunggu worker pertama sebelum gate dilepas.
- **Bukti hilang = HARNESS/INCONCLUSIVE (exit 3), tidak pernah PASS.**
- **Ditemukan bug harness baru:** `bootstrap.php` keluar **exit 0** saat database tidak dapat dihubungi (potensi false PASS). Kini exit 2 dengan label `ENVIRONMENT`.
- **Identitas source** kini dapat dibuktikan (`source-identity.php`). Kesalahan symlink `vendor` dari 12C terdeteksi (exit 2).
- **Pengulangan 10×:** 7 harness (mencakup 9 area) PASS **70/70**, tanpa APPLICATION/HARNESS/ENVIRONMENT failure, tanpa proses atau sesi tertinggal.
- **Asersi bisnis tidak berubah.** Hanya bukti "menunggu" diganti dari durasi (ms) menjadi edge lock yang diamati.

## 2. Root cause harness (audit)

| Lokasi | Asumsi | Akibat |
|---|---|---|
| `run.php::race()` + `worker.php` | worker kedua mulai 300 ms setelah worker pertama dan pasti tiba setelah lock pertama diambil | bila bootstrap worker pertama > 300 ms (CPU sibuk), worker kedua mendapat lock lebih dulu → urutan terbalik → asersi gagal |
| `worker.php` mode `hold`/`abort` | `usleep(hold_ms)` cukup lama agar worker kedua sempat antre | under load, worker kedua bisa tiba setelah `hold` selesai |
| asersi `ms >= 900` | durasi = bukti menunggu | false FAIL bila durasi berubah; tidak pernah membuktikan *siapa* yang ditunggu |
| skenario `lock_timeout` | worker kedua kena timeout selagi pertama masih menahan | bila pertama sudah selesai, worker kedua sukses → false FAIL |
| `bootstrap.php` | exception koneksi menghentikan proses dengan kode ≠ 0 | handler Laravel merender exception dan proses keluar **0** |
| `run.php` | menulis evidence ke `docs/…/pgsql-concurrency.json` setiap run | pengulangan menimpa evidence ter-commit |
| salinan aplikasi lama (12C/12G) | `vendor` symlink | autoload Composer memuat `App\` dari checkout lain (false PASS kode lama di 12C) |

Harness baru (12C–12G) sudah memakai gate + edge sejak awal, sehingga tidak bergantung pada urutan start.

## 3. Baseline sebelum perubahan

PostgreSQL 18.7 terisolasi, schema test (CASCADE untuk `run.php`). Beban: 12 proses `while :; do :; done` pada 4 core.

| Kondisi | Hasil `run.php` |
|---|---|
| Idle ×3 | 21/21 ×3 |
| Beban ×6 | 19/21, 20/21, 21/21, 20/21, 21/21, 19/21 |

Kegagalan saat beban:
- `ppc` dan `logistik`: request kedua menunggu (2×).
- `kuitansi`: request kedua menunggu.
- `invoice` dan `kuitansi`: lock_timeout.

Seluruhnya kegagalan **harness** (urutan/durasi). Data akhir setiap run benar, dan tidak ada defect aplikasi.

## 4. Perubahan sinkronisasi

- **`worker.php`** (tetap kompatibel dengan argumen posisi lama, dipakai `harness-timing-audit.php`):
  - `PMS_GATE`: setelah mengunci baris, worker menunggu `pg_advisory_lock(gate)` (bukan `usleep`).
  - `PMS_LABEL`: menjadi `application_name`.
  - `PMS_HARNESS_FAULT`: `crash` | `throw` | `never_ready`, untuk injeksi.
- **`run.php::heldRace()`** menggantikan 11 skenario `hold`/`abort`/`lock_timeout`:
  1. Parent memegang gate.
  2. Worker 1 mulai. Parent menunggu (maksimal 20 s) edge "worker 1 menunggu gate" yang membuktikan worker 1 memegang baris.
  3. Worker 2 mulai. Parent menunggu edge "worker 2 menunggu worker 1" (`second_waited`, termasuk query yang menunggu). Untuk skenario lock_timeout: worker 2 berhenti **saat worker 1 masih menahan** (`first_still_holding_when_second_ended`).
  4. Gate dilepas, hasil dikumpulkan.
- **Asersi:** `ms >= 900` diganti `second_waited` atau `first_still_holding_when_second_ended`. Asersi bisnis lain (jumlah dokumen, status, `created`/`rejected`/`validation`/`QueryException`) **identik**.
- **Skenario "dua request bersamaan"** tidak diubah: asersinya benar untuk urutan mana pun.
- **Klasifikasi per skenario** (`class: application|harness`). Ringkasan menyebut jumlah HARNESS. Exit code: `0` lulus, `1` aplikasi, `3` harness/inconclusive.
- **`PMS_EVIDENCE_OUT`** mengarahkan evidence `run.php` ke lokasi lain. Tanpa variabel ini perilaku default tetap sama.
- **`bootstrap.php`:** gagal koneksi menjadi exit 2 dengan pesan `ENVIRONMENT: …`. Guard nama database tetap.

## 5. Isolasi source

`tests/Concurrency/pgsql/source-identity.php <repo> <commit|WORKTREE>` dijalankan **di dalam salinan aplikasi** (tanpa akses database):
- Menanyakan class loader Composer milik salinan itu file mana yang dimuat untuk setiap kelas `App\Http\Controllers`, `App\Support`, dan `App\Models` (34 file).
- Mewajibkan file berada di `app/` salinan tersebut. `vendor` symlink ditolak.
- Membandingkan blob git dengan `<commit>:<path>`.

| Uji | Hasil |
|---|---|
| repo vs `WORKTREE` | identik (34 file) |
| salinan `6dd5b5f` dengan `vendor` sendiri vs `6dd5b5f` | identik |
| salinan `6dd5b5f` dengan **`vendor` symlink** ke repo | **exit 2**: "vendor/ is a symlink"; kelas `App\` dimuat dari luar salinan |
| repo vs `6dd5b5f` | 2 controller berbeda (sesuai 12G) |

Prosedur untuk perbandingan lama/baru berikutnya: `git archive <commit>` + `cp -a vendor` (bukan symlink), lalu `source-identity.php` harus exit 0 sebelum harness dijalankan.

## 6. Klasifikasi error

`tests/Concurrency/pgsql/reliability.php <harness> <runs> [--scratch]` mengulang satu harness dan mengklasifikasikan setiap run:

| Kelas | Kriteria |
|---|---|
| PASS | exit 0 dan seluruh pemeriksaan lulus |
| APPLICATION | bukti lengkap tetapi asersi bisnis gagal |
| HARNESS (INCONCLUSIVE) | crash worker, bukti hilang, `HARNESS:`/batas tunggu terlampaui, exit 3, timeout run (600 s) |
| ENVIRONMENT | database tak terjangkau, guard target, prasyarat schema (mis. harness RESTRICT pada DB CASCADE) |

Setiap run juga memeriksa proses worker dan sesi database yang tertinggal.

## 7. Injeksi kegagalan

| Injeksi | Kelas | Waktu | Worker / sesi tertinggal |
|---|---|---|---|
| worker 1 crash (exit 9) sebelum request | HARNESS ("no output, exit 9") | 17,1 s | 0 / 0 |
| worker 2 crash | HARNESS | 18,1 s | 0 / 0 |
| worker 1 melempar exception non-Query | APPLICATION (13/21; hasil memuat `exception: RuntimeException injected non-query failure`). Exception terjadi di jalur request sehingga tampil sebagai kegagalan, **bukan** PASS | 21,9 s | 0 / 0 |
| worker 1 tidak pernah siap | HARNESS (10 skenario `timed out waiting for worker 1…`), tiap tunggu dibatasi 20 s; worker dihentikan | 214,8 s | 0 / 0 |
| run dibatalkan (SIGTERM saat race berlangsung) | exit 143 | — | 0 / 0 |
| harness RESTRICT pada database CASCADE | ENVIRONMENT (prasyarat) | — | — |
| database tak terjangkau | sebelum: **exit 0**; sesudah: exit 2 `ENVIRONMENT` | — | — |
| source path salah (`vendor` symlink) | `source-identity.php` exit 2 | — | — |

Tidak ada false PASS, infinite wait, maupun proses zombie. Database scratch hanya ada di cluster sekali pakai yang dihapus di akhir.

## 8. Hasil reliabilitas berulang (10× per harness, PostgreSQL terisolasi)

| Harness | Area | PASS | APP | HARNESS | ENV | Rata-rata |
|---|---|---|---|---|---|---|
| `inquiry-edit-race` | 12C edit Inquiry vs feasibility | 10 | 0 | 0 | 0 | 4,5 s |
| `document-number-race` | 12D Job Sheet, DO, Invoice | 10 | 0 | 0 | 0 | 15,3 s |
| `manual-number-race` | 12E PO Vendor & edit nomor Quotation | 10 | 0 | 0 | 0 | 4,3 s |
| `vendor-po-lifecycle-race` | 12G edit vs completion | 10 | 0 | 0 | 0 | 7,6 s |
| `rfq-number-race` | 11E | 10 | 0 | 0 | 0 | 7,3 s |
| `quotation-number-race` | 11F | 10 | 0 | 0 | 0 | 4,7 s |
| `run.php` | 2D/3B (setelah perbaikan) | 10 | 0 | 0 | 0 | — |

Tambahan: `run.php` di bawah beban CPU berat **6/6** (sebelumnya 2/6). Hasil ini **tidak** membuktikan bebas flakiness secara absolut; ini hanya stabilitas dalam jumlah run yang dijalankan.

## 9. Bukti konkurensi

Bukti setiap race tetap berupa edge lock yang diamati, tidak pernah `sleep`. `run.php` kini mencatat `evidence.second_waited` beserta query yang menunggu, atau `first_still_holding_when_second_ended`. Ringkasan ada di `evidence/phase-9/12h-harness-reliability.json`.

## 10. Regression

| Suite | Hasil |
|---|---|
| Seluruh harness PostgreSQL (2D/3B, 8B, 8C, 9A, 9B, 10B–10F, 11B–11H, 12C, 12D, 12E, 12G) | semua lulus |
| precision / integration | 48/48 · 16/16 |
| Audit residual 11A | E1–E7 tidak direproduksi |
| Laravel penuh | 523/523 |
| Playwright / build | **tidak dijalankan**: tidak ada perubahan aplikasi, dependency, atau konfigurasi aplikasi; hanya `tests/Concurrency/pgsql/*` |

Catatan: run regresi di repo menimpa enam file evidence ter-commit, karena harness lama selalu menulis ke `docs/`. File-file itu dikembalikan dengan `git checkout`; ini bukan perubahan evidence.

## 11. Verifikasi development

- `upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data identik.
- `feasibility-integrity-readonly.sql`: 10/10 = 0.

## 12. Keterbatasan

- Perbaikan sinkronisasi hanya diterapkan pada `run.php`/`worker.php`, satu-satunya harness yang terbukti bergantung pada urutan start. Harness lain sudah memakai gate + edge.
- Harness lama selain `run.php` (`approval-race`, `delete-race`, dll.) masih menulis evidence ke `docs/` secara default (tidak diubah).
- `run.php` tidak mengosongkan fixture-nya setelah selesai (perilaku lama; database test dibuat ulang per sesi).
- Pengulangan 10× bukan bukti absolut.

## 13. Risiko residual

- Stabilitas di mesin/CI lain belum diukur.
- `harness-timing-audit.php` (alat audit 11A) tetap memakai mode lama berbasis waktu, untuk reproduksi historis.

## 14. Status production

Tidak diakses. Tidak ada migration, push, atau deploy. Status tetap **NO-GO** (12A/12B).

## 15. Commit lokal

Commit "test(pgsql): deterministic held-lock races, harness failure classes and source identity (CP12H)" (basis `6e37d31`).
