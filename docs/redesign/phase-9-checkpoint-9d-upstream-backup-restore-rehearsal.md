# Fase 9 · Checkpoint 9D — Backup Development & Scratch Restore Rehearsal (pra-9B)

Skrip: `tests/Preflight/backup-restore-rehearsal-9d.php` (turunan skrip CP8G; ekspektasi = development pasca-8H) → `evidence/phase-9/dev-backup-restore-rehearsal-9d.json`. Preflight: `tests/Preflight/upstream-restrict-dev-preflight.php` → `evidence/phase-9/dev-upstream-restrict-preflight.json`. Migration 9B **tidak** dijalankan; development hanya dibaca; tidak ada restore ke development; backup lama tidak dihapus; kredensial tidak dicetak.

## 1. Executive summary
Backup baru `production_management-pre-cp9b-20261209-034823.dump` **mencerminkan development pasca-8E dan terbukti dapat dipulihkan utuh**: **36/36** pemeriksaan lulus — isi dump (FK hulu CASCADE ×5, FK dokumen & vendor RESTRICT ×6, 31 migration dengan 7C & 8E, tanpa 9B), restore ke scratch tanpa error, schema & data ke-20 tabel identik (satu CHECK hanya normalisasi teks yang sudah dikenal), scratch dihapus. Preflight sebelum dan sesudah 17/17, snapshot identik.

## 2. Preflight awal
17/17: APP_ENV=local, `production_management`, PostgreSQL 18.7 lokal (`127.0.0.1:5432`, `18/main`), 0 sesi/lock/prepared xact, 32 file / 31 tercatat / hanya 9B pending (8E batch 6, 7C batch 5), FK hulu CASCADE ×5, FK lain RESTRICT ×6, unique 5B ada, 0 orphan. Nama scratch `production_management_restore_check_9d` belum ada; direktori backup mode 700.

## 3–4. Backup
| Item | Nilai |
|---|---|
| Path | `~/pms-backups/production_management-pre-cp9b-20261209-034823.dump` (baru; 4 backup lama tetap) |
| Timestamp UTC | 2026-12-09T03:48:23Z |
| Metode | `pg_dump -Fc --snapshot=<pg_export_snapshot>` dari transaksi `REPEATABLE READ READ ONLY` yang sama dengan snapshot pembanding |
| Format / exit / stderr | custom (`PGDMP`) / 0 / kosong |
| Ukuran / mode | 54.427 byte / 600 |
| SHA-256 | `09a8a8a766747756f02351cba03af934caa507fbf1fbd3d3d9bf45f3d20b1780` |

## 5. Verifikasi TOC & isi dump (dari file, tanpa koneksi DB)
149 entri, 20 TABLE DATA; 12 tabel penting punya TABLE + TABLE DATA; memuat kelima FK hulu, keempat FK dokumen, kedua FK vendor, kedua unique 5B; tidak memuat kata sandi sebagai token. Definisi (`pg_restore -s`): hulu **CASCADE ×5**, dokumen **RESTRICT ×4**, vendor **RESTRICT ×2**. Repository (`pg_restore -a -t migrations`): **31** baris identik dengan sumber, **7C & 8E ada**, **9B tidak ada**.

## 6–7. Scratch & restore
`production_management_restore_check_9d` (sebelumnya tidak ada; bukan development/produksi/test) dengan komentar penanda `CP9D restore rehearsal …`. `pg_restore --no-owner --exit-on-error --single-transaction` → exit 0, tanpa error SQL.

## 8–11. Perbandingan & verifikasi
| Aspek | Hasil |
|---|---|
| Tabel / kolom / index | 20 / 174 / 38 — identik |
| Sequence (jumlah + `last_value`) | 15 — identik |
| Constraint | 139/139; 138 identik teks; `outbound_pos_payment_status_check` berbeda hanya teks (normalisasi PostgreSQL); re-parse teks sumber = teks restore → ekuivalen; 0 tak terjelaskan |
| Data | jumlah + md5 ke-20 tabel identik (users 11, vendors 2, sessions 4, migrations 31) |
| FK | hulu CASCADE ×5; dokumen RESTRICT ×4; vendor RESTRICT ×2; unique 5B ada |
| Orphan | 0 pada ke-11 relasi |
| Repository migration | identik (31; 7C & 8E; tanpa 9B) |

## 12. Recovery readiness
Backup valid dan pulih utuh (schema, data, constraint, repository) → dapat dipakai bila migration 9B gagal atau merusak schema: restore ke database baru, verifikasi, lalu tukar — tidak pernah di atas database yang sedang dipakai. Waktu pemulihan: restore ke scratch selesai dalam hitungan detik untuk ukuran ini (54 KB). Keterbatasan: hanya mencakup kondisi 03:48:23Z (development saat ini statis; buat backup baru bila ada perubahan sebelum penerapan); satu salinan di satu mesin; hanya database `production_management` (bukan role/konfigurasi cluster); migration 9B sendiri tidak mengubah data.

## 13. Cleanup scratch
Hanya setelah 36/36 lulus: nama `production_management_restore_check_9d` dan penanda CP9D diverifikasi, 0 koneksi aktif → `DROP DATABASE` → tidak ada lagi. Tersisa `production_management`, `production_management_test`. File backup tidak dihapus.

## 14. Preflight akhir
17/17; snapshot data 20 tabel, FK (11), unique 5B, 139 constraint, 38 index, 15 sequence, dan repository migration **identik** dengan sebelum; 9B tetap pending.

## 15. Risiko residual
Data setelah 03:48:23Z tidak tercakup; backup hanya lokal; lima defect HTTP 500 race induk-dihapus-dulu (CP9B §11) tetap ada; ACCESS EXCLUSIVE pada `users` saat migration; SQLite tetap CASCADE.

## 16–17. Status
Development: tidak berubah. Produksi: tidak diakses. Test DB: tidak disentuh.
