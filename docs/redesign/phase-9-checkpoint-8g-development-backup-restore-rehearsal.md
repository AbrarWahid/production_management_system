# Fase 9 · Checkpoint 8G — Backup Development & Scratch Restore Rehearsal (pra-8E)

Skrip: `tests/Preflight/backup-restore-rehearsal-8g.php` (turunan skrip CP7E; ekspektasi disesuaikan dengan development pasca-CP7F) → `evidence/phase-9/dev-backup-restore-rehearsal-8g.json`. Preflight: `tests/Preflight/finance-restrict-dev-preflight.php`. Migration 8E **tidak** dijalankan; development hanya dibaca; tidak ada restore ke development; kredensial tidak dicetak.

## 1. Executive summary
Backup baru `production_management-pre-cp8e-20261209-031248.dump` **valid, mencerminkan development saat ini, dan terbukti dapat dipulihkan utuh**: 34/34 pemeriksaan lulus — isi dump (FK dokumen CASCADE ×4, FK vendor RESTRICT ×2, 30 migration termasuk 7C, tanpa 8E), restore ke scratch tanpa error, schema & data seluruh 20 tabel identik (satu constraint hanya normalisasi teks yang sudah dikenal), scratch dihapus. Preflight sebelum dan sesudah 15/15 dan identik.

## 2. Preflight sebelum
15/15: APP_ENV=local, `production_management`, PostgreSQL 18.7 lokal (`127.0.0.1:5432`, cluster `18/main`), 31 file / 30 tercatat / hanya 8E pending, FK dokumen CASCADE ×4 (atribut baseline), FK vendor RESTRICT ×2, unique 5B ada, 0 orphan, 0 sesi/lock/prepared xact. Nama scratch `production_management_restore_check_8g` belum ada. Direktori backup mode 700.

## 3–4. Backup
| Item | Nilai |
|---|---|
| Path | `~/pms-backups/production_management-pre-cp8e-20261209-031248.dump` (baru; backup lama tidak disentuh) |
| Waktu | 2026-12-09 03:12:48 UTC (10:12 WIB) |
| Metode | `pg_dump -Fc --snapshot=<pg_export_snapshot>` dari transaksi `REPEATABLE READ READ ONLY` — snapshot pembanding dan dump melihat data yang sama |
| Format / exit / stderr | custom (`PGDMP`) / 0 / kosong |
| Ukuran / mode | 54.397 byte / 600 |
| SHA-256 | `a0bea0edf5ef8358646562227cf8d9f70070f91a3abce2589f9e3082bf4e2e10` |

## 5. Verifikasi TOC & isi dump (dibaca dari file, tanpa koneksi DB)
149 entri, 20 TABLE DATA; 12 tabel penting punya TABLE + TABLE DATA; memuat keempat FK dokumen, kedua FK vendor, kedua unique 5B; tidak memuat kata sandi sebagai token. Definisi di dump (`pg_restore -s`): FK dokumen **CASCADE ×4**, FK vendor **RESTRICT ×2**. Repository di dump (`pg_restore -a -t migrations`): **30** baris, identik dengan sumber, **7C ada**, **8E tidak ada**.

## 6–7. Scratch & restore
`production_management_restore_check_8g` (sebelumnya tidak ada; bukan development/produksi/test) dibuat dengan komentar penanda `CP8G restore rehearsal …`. Perintah: `pg_restore --no-owner --exit-on-error --single-transaction -d production_management_restore_check_8g <dump>` → exit 0, tanpa error SQL.

## 8–10. Perbandingan schema, data, constraint, repository
| Aspek | Hasil |
|---|---|
| Tabel / kolom / index / sequence (termasuk `last_value`) | 20 / 174 / 38 / 15 — identik |
| Constraint | 139/139; 138 identik teks; `outbound_pos_payment_status_check` berbeda **hanya teks** (normalisasi PostgreSQL saat membaca ulang ekspresi `ANY(ARRAY…)`): re-parse teks sumber di scratch = teks hasil restore; 0 perbedaan tak terjelaskan |
| Data | jumlah baris + md5 seluruh 20 tabel identik (vendors 2, users 11, sessions 4, migrations 30; tabel dokumen 0) |
| FK dokumen / FK vendor / unique 5B | CASCADE ×4 / RESTRICT ×2 / ada |
| Orphan | 0 |
| Repository migration | identik (30; 7C tercatat; 8E belum) |

## 11. Recovery readiness
Backup dapat dipulihkan sepenuhnya; data, constraint, dan repository identik → dapat dipakai untuk recovery bila migration 8E gagal atau merusak schema (restore ke database baru, verifikasi, lalu tukar — tidak pernah di atas database yang sedang dipakai). Keterbatasan: backup hanya mencakup kondisi pada 03:12:48 UTC; data yang ditulis sesudahnya tidak tercakup (saat ini development statis — preflight sesudah identik); migration 8E sendiri tidak mengubah data, sehingga risiko kehilangan data dari migration rendah; backup mencakup satu database (bukan role/konfigurasi cluster); belum ada salinan di luar mesin ini.

## 12. Cleanup scratch
Hanya setelah 34/34 lulus: target diverifikasi `production_management_restore_check_8g`, penanda CP8G cocok, 0 koneksi aktif → `DROP DATABASE` → tidak ada lagi. Tersisa `production_management`, `production_management_test`. File backup tidak dihapus.

## 13. Preflight sesudah
15/15; snapshot md5 ke-20 tabel, katalog FK dokumen & vendor, unique 5B, jumlah baris, orphan, dan repository migration **identik** dengan sebelum; 8E tetap pending.

## 14. Risiko residual
Data baru setelah waktu backup tidak tercakup (ambil backup baru bila ada perubahan sebelum penerapan); backup hanya lokal; perbedaan teks satu CHECK constraint setelah restore (semantik identik); risiko lock/rollback migration 8E sesuai CP8F.

## 15–16. Status
Development: tidak berubah. Produksi: tidak diakses. Test DB: tidak disentuh.
