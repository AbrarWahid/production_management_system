# Fase 9 · Checkpoint 12N — Penyelarasan Paket Preflight Production dengan Migration 12J

Hanya paket preflight, validator, runbook, dan checklist yang diubah. Tidak ada kode aplikasi, model, migration, Finance, atau UI yang diubah. Development tidak dimigrasikan; production tidak diakses.

## 1. Executive summary

- **Paket 12B kini mencakup 12J:** urutan 5B → 7C → 8E → 9B → 12J dengan 33 migration yang diverifikasi **per nama dan batch**.
- **Verdict preflight 12J** (preflight §12): `READY (pre-migration)`, `ALREADY APPLIED (post-migration)`, atau `BLOCKED: …`.
- **Verifier pasca-migration** memeriksa kelima unique dengan definisi persis, duplikat 1:1, NOT NULL, dan menjadikan migration tak dikenal FAIL.
- **Validator** di cluster sekali pakai: **38 ok / 0 fail** (12 database skenario, semuanya tidak berubah).
- **Rollback diuji pada Laravel 13:** `migrate:rollback --path` saja **tidak aman** bila ada batch yang lebih baru. Prosedur yang benar adalah `--batch=<B> --path=<file>`; runbook lama sudah dikoreksi.
- **Lock timeout terbukti:** migration menunggu `AccessExclusiveLock`, lalu gagal `55P03` dan di-rollback penuh.
- **Urutan deploy "kode dulu" diuji:** kode 12J pada database tanpa 12J lulus.
- **Status:** production tetap **NO-GO**.

## 2. Gap dari 12M

Runbook, checklist, `production-readonly-preflight.sql`, dan `production-readonly-verify.sql` tidak menyebut 12J (0 kemunculan `2026_12_12`). Paket masih mengharapkan 32 migration, dan duplikat relasi 1:1 hanya berstatus `WARN`. Relasi `purchase_orders.quotation_id` tidak tercakup sama sekali.

## 3. File yang diperbarui

| File | Perubahan |
|---|---|
| `tests/Preflight/production-readonly-preflight.sql` | daftar 33 migration; §5 duplikat untuk kelima relasi 12J; **§12 baru**: status per relasi (constraint ABSENT/PRESENT (exact)/DRIFT, duplikat, NULL, orphan, NOT NULL, FK RESTRICT) dan VERDICT |
| `tests/Preflight/production-readonly-verify.sql` | V02 = 33 migration termasuk 12J; V03 migration tak dikenal = **FAIL** (sebelumnya WARN); V11 duplikat 1:1 (lima relasi) = **FAIL**; **V12-*** lima unique dengan definisi `UNIQUE (kolom)` pada tabel yang benar; **V13** lima kolom FK NOT NULL |
| `tests/Preflight/validate-production-preflight.sh` | static scan juga atas kedua SQL 1:1; 10 database skenario baru (§12); cek tanpa database |
| `docs/redesign/production-unified-migration-runbook.md` | baris 12J, matriks kompatibilitas, syarat GO §12, eksekusi/verifikasi 12J, prosedur rollback terkoreksi, §5 lock/timeout 12J |
| `docs/redesign/production-go-no-go-checklist.md` | baris 5/9/12/13/19 diperbarui; baris 21–24 baru; semua **Belum** |

## 4. Urutan migration (diverifikasi dari repository)

| No. | Kode | Migration |
|---|---|---|
| 1 | 5B | `2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts` |
| 2 | 7C | `2026_12_09_000000_restrict_vendor_foreign_keys_on_delete` |
| 3 | 8E | `2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete` |
| 4 | 9B | `2026_12_11_000000_restrict_upstream_foreign_keys_on_delete` |
| 5 | 12J | `2026_12_12_000000_add_unique_one_to_one_foreign_keys` |

Dependensi, preflight, schema yang diharapkan, lock, verifikasi, rollback, dan STOP condition per migration ada di runbook §0–§5.

## 5. Semantik pre/post migration

