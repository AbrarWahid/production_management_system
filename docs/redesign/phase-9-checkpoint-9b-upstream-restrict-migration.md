# Fase 9 · Checkpoint 9B — Migration RESTRICT FK Hulu (PostgreSQL test saja)

## 1. Executive summary
Migration baru mengubah kelima FK hulu dari CASCADE ke RESTRICT (termasuk `vendor_quotations.inquiry_id` — keputusan bisnis: VQ adalah histori pengadaan). Diverifikasi melalui migrator Laravel di `production_management_test`, dengan 7C + 8E diterapkan lebih dulu agar kondisi sama dengan development: **36/36** lulus. Penghapusan sah tetap berjalan; penghapusan induk berpenghuni ditolak 23001; keempat endpoint hapus tanpa 500; tanpa deadlock. **Ditemukan 5 defect HTTP 500 yang sudah ada** pada controller pembuat ketika induk terhapus lebih dulu (§11) — tidak diperbaiki, tanpa data yatim. Migration tidak dijalankan di development/produksi.

## 2. Migration
`database/migrations/2026_12_11_000000_restrict_upstream_foreign_keys_on_delete.php`

## 3. File
| File | Status |
|---|---|
| migration di atas | baru |
| `tests/Concurrency/pgsql/upstream-restrict-migration.php` | baru (harness 36 pemeriksaan) |
| `tests/Concurrency/pgsql/create-worker.php` | baru (controller pembuat nyata di proses terpisah) |
| `tests/Feature/UpstreamRestrictMigrationSqliteTest.php` | baru (SQLite no-op) |
| `tests/Concurrency/pgsql/cascade-audit.php` | guard baseline diperluas ke 9 FK (§12) |
| `docs/redesign/evidence/phase-9/pgsql-upstream-restrict-migration.json` | evidence |
Pola CP7C/8E: `pgsql` → DDL; `sqlite` → no-op terdokumentasi; driver lain → exception; wajib di dalam transaksi; `SET LOCAL lock_timeout = '5s'`; verifikasi definisi tepat `… ON DELETE CASCADE`, NOT DEFERRABLE, validated per FK sebelum `ALTER TABLE … DROP CONSTRAINT <nama>, ADD CONSTRAINT <nama> … ON DELETE RESTRICT`. Urutan: job_sheets, purchase_orders, quotations, vendor_quotations, inquiries. `down()` simetris.

## 4. FK sebelum / sesudah (nama dari katalog)
| Constraint | Sebelum | Sesudah |
|---|---|---|
| `job_sheets_po_id_foreign` | `FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE CASCADE` | `… ON DELETE RESTRICT` |
| `purchase_orders_quotation_id_foreign` | `FOREIGN KEY (quotation_id) REFERENCES quotations(id) ON DELETE CASCADE` | `… ON DELETE RESTRICT` |
| `quotations_inquiry_id_foreign` | `FOREIGN KEY (inquiry_id) REFERENCES inquiries(id) ON DELETE CASCADE` | `… ON DELETE RESTRICT` |
| `vendor_quotations_inquiry_id_foreign` | `FOREIGN KEY (inquiry_id) REFERENCES inquiries(id) ON DELETE CASCADE` | `… ON DELETE RESTRICT` |
| `inquiries_customer_id_foreign` | `FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE` | `… ON DELETE RESTRICT` |
Atribut lain identik; enam FK RESTRICT sebelumnya dan seluruh constraint lain identik; total 11 RESTRICT.

## 5–8. Repository, atomicity, lock timeout, rollback
| # | Pemeriksaan | Hasil |
|---|---|---|
| — | baseline test: 0 sesi, 7C/8E/9B belum tercatat, 11 CASCADE | PASS |
| — | mirror development: 7C + 8E via migrator (6 RESTRICT / 5 CASCADE) | PASS |
| A–C | `migrate --path=…9B…` → kelima RESTRICT, atribut tetap | PASS |
| D/E | 9B tercatat sekali di batch baru; tidak ada migration lain | PASS |
| F/G | data identik; 6 FK RESTRICT lama & constraint lain identik | PASS |
| J/K | `migrate:rollback --path --batch` → kelima CASCADE, katalog = mirror development, repository kembali | PASS |
| L | reapply → RESTRICT lagi | PASS |
| H | FK ke-5 di-rename sementara → gagal **setelah 4 ALTER**, tidak tercatat, keempat FK pertama tetap CASCADE | PASS |
| I | transaksi lain memegang lock `inquiries` → 55P03 setelah ±5 s, tanpa perubahan parsial | PASS |
| M | SQLite: tercatat, FK tetap CASCADE (`UpstreamRestrictMigrationSqliteTest`) | PASS |
| — | cleanup: 9B, 8E, 7C di-rollback (`--batch`); 11 CASCADE; katalog & repository = baseline | PASS |

## 9. Matriks integritas hulu (migration aktif; transaksi di-rollback)
| # | Skenario | Hasil |
|---|---|---|
| 1 | akun tanpa transaksi (SQL / Eloquent) | terhapus |
| 2 | akun dengan Inquiry (SQL / Eloquent) | **23001** |
| 3 | Inquiry tanpa anak | terhapus |
| 4 | Inquiry dengan Quotation (SQL / Eloquent) | **23001** |
| 5 | Inquiry dengan Vendor Quotation (SQL / Eloquent) | **23001** |
| 6 | Quotation rejected tanpa PO | terhapus |
| 7 | Quotation dengan PO (SQL / Eloquent) | **23001** |
| 8 | PO customer dengan Job Sheet (SQL / Eloquent) | **23001** |
| 9 | Job Sheet pending tanpa dokumen | terhapus |
| 10–11 | rantai berdokumen (hapus akun SQL; hapus Quotation Eloquent) | **23001**, konsisten |
| 12 | endpoint Profile/Inquiry/Quotation/Job Sheet (tanpa anak → terhapus; berdokumen → pesan aplikasi) | tanpa SQLSTATE, tanpa 500 |
| 13 | insert/update normal | berhasil |

