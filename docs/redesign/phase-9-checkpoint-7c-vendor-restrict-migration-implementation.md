# Fase 9 · Checkpoint 7C — Implementasi Migration RESTRICT FK Vendor (PostgreSQL test saja)

## 1. File
- `database/migrations/2026_12_09_000000_restrict_vendor_foreign_keys_on_delete.php` (baru)
- `tests/Concurrency/pgsql/vendor-restrict-migration.php` (harness 19 pemeriksaan, migrator Laravel asli) → `evidence/phase-9/pgsql-vendor-restrict-migration.json`
- `tests/Feature/VendorRestrictMigrationSqliteTest.php` (perilaku SQLite)
Tidak ada perubahan controller, model, route, UI, workflow, Finance, cetak, index, unique, FK lain, atau migration historis.

## 2. up() / down()
Per tabel (`outbound_pos`, `vendor_quotations`), di dalam transaksi migration Laravel:
1. `SET LOCAL lock_timeout = '5s'` (sekali per transaksi).
2. Cek definisi saat ini tepat `FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE <from>`, NOT DEFERRABLE, validated; bila tidak → `RuntimeException`, tanpa perubahan.
3. `ALTER TABLE <t> DROP CONSTRAINT <name>, ADD CONSTRAINT <name> FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE <to>` (tanpa `DROP … CASCADE`).
`up()` = CASCADE → RESTRICT; `down()` = RESTRICT → CASCADE. Nama, kolom, ON UPDATE NO ACTION, MATCH SIMPLE, NOT DEFERRABLE dipertahankan. Atomicity dijamin transaksi PostgreSQL (`$withinTransaction` default); migration menolak berjalan bila `DB::transactionLevel() === 0`.

## 3. Guard driver
`pgsql` → DDL; `sqlite` → no-op eksplisit (migration tercatat, FK SQLite tetap CASCADE dari migration pembuatnya — dibuktikan `VendorRestrictMigrationSqliteTest` via `PRAGMA foreign_key_list`); driver lain → `RuntimeException` (tidak pernah tercatat berhasil tanpa perubahan).

## 4–9. Hasil di `production_management_test` (19/19)
| # | Pemeriksaan | Hasil |
|---|---|---|
| — | Baseline: belum tercatat, CASCADE/CASCADE | PASS |
| A | `migrate --path=…` → tercatat, RESTRICT/RESTRICT; atribut lain identik | PASS |
| B | Vendor tanpa relasi terhapus | PASS |
| C/D/E | Vendor dengan VQ / PO / keduanya ditolak | PASS — **23001** |
| F | PO selesai & dibayar: SQL dan `Vendor::delete()` ditolak (23001); baris PO identik | PASS |
| G | Job Sheet, DO, invoice, kuitansi & seluruh data identik (md5 7 tabel) | PASS |
| I | `migrate:rollback` → tidak tercatat, definisi `==` baseline | PASS |
| J | Reapply → RESTRICT | PASS |
| K | Constraint kedua tidak sesuai (di-rename sementara): migration gagal setelah ALTER pertama dieksekusi; tidak tercatat; `outbound_pos` tetap CASCADE | PASS |
| L | Transaksi lain menahan lock `vendor_quotations`: gagal **55P03** setelah 5,03 s; tidak tercatat; tidak ada perubahan parsial | PASS |
| M | migrate / rollback / gagal tidak mengubah data | PASS |
| — | Cleanup: tidak tercatat, CASCADE/CASCADE (baseline) | PASS |
Bila skrip terhenti, `register_shutdown_function` me-rollback migration dan memulihkan rename K.

## 10. Regression
| Suite | Hasil |
|---|---|
| Laravel | 367/367 (3.235 asersi; +1 `VendorRestrictMigrationSqliteTest`; LogistikTransition 18, PpcStatusTransition 27, DataProtection 21, RoleAccessMatrix 13, DocumentUniqueness 4) |
| PostgreSQL concurrency / unique / precision / integration | 21/21 · 8/8 · 48/48 · 16/16 |
| Harness CP7B (`vendor-restrict.php`) | 11 kasus matriks berjalan pada baseline CASCADE |
| E2E SQLite `prepare-database` | migrate:fresh sukses (no-op SQLite) |
| Playwright penuh | tidak diulang (hanya migration + test); baseline terakhir 577 lulus, 38 skipped — tidak diklaim ulang |

## 11. Risiko residual
- Migration kini **Pending** di database pengembangan: `php artisan migrate` di sana akan menerapkannya — jangan dijalankan tanpa persetujuan/runbook.
- Selama migration: ACCESS EXCLUSIVE pada `outbound_pos`, `vendor_quotations`, `vendors` (singkat; `lock_timeout` 5 s).
- SQLite tetap CASCADE → perilaku hapus vendor di PHPUnit/E2E berbeda dari PostgreSQL; perlindungan hanya diuji di harness PostgreSQL.
- CASCADE lain tetap; belum ada index `vendor_id`; hasil test bukan bukti aman di produksi.

## 12–13. Status database
- **Pengembangan (`production_management`)**: tidak disentuh — 29 migration, migration 7C tidak tercatat, kedua FK CASCADE.
- **Produksi**: tidak diakses.
- **Test (`production_management_test`)**: dikembalikan ke baseline — migration 7C tidak tercatat, kedua FK CASCADE.