| Keadaan database | Preflight §12 | Verify (post-migration) |
|---|---|---|
| Sebelum 12J, data bersih | `READY (pre-migration)` | V02 FAIL (12J pending) dan V12 FAIL, **sesuai desain**; verify bukan alat pra-migration |
| Sesudah 12J | `ALREADY APPLIED (post-migration)` | SUMMARY PASS |
| Duplikat / NULL / orphan / FK bukan RESTRICT | `BLOCKED: data or FK prerequisites not met` | V11/V08/V13/V06 FAIL |
| Nama dipakai / definisi berbeda | `BLOCKED: schema drift` | V12 FAIL |
| Constraint tanpa baris migration, atau sebaliknya | `BLOCKED: migration table and catalog disagree` | V02/V12 FAIL |
| Migration lebih baru dari 12J yang tak dikenal | `BLOCKED: migrations newer than 12J recorded` | V03 FAIL |

Jumlah 32/33 tidak pernah menjadi satu-satunya bukti: nama, batch, dan katalog selalu diperiksa.

## 6. Pemeriksaan duplikat 1:1

Tabel dan kolom diambil dari migration 12J: `quotations.inquiry_id`, `purchase_orders.quotation_id`, `job_sheets.po_id`, `delivery_orders.job_sheet_id`, dan `outbound_pos.job_sheet_id`. Per relasi diperiksa:
- jumlah nilai induk ganda;
- baris dengan induk NULL;
- orphan;
- NOT NULL di katalog;
- FK RESTRICT tervalidasi ke induk yang benar;
- status nama constraint/index.

Tidak ada deduplikasi otomatis.

## 7. Verifikasi constraint

V12 memakai katalog: `pg_constraint` dengan `contype = 'u'` pada `to_regclass('public.<tabel>')` dan `pg_get_constraintdef = 'UNIQUE (<kolom>)'`. Yang lain diverifikasi oleh V04/V05 (5B), V06/V07 (11 FK RESTRICT, tanpa CASCADE), V08 (orphan), V11 (duplikat), dan V13 (NOT NULL).

## 8. Keamanan SQL

- **Static scan** (validator) atas lima file SQL: tidak ada DDL, DML, admin, fungsi berbahaya, atau teks kredensial di luar komentar/string.
- **Transaksi:** semua skrip berjalan dalam `READ ONLY` yang di-rollback, dengan `statement_timeout` 120 s dan `lock_timeout` 2 s (`SET LOCAL`), plus `ON_ERROR_STOP`.
- **Error tidak pernah menjadi PASS:** query error membuat psql exit ≠ 0. Tanpa database: exit ≠ 0 (diuji). Sumber yang tidak tersedia menghasilkan `missing`/`BLOCKED`/`FAIL`.
- **Database tidak berubah:** sidik jari katalog, migration, dan counter tulis identik sebelum dan sesudah, untuk 12 database.

## 9. Verifikasi rollback (Laravel 13, cluster sekali pakai)

| Langkah | Perintah | Hasil (constraint / baris 12J) |
|---|---|---|
| H1 | `migrate --path=<12J>` | 5 / batch 4 |
| H2 | `migrate:rollback --path=<12J>` (12J sendirian di batch terakhir) | 0 / tidak ada |
| H3 | `migrate --path` | 5 / batch 4 |
| **H4** | batch 5 yang lebih baru ada, lalu `migrate:rollback --path=<12J>` | **5 / batch 4: 12J TIDAK di-rollback** ("Migration not found" untuk batch 5) |
| H5 | `migrate:rollback --batch=4 --path=<12J>` | 0 / tidak ada |
| H6–H7 | 9B dan 12J dalam **batch yang sama**, lalu `migrate:rollback --batch=4 --path=<12J>` | 0; baris 9B tetap; 11 FK RESTRICT tetap |
| H8 | reapply | 5 |

- Pada setiap langkah, 11 FK RESTRICT dan data (users/inquiries/quotations) utuh.
- `--pretend` menampilkan SQL `drop constraint` yang akan dijalankan.
- Verifier pasca-reapply: C1/C2/C3 PASS.
- **Penyebab (kode Laravel `Migrator::getMigrationsForRollback`):** tanpa `--batch`/`--step`, rollback memilih **batch terakhir**, lalu `--path` hanya menyaring file. Prosedur runbook lama ("`migrate:rollback --path=<file>` satu per satu") karena itu **ambigu** dan sudah diganti dengan "baca batch → `--batch=<B> --path=<file>` → `--pretend` dulu".
- **Restore dari backup** tetap pilihan untuk kerusakan data. Rollback schema bukan pemulihan data.

## 10. Pertimbangan lock