## 10. Concurrency (koordinasi deterministik: tulisan pertama ditahan sampai proses kedua terlihat menunggu lock)
| Pasangan | A. insert anak memegang lock dulu | B. delete induk memegang lock dulu |
|---|---|---|
| akun vs Inquiry | R4 menunggu → ditolak pesan aplikasi; SQL DELETE → 23001; Inquiry tetap | `InquiryController::store` menunggu → **500 (23503)**; tanpa yatim |
| Inquiry vs Quotation | R2 menunggu → ditolak; Quotation tetap | `DpbQuotationController::store` → **500 (23503)**; tanpa yatim |
| Inquiry vs Vendor Quotation | R2 menunggu → ditolak; VQ tetap | `DpbInquiryController::updateFeasibility` → **500 (23503)**; tanpa yatim |
| Quotation vs PO customer | 8B menunggu → ditolak; Quotation & PO tetap | `CustomerQuotationController::updateStatus` → **500 (ErrorException: property "status" on null)**; tanpa yatim |
| PO customer vs Job Sheet | SQL DELETE PO → 23001 (tidak ada endpoint); Job Sheet tetap | `DpbJobSheetController::store` → **500 (23503)**; tanpa yatim |
Semua pihak kedua benar-benar menunggu lock; tidak ada 40P01.

## 11. Defect HTTP 500 yang masih ada (tidak diperbaiki — di luar scope)
Kelima endpoint pembuat memakai model route-binding tanpa mengunci induk; bila induk terhapus (secara sah, tanpa anak) tepat sebelum insert anak, insert gagal FK (23503) atau baris terkunci tidak ditemukan, dan exception tidak ditangani → HTTP 500. **Tidak disebabkan oleh RESTRICT** (CASCADE memberi 23503 yang sama karena pemeriksaan FK insert identik); tidak ada data yatim atau kehilangan data.
| Endpoint | Penyebab |
|---|---|
| `InquiryController::store` | insert Inquiry untuk akun yang baru dihapus → 23503 |
| `DpbQuotationController::store` | insert Quotation untuk Inquiry yang baru dihapus → 23503 (guard 22003 me-rethrow) |
| `DpbInquiryController::updateFeasibility` | `firstOrCreate` VQ untuk Inquiry yang baru dihapus → 23503 |
| `CustomerQuotationController::updateStatus` | `lockForUpdate()->first()` mengembalikan null → akses `->status` pada null |
| `DpbJobSheetController::store` | insert Job Sheet untuk PO yang baru dihapus → 23503 |
Usulan minimal (checkpoint terpisah): kunci induk dengan `lockForUpdate()` di dalam transaksi dan kembalikan respons terkontrol bila induk sudah tidak tersedia (pola CP8C).

## 12. Test harness compatibility
- `cascade-audit.php`: guard diperluas dari 4 FK dokumen ke 9 FK (dokumen + hulu) karena skenario S4–S7 mengkarakterisasi CASCADE hulu; ekspektasi tidak diubah; tetap berjalan normal pada baseline test (`all_restored`).
- `upstream-restrict-verify.php` (9A) sudah memiliki guard baseline 11 CASCADE; lulus 29/29.
- Harness lain (8B/8C/8D/8E/7C, concurrency, precision, integration) tidak mengasumsikan CASCADE hulu; lulus.
- Test DB tetap baseline 11 CASCADE (7C/8E/9B tidak tercatat); harness 9B menerapkan dan mengembalikannya sendiri.

## 13. Regression (hasil aktual)
| Suite | Hasil | Baseline 9A |
|---|---|---|
| Laravel | 394/394 (3.327 asersi; +1 `UpstreamRestrictMigrationSqliteTest`) | 393/393 |
| PostgreSQL concurrency / unique / precision / integration | 21/21 · 8/8 · 48/48 · 16/16 | sama |
| Delete race 8B / DO race 8C | 19/19 · 10/10 | sama |
| Vendor RESTRICT / Finance RESTRICT 8D / Migration 8E | 19/19 · 20/20 · 30/30 | sama |
| Upstream RESTRICT 9A | 29/29 | 29/29 |
| Migration 9B (baru) | 36/36 | — |
| Cascade audit 8A | all_restored | sama |
| E2E SQLite `prepare-database` | sukses | — |
| Build | lulus | lulus |
| Playwright | **tidak dijalankan**; baseline terakhir 577 lulus, 38 skipped | — |

## 14. Risiko residual
- Migration 9B kini **Pending di development** (32 file, 31 tercatat): `php artisan migrate` tanpa `--path` akan menerapkannya — jangan dijalankan tanpa persetujuan & runbook (pola 8F–8H).
- Saat migration: ACCESS EXCLUSIVE pada job_sheets, purchase_orders, quotations, vendor_quotations, inquiries, **users** (login tertahan selama transaksi, ms).
- Lima defect 500 pada race induk-dihapus-dulu (§11).
- SQLite tetap CASCADE; belum ada index pada kolom FK hulu; rollback mengaktifkan kembali penghapusan berantai.

## 15–16. Status
Development: tidak berubah (5 CASCADE, 6 RESTRICT, 31 migration tercatat, 9B pending; hanya query read-only). Produksi: tidak diakses. Test DB: baseline (11 CASCADE, migration RESTRICT tidak tercatat).
