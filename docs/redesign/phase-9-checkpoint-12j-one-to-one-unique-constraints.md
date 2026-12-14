# Fase 9 · Checkpoint 12J — Unique Constraint Relasi Satu-ke-Satu & Penanganan Konflik Terkendali

## 1. Executive summary

- **Migration baru** `2026_12_12_000000_add_unique_one_to_one_foreign_keys.php` menambahkan lima UNIQUE pada kolom FK anak. Migration ini fail-closed bila ada duplikat atau index bernama sama, dan `down()` hanya menghapus kelima constraint tersebut.
- **Pengujian migration** hanya dijalankan pada PostgreSQL 18.7 sekali pakai, lewat dua jalur: harness (M1–M8) dan migrator Laravel asli (`migrate --path` → rollback → migrate).
- **Development tidak dimigrasikan**: 32 migration diterapkan, 12J **pending dengan sengaja**.
- **Konflik terkendali:** kelima endpoint pembuat anak menjawab pelanggaran constraint relasi yang **tepat** dengan respons "sudah dibuat" yang sudah ada, setelah transaksi rollback dan tanpa retry. `23505` lain, FK, dan CHECK tidak disamarkan.
- **Bukti:**
  - Harness PostgreSQL 9/9, termasuk HTTP 10/10.
  - Feature test baru 7/7 (controller lama + migration baru: 2/7).
  - Laravel 530/530, Playwright smoke/print/quality/mutation lulus, build lulus.
- **Production tidak diakses**; status tetap **NO-GO**.

## 2. Keputusan bisnis final (diterapkan)

Maksimal satu anak per induk, selamanya (termasuk setelah koreksi dan untuk semua status):

| No. | Relasi |
|---|---|
| 1 | Inquiry → Quotation |
| 2 | Quotation → PO Customer |
| 3 | PO → Job Sheet |
| 4 | Job Sheet → DO |
| 5 | Job Sheet → PO Vendor |

Multi-delivery dan multi-vendor tidak didukung pada versi ini.

## 3. Relasi dan constraint

Schema aktual sama dengan audit 12I: kolom FK `bigint NOT NULL`, FK RESTRICT, tanpa index.

| Constraint | Tabel.kolom |
|---|---|
| `quotations_inquiry_id_unique` | `quotations.inquiry_id` |
| `purchase_orders_quotation_id_unique` | `purchase_orders.quotation_id` |
| `job_sheets_po_id_unique` | `job_sheets.po_id` |
| `delivery_orders_job_sheet_id_unique` | `delivery_orders.job_sheet_id` |
| `outbound_pos_job_sheet_id_unique` | `outbound_pos.job_sheet_id` |

## 4. Implementasi migration

- **Preflight** per relasi sebelum DDL:
  - kolom harus ada;
  - nama index tidak boleh sudah ada (schema drift ditolak, tanpa `IF NOT EXISTS`);
  - duplikat ditolak dengan pesan berisi contoh nilai FK.
- **DDL:** `SET LOCAL lock_timeout = '5s'` (PostgreSQL), lalu `$table->unique($column, $name)` ×5.
- **Transaksi:** di PostgreSQL migrator Laravel menjalankan migration dalam satu transaksi (DDL transaksional), jadi hasilnya kelima constraint atau tidak sama sekali.
- **Yang tidak diubah:** FK, tipe, nullability, PK, data, model, dan index lain.
- **Lock:** setiap `ADD CONSTRAINT` mengambil ACCESS EXCLUSIVE pada tabel anak selama index dibangun. `CONCURRENTLY` tidak dipakai, karena belum ada kebutuhan terbukti dan volume production belum diketahui (12I §10).
- **`down()`:** `dropUnique` kelima nama saja, dalam urutan terbalik.
- **SQLite** (Laravel test, E2E) juga menerapkan unique ini.

## 5. Preflight

- **Data:** `tests/Preflight/one-to-one-integrity-readonly.sql` (12I), dengan R1–R5 harus 0.
- **Verifier baru** `tests/Preflight/one-to-one-constraints-verify.sql` (read-only):
  - **C1:** lima constraint ada pada kolom yang tepat.
  - **C2:** 11 FK RESTRICT tervalidasi.
  - **C3:** unique 5B ada.
- **Hasil verifier per database:**

| Database | Hasil |
|---|---|
| Terisolasi, sudah dimigrasi | C1/C2/C3 PASS |
| Development (12J sengaja belum diterapkan) | C1 **FAIL "not migrated"** (sesuai desain); C2/C3 PASS |
| Production | belum diperiksa |

## 6. Hasil uji migration (`tests/Concurrency/pgsql/one-to-one-constraint-race.php`, 9/9)

