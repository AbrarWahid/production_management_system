# Fase 9 · Checkpoint 8E — Migration RESTRICT Dokumen Finance & Operasional (PostgreSQL test saja)

## 1. Executive summary
Migration baru mengubah empat FK dokumen dari `ON DELETE CASCADE` ke `ON DELETE RESTRICT`. Diverifikasi melalui migrator Laravel di `production_management_test`: **30/30** pemeriksaan lulus — perlindungan dokumen, concurrency (tanpa deadlock / tanpa 500), rollback, reapply, atomicity, dan lock timeout. Test DB dikembalikan ke baseline. **Migration tidak dijalankan di development maupun produksi.**

## 2. Migration
`database/migrations/2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete.php`

## 3. File
| File | Status |
|---|---|
| migration di atas | baru |
| `tests/Concurrency/pgsql/finance-restrict-migration.php` | baru (harness 30 pemeriksaan) |
| `tests/Concurrency/pgsql/po-worker.php` | baru (request PO Vendor nyata dalam proses terpisah) |
| `tests/Feature/FinanceRestrictMigrationSqliteTest.php` | baru (perilaku SQLite) |
| `tests/Concurrency/pgsql/cascade-audit.php` | guard baseline CASCADE (§11) |
| `docs/redesign/evidence/phase-9/pgsql-finance-restrict-migration.json` | evidence |

Desain migration (pola CP7C): `pgsql` → DDL; `sqlite` → no-op terdokumentasi (tercatat, FK SQLite tetap CASCADE — diuji); driver lain → exception; menolak berjalan di luar transaksi; `SET LOCAL lock_timeout = '5s'`; per tabel memverifikasi definisi tepat `FOREIGN KEY (<kolom>) REFERENCES <induk>(id) ON DELETE CASCADE`, NOT DEFERRABLE, validated, lalu `ALTER TABLE … DROP CONSTRAINT <nama>, ADD CONSTRAINT <nama> … ON DELETE RESTRICT`. Urutan sesuai rencana (receipts, invoices, outbound_pos, delivery_orders) — tidak ada alasan mengubahnya: semua ALTER berada dalam satu transaksi, sehingga urutan tidak memengaruhi atomicity; lock diambil per ALTER. `down()` simetris (verifikasi RESTRICT → CASCADE).

## 4. FK sebelum / sesudah
| Constraint | Sebelum | Sesudah |
|---|---|---|
| `receipts_invoice_id_foreign` | `FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE` | `… ON DELETE RESTRICT` |
| `invoices_job_sheet_id_foreign` | `FOREIGN KEY (job_sheet_id) REFERENCES job_sheets(id) ON DELETE CASCADE` | `… ON DELETE RESTRICT` |
| `outbound_pos_job_sheet_id_foreign` | idem | `… ON DELETE RESTRICT` |
| `delivery_orders_job_sheet_id_foreign` | idem | `… ON DELETE RESTRICT` |
Nama, tabel/kolom referensi, ON UPDATE NO ACTION, MATCH SIMPLE, NOT DEFERRABLE, validated: identik. Semua constraint lain (FK vendor, unique CP5B, dll.) identik; tanpa perubahan index/data.

## 5–8. Migrator, rollback, atomicity, lock timeout
| # | Pemeriksaan | Hasil |
|---|---|---|
| — | baseline: test DB, 0 sesi lain, belum tercatat, CASCADE ×4 | PASS |
| A–C | `migrate --path=…` (11,94 ms) → RESTRICT ×4, atribut lain identik | PASS |
| D/E | tercatat satu kali di batch baru; tidak ada migration lain | PASS |
| F | data identik (md5 11 tabel) | PASS |
| L | constraint lain tidak berubah | PASS |
| I/J | `migrate:rollback --path=… --batch=<batch>` (8,39 ms) → katalog & repository identik baseline | PASS |
| K | reapply → RESTRICT; lalu rollback | PASS |
| G | FK ke-4 tidak sesuai (di-rename sementara): migration gagal **setelah 3 ALTER dieksekusi**, tidak tercatat, ketiga FK pertama tetap CASCADE | PASS |
| H | transaksi lain menahan lock `delivery_orders` → **55P03** setelah 5,01 s, tidak tercatat, tanpa perubahan parsial | PASS |
| — | cleanup: tidak tercatat, CASCADE ×4, katalog & repository = baseline | PASS |

## 9. Matriks perlindungan dokumen (migration aktif; transaksi di-rollback)
| # | Skenario | Hasil |
|---|---|---|
| 5.1 | hapus invoice berkuitansi (SQL / Eloquent) | **23001** |
| 5.2–5.4 | hapus Job Sheet dengan invoice / PO Vendor / DO | **23001** |
| 5.5 | hapus Job Sheet completed dengan semua dokumen (SQL / Eloquent) | **23001** |
| 5.6 | hapus hulu (quotation, akun customer) | **23001** — tidak ada dokumen terhapus |
| 5.7 | hapus Job Sheet pending tanpa dokumen | diizinkan |
| 5.8 | insert/update invoice, kuitansi, PO Vendor, DO + status | normal |
| 5.9 | nilai Finance invoice | tidak berubah (baris identik) |
| 5.10 | template cetak | tidak disentuh (tidak ada perubahan aplikasi/front-end) |