- **Diuji (L):** satu transaksi pembaca biasa pada `quotations` membuat migration 12J menunggu `AccessExclusiveLock`. Setelah 5 detik migration gagal `SQLSTATE[55P03]`, dengan exit 1, 0 constraint, tanpa baris migration, dan data serta FK utuh.
- **Implikasi:** lock ACCESS EXCLUSIVE berurutan pada lima tabel anak, ditahan sampai commit, sehingga mode maintenance wajib. Durasi tidak diestimasi tanpa volume production; ukur pada rehearsal restore (runbook §5).

## 11. Kompatibilitas deployment

| | DB tanpa 12J | DB dengan 12J |
|---|---|---|
| Kode sebelum 12J | kondisi sekarang | pelanggaran yang lolos guard → HTTP 500 (bukti 12J: controller lama 2/7; **tidak diuji ulang di 12N**) |
| Kode 12J | **diuji 12N:** approval 8/8, Quotation 8/8, Job Sheet 8/8, DO 10/10, `run.php` 21/21 | bukti 12J/12M (tidak diulang di 12N) |

Anjuran: deploy kode 12J sebelum atau bersama migration 12J.

## 12. Hasil validator (12N, cluster sekali pakai)

38 ok / 0 fail, mencakup:

| Kelompok | Hasil |
|---|---|
| 12B lama | clean SUMMARY PASS; dirty SUMMARY FAIL dengan pending, 5B hilang, CASCADE, orphan, duplikat, execution_type, Q1, hitungan preflight, 9B pending |
| A — pre-12J bersih | VERDICT `READY`; verify V02 FAIL 12J pending (sesuai desain) |
| B — duplikat ×5 | tiap relasi VERDICT `BLOCKED: data`, dihitung pada barisnya sendiri |
| C — drift (`job_sheets_po_id_unique` pada kolom lain) | VERDICT `BLOCKED: schema drift`; relasi DRIFT |
| D — post-12J | verify SUMMARY PASS dengan V12 PASS; VERDICT `ALREADY APPLIED` |
| E — constraint hilang | V12 FAIL "missing", SUMMARY FAIL, VERDICT disagree |
| F — inventaris salah | tanpa baris 12J → V02 FAIL + BLOCKED; migration tak dikenal → V03 FAIL + BLOCKED "newer than 12J" |
| G — tanpa database | exit ≠ 0 |
| Integritas | 12 database: katalog, migration, dan counter tidak berubah |

H (rollback/reapply) ada di §9. Evidence: `evidence/phase-9/12n-preflight-validation.txt`.

**Tidak dijalankan:** Laravel full suite dan Playwright, karena tidak ada perubahan kode aplikasi. Hasil 12M tidak diklaim sebagai hasil 12N.

## 13. Verifikasi development (read-only)

- `upstream-restrict-dev-verify.php`: **15/16**. Satu-satunya FAIL adalah 12J pending. Tabel `migrations`: 32 baris, tanpa 12J. 11 FK RESTRICT. Evidence verifier yang tertimpa dikembalikan.
- `feasibility-integrity-readonly.sql`: 10/10 = 0. `one-to-one-integrity-readonly.sql`: 10/10 = 0.

## 14. Blocker production yang tersisa

1. Versi PostgreSQL, schema, inventaris migration, dan data production belum diperiksa. Preflight belum dijalankan operator.
2. Backup dan restore rehearsal belum dilakukan.
3. Rehearsal migration representatif (durasi, lock) belum dilakukan; `statement_timeout` belum ditetapkan.
4. Maintenance window, monitoring, otoritas rollback, dan penanggung jawab insiden belum ditetapkan.
5. Persetujuan eksplisit deployment belum ada.

Checklist 24 baris: semuanya **Belum**.

## 15. Keputusan GO/NO-GO

- **Penutupan teknis lokal:** tetap GO (tidak ada perubahan aplikasi).
- **Kesiapan preflight production: READY untuk dijalankan operator.** Gap 12M tertutup, sehingga paket dapat dipakai untuk pemeriksaan read-only setelah persetujuan.
- **Deployment production: NO-GO** sampai blocker §14 terpenuhi. Validator lokal tidak menggantikan pemeriksaan production dan persetujuan operator.

## 16. Commit lokal

Commit "docs(preflight): align the production package with migration 12J (CP12N)" (basis `a9af9d6`).