| | Hasil |
|---|---|
| M1 schema bersih | lima constraint ada |
| M2 anak kedua, induk sama | 5/5 ditolak `23505` dengan nama constraint yang tepat |
| M3 induk berbeda | diterima (DO, PO Vendor, dan tiga rantai Inquiry→Quotation→PO→Job Sheet independen) |
| M4 duplikat sebelum migration (tiap relasi) | 5/5 gagal "Duplikat …" sebelum DDL; 0 constraint tertinggal; data tidak berubah |
| M5 rollback | hanya lima constraint hilang; FK RESTRICT, unique 5B, unique nomor dokumen, PK, dan data identik |
| M6 reapply | lima constraint aktif kembali |
| M7 kompatibilitas | seluruh constraint lain identik sebelum/sesudah |
| M8 migrasi ganda | ditolak "sudah ada" (drift) |

**Migrator Laravel asli** (salinan schema dengan tabel `migrations`):

| Langkah | Jumlah constraint relasi |
|---|---|
| sebelum | 0 |
| `migrate --path` | 5 |
| `migrate:rollback --path` | 0 |
| `migrate --path` lagi | 5 |

FK tetap 11.

## 7. Rollback

Lihat M5 dan migrator asli. Rollback tidak menyentuh FK, index lain, atau data.

## 8. Penanganan konflik terkendali

`App\Support\OneToOneConflict::matches($e, $constraint)` memakai pencocokan `DocumentNumberRetry::isConflict` (PostgreSQL `23505` + nama constraint persis; SQLite `23000` + `tabel.kolom`). Di setiap endpoint, `catch` berada **di luar** transaksi, setelah rollback:

| Endpoint | Respons (pesan existing) |
|---|---|
| `DpbQuotationController::store` | "Quotation untuk Inquiry ini sudah dibuat." |
| `CustomerQuotationController::updateStatus` (approve) | "Penawaran ini sudah diproses sebelumnya." File PO baru dihapus seperti 11D; file lama tetap |
| `DpbJobSheetController::store` | "Job Sheet untuk Purchase Order ini sudah dibuat." |
| `LogistikDeliveryOrderController::store` | "Delivery Order untuk Job Sheet ini sudah ada." |
| `LogistikOutboundPoController::store` | "Outbound PO untuk Job Sheet ini sudah diterbitkan." Status Job Sheet ikut rollback |

- **Tanpa retry**, tanpa anak baru, tanpa perubahan nomor.
- **Tetap seperti sebelumnya:** retry nomor 12D/11F dan pemetaan nomor manual 12E/11D; lock induk dan guard "sudah ada" tetap menjadi lapisan pertama.

## 9. Keamanan transaksi

- Pemetaan terjadi setelah `DB::transaction` melempar, yaitu setelah rollback. Tidak ada query lanjutan dalam transaksi PostgreSQL yang sudah aborted.
- Pada Job Sheet/DO, insert berada di savepoint `DocumentNumberRetry`. Pelanggaran relasi bukan constraint nomor, sehingga dilempar keluar tanpa retry.
- Pada PO Vendor, `ManualNumberConflict` melempar ulang error non-nomor sehingga pemetaan relasi berada di lapisan luar.

## 10. Audit efek samping

Pada konflik, seluruh transaksi rollback: anak, status induk (PO Vendor → Job Sheet `in_progress`, approval → Quotation `approved`), alamat customer, dan nominal. Satu-satunya efek di luar database adalah file PO customer (approval), dan file baru request itu dihapus. Template, Finance, dan UI tidak berubah.

## 11. Bukti konkurensi PostgreSQL

- **Lock induk (request kedua menunggu lalu ditolak, satu anak):** 10B approval 8/8, 10C Quotation 8/8, 10D Job Sheet 8/8, 8C DO 10/10, `run.php` (PO Vendor 3B, deterministik 12H) 21/21. Semua lulus **dengan constraint 12J aktif** (migrator asli).
- **Guard dilewati:**
  - **Insert langsung:** `one-to-one-db-audit.php` kini menolak anak kedua untuk kelima relasi dengan constraint yang tepat. Di 12I semuanya diterima.
  - **HTTP:** trigger menaikkan `23505` dengan nama constraint persis, sehingga endpoint menjawab terkontrol tanpa perubahan (5/5). Nama constraint lain tetap HTTP 500 dengan SQLSTATE asli (5/5).
- **Perubahan fixture harness (bukan aplikasi):** `do-race.php` (8C) membuat beberapa Job Sheet pada **satu PO**, yang kini dilarang oleh keputusan kardinalitas. Fixture diubah agar tiap Job Sheet punya rantai Inquiry→Quotation→PO sendiri. Asersi tidak diubah; 10/10 dan `upstream-restrict-verify` 29/29.

## 12. Feature tests — `tests/Feature/OneToOneConflictTest.php`