## 10. Concurrency (migration aktif; koordinasi deterministik via `pg_stat_activity` wait_event `Lock`)
| # | Skenario | Hasil |
|---|---|---|
| C1 | insert invoice ditahan vs DELETE Job Sheet | DELETE menunggu → **23001**; invoice tetap |
| C2a | insert kuitansi ditahan (invoice terkunci) vs DELETE invoice | DELETE menunggu → **23001**; kuitansi tetap |
| C2b | DELETE invoice ditahan vs insert kuitansi | insert menunggu → 23503; tanpa yatim |
| C3a | DELETE Job Sheet ditahan vs request DO nyata | "Job Sheet sudah tidak tersedia." (CP8C, tanpa 500) |
| C3b | pembuatan DO ditahan vs DELETE DPB nyata | DELETE ditolak (dokumen); DO tetap |
| C4a | DELETE Job Sheet ditahan vs request PO Vendor nyata | `firstOrFail` → 404 (ModelNotFoundException), tanpa 500, tanpa PO yatim |
| C4b | pembuatan PO Vendor ditahan vs DELETE DPB nyata | DELETE ditolak; PO Vendor tetap |
| C5a | dua DELETE paralel Job Sheet berinvoice | keduanya 23001; invoice tetap |
| C5b | dua DELETE DPB paralel Job Sheet pending tanpa dokumen | satu terhapus, satu "sudah tidak tersedia" |
Tidak ada 40P01 (deadlock) dan tidak ada exception 500 di seluruh skenario.

## 11. Penyesuaian test harness
- `cascade-audit.php` (CP8A) mengkarakterisasi perilaku CASCADE historis. Ekspektasinya **tidak diubah**; ditambahkan guard yang menolak berjalan bila keempat FK bukan CASCADE (mencegah matriks menyesatkan). Pada baseline sekarang tetap berjalan normal (`all_restored: true`).
- Skenario G `vendor-restrict.php` (CP7B) bersifat informatif (tidak di-assert) dan tetap benar pada baseline CASCADE; tidak diubah.
- Test DB baseline tetap **tanpa** migration 8E (mencerminkan development); harness 8E sendiri menerapkan dan mengembalikannya.

## 12. Regression (hasil aktual)
| Suite | Hasil | Baseline 8D |
|---|---|---|
| Laravel | 393/393 (3.320 asersi; +1 `FinanceRestrictMigrationSqliteTest`) | 392/392 |
| PostgreSQL concurrency / unique / precision / integration | 21/21 · 8/8 · 48/48 · 16/16 | sama |
| Delete race 8B / DO race 8C | 19/19 · 10/10 | sama |
| Vendor RESTRICT migration (test DB) | 19/19 | 19/19 |
| Finance RESTRICT verification 8D | 20/20 | 20/20 |
| Finance RESTRICT migration 8E (baru) | 30/30 | — |
| Cascade audit 8A | all_restored | sama |
| E2E SQLite `prepare-database` | sukses (no-op SQLite) | — |
| Build | lulus | lulus |
| Playwright | **tidak dijalankan**; baseline terakhir 577 lulus, 38 skipped | — |

## 13. Risiko residual
- Migration ini kini **Pending di database development** (31 file, 30 tercatat): `php artisan migrate` tanpa `--path` akan menerapkannya — jangan dijalankan tanpa persetujuan dan runbook (pola CP7D–7F).
- Saat migration: ACCESS EXCLUSIVE pada receipts, invoices, outbound_pos, delivery_orders, job_sheets (singkat; `lock_timeout` 5 s).
- SQLite (PHPUnit/E2E) tetap CASCADE.
- Dokumen anak masih dapat dihapus langsung di DB (CP8A F7, keputusan bisnis); tidak ada index pada `outbound_pos.job_sheet_id` / `delivery_orders.job_sheet_id`.
- Request PO Vendor untuk Job Sheet yang terhapus bersamaan menghasilkan 404 (`firstOrFail`), bukan pesan flash — perilaku yang sudah ada, tidak diubah.
- Rollback mengaktifkan kembali penghapusan berantai dokumen Finance.

## 14–15. Status database
- **Development:** tidak berubah — 30 migration, migration 8E tidak tercatat, inventaris FK read-only identik (9 CASCADE + 2 FK vendor RESTRICT).
- **Produksi:** tidak diakses.
- **Test:** baseline — migration 8E tidak tercatat, 11 FK CASCADE.