**7/7.** Constraint aktif via migration di SQLite. Anak pesaing disisipkan tepat sebelum insert aplikasi, sehingga constraint asli yang menolak:
- **Kelima relasi:** pesan existing; 0 anak (rollback penuh); induk tidak berubah.
- **Approval:** hanya file baru yang dihapus; file lama tetap.
- **Guard aplikasi existing:** anak kedua tetap ditolak lebih dulu; nomor tidak berubah; Ketua DPB 403.
- **Tidak disamarkan:** unique lain (`quotations.notes`, `job_sheets.pic`), `FOREIGN KEY constraint failed`, dan `CHECK constraint failed` tetap exception asli.

**Controller lama + migration baru: 2/7.** Kelima konflik menjadi 500.

**Ekspektasi existing yang diubah (alasan: aturan bisnis 12J):** test 12D dan 12E memakai `job_sheets.po_id`, `delivery_orders.job_sheet_id`, dan `outbound_pos.job_sheet_id` sebagai contoh "unique lain yang tidak dipetakan". Ketiganya kini constraint relasi yang **memang** dipetakan, jadi contoh diganti dengan kolom yang tetap tidak terkait (`job_sheets.pic`, `delivery_orders.quantity`, `outbound_pos.vendor_id`). Maksud test tidak berubah.

## 13. Regression

| Suite | Hasil |
|---|---|
| Laravel penuh | 530/530 |
| PostgreSQL dengan 12J aktif: 2D/3B, 8B, 8C, 9A, 9B, 10B–10F, 11B–11H, 12C, 12D, 12E, 12G, precision, integration | semua lulus |
| Audit residual 11A | E1–E7 tidak direproduksi |
| Build | lulus |
| Playwright smoke / print / quality / mutation | 57/57 · 5/5 · 448/448 · 26/26 |
| Visual | tidak dijalankan: tidak ada perubahan UI |

Ringkasan ada di `evidence/phase-9/12j-regression.json`.

## 14. Verifikasi development (read-only)

- **`upstream-restrict-dev-verify.php`: 15/16.** Satu-satunya FAIL adalah "32 migration tercatat; 0 pending", karena file migration 12J kini ada dan **pending dengan sengaja**. Ke-15 pemeriksaan lain lulus: 11 FK RESTRICT, data dan sequence identik. Evidence verifier yang tertimpa oleh run ini dikembalikan ke versi ter-commit.
- **Tabel `migrations` development:** 32 baris, tanpa 12J. Schema dan data development tidak berubah.
- `feasibility-integrity-readonly.sql` 10/10 = 0. `one-to-one-integrity-readonly.sql` 10/10 = 0. `one-to-one-constraints-verify.sql`: C1 "not migrated" (sesuai harapan), C2/C3 PASS.

## 15. Persyaratan production (fase terpisah)

1. Konfirmasi versi PostgreSQL production.
2. Verifikasi schema: kolom, FK RESTRICT, tidak ada index bernama sama.
3. Jalankan `one-to-one-integrity-readonly.sql`; R1–R5 harus 0. Duplikat diselesaikan lewat proses bisnis, **tanpa deduplikasi otomatis**.
4. Periksa data historis.
5. Ukur volume kelima tabel anak.
6. Tetapkan lock dan maintenance window (ACCESS EXCLUSIVE per tabel; `lock_timeout` 5 s).
7. Backup.
8. Restore rehearsal.
9. Siapkan rollback (`migrate:rollback --path=…2026_12_12…`, hanya menghapus lima constraint). **Diganti 12N/12O:** `--path` saja tidak aman bila ada batch yang lebih baru; gunakan `--batch=<B> --path=<file>` setelah meninjau `--pretend` (lihat `production-operator-handoff.md` §14).
10. Persetujuan operator.
11. Migration pada deployment terpisah, bersama kode 12J.
12. Verifikasi pasca-migration: `one-to-one-constraints-verify.sql` (C1–C3 PASS) dan preflight 12B.

Kode 12J aman dijalankan sebelum migration diterapkan, karena pemetaan hanya aktif bila constraint ada. Sebaliknya, migration tanpa kode 12J membuat pelanggaran (bila guard dilewati) menjadi HTTP 500.

## 16. Risiko residual

- Durasi lock migration di production tidak diketahui.
- Data production lama belum diperiksa; duplikat akan menghentikan migration (fail-closed).
- Jalur penulisan di luar aplikasi kini ditolak database. Itu disengaja, tetapi bisa mengejutkan skrip/import lama.
- `upstream-restrict-dev-verify.php` akan terus melaporkan 1 pending di development sampai 12J diterapkan pada fase yang disetujui.

## 17. Status production

Tidak diakses. Tidak ada migration di development atau production, push, atau deploy. **NO-GO.**

## 18. Commit lokal

Commit "feat(db): enforce one-to-one child uniqueness with controlled conflict responses (CP12J)" (basis `e55c0b7`).
