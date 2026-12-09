# Fase 9 · Checkpoint 8C — Hardening Concurrency Pembuatan Delivery Order

## 1. Executive summary
`LogistikDeliveryOrderController::store` kini memutuskan seluruh kelayakan pada Job Sheet yang **dikunci dan terbaru** di dalam transaksi. Harness PostgreSQL deterministik: kode lama **7/10** — status basi dipakai (C), **error 500 SQLSTATE 23503** saat Job Sheet dihapus lebih dulu (D), dan **dua DO untuk satu Job Sheet** pada dua request bersamaan (F); kode baru **10/10**. Tidak ada perubahan schema, migration, Finance, cetak, UI, workflow, atau data development.

## 2. Root cause
Status dan keberadaan DO diperiksa dari model route-binding di luar transaksi. Di dalam transaksi hanya `deliveryOrder()->lockForUpdate()->exists()` — yang tidak mengunci apa pun bila belum ada DO — sehingga dua request bisa sama-sama membuat DO, dan insert ke Job Sheet yang baru terhapus gagal di FK tanpa ditangani.

## 3. Perubahan kode
Hanya `app/Http/Controllers/LogistikDeliveryOrderController.php::store()`. Test baru: `tests/Feature/DeliveryOrderCreationGuardTest.php` (8), `tests/Concurrency/pgsql/do-race.php` + `do-worker.php` (10 skenario) → `evidence/phase-9/pgsql-do-race.json`.

## 4. Alur sebelum / sesudah
| Sebelum | Sesudah |
|---|---|
| cek status (model binding) → cek DO (model binding) → validasi input → transaksi: cek DO (tanpa baris untuk dikunci) → nomor DO → insert | transaksi: `JobSheet::whereKey(id)->lockForUpdate()->first()` → tidak ada → **"Job Sheet sudah tidak tersedia."** → status ≠ completed → pesan lama → DO sudah ada → pesan lama → validasi input (urutan pemeriksaan lama dipertahankan; kegagalan validasi me-rollback transaksi) → nomor DO (logika lama) → insert dari baris terkunci → commit |
Respons tetap redirect ke `logistik.delivery-orders.index` dengan flash `status`/`error`; validasi tetap redirect dengan error. Pembuatan DO normal, nomor DO, dan status Job Sheet (tetap `completed`) tidak berubah.

## 5–7. Lock, validasi status, Job Sheet tidak tersedia
`SELECT … FOR UPDATE` pada baris Job Sheet sebelum pemeriksaan apa pun; di READ COMMITTED baris terbaru dikembalikan setelah menunggu. Job Sheet yang terhapus setelah route binding → redirect dengan error "Job Sheet sudah tidak tersedia." (bukan 500); terhapus sebelum binding → 404 standar route-model binding (tidak berubah).

## 8. Matriks concurrency (PostgreSQL `production_management_test`; pesaing ditahan tanpa commit sampai `pg_stat_activity` menunjukkan request menunggu lock)
| # | Skenario | Kode baru | Kode lama |
|---|---|---|---|
| A | pembuatan normal | DO terbit, status tetap completed | sama |
| B | Job Sheet hilang sebelum binding | 404 | 404 |
| C | binding melihat in_progress; PPC menyelesaikan sebelum lock | **status terbaru dipakai, DO terbit** | ditolak (status basi) |
| D | DELETE Job Sheet menang (ditahan) | **ditolak terkontrol "Job Sheet sudah tidak tersedia."**, tanpa DO yatim | **500 (23503)** |
| E | pembuatan DO menang (ditahan) → DELETE DPB | DELETE menunggu lalu ditolak; Job Sheet & DO tetap | sama |
| E2 | request DO & DELETE nyata antre pada lock yang sama | DO terbit, DELETE ditolak | sama |
| F | dua request DO bersamaan | **tepat satu DO**, satu "sudah ada" | **dua DO** |
| G | Job Sheet pending | ditolak, status tidak berubah | sama |
| H | input tidak valid | validasi, tanpa data parsial | sama |
| I | tidak ada dokumen hilang | ya | ya |
Laravel `DeliveryOrderCreationGuardTest` 8/8: normal, tidak completed, DO kedua, input tidak valid, urutan cek (status sebelum validasi), model basi in_progress→completed, model basi Job Sheet terhapus, otorisasi DPB/Finance/customer → 403.

## 9. Regression
| Suite | Hasil | Baseline (CP8B) |
|---|---|---|
| Laravel | 392/392 (3.314 asersi; +8 DeliveryOrderCreationGuard; DeleteRaceGuard 17, DataProtection 21, LogistikTransition 18, PpcStatusTransition 27, RoleAccessMatrix 13) | 384/384 |
| PostgreSQL concurrency / unique / precision / integration | 21/21 · 8/8 · 48/48 · 16/16 | sama |
| Delete race CP8B | 19/19 | 19/19 |
| DO race (baru) | 10/10 (kode lama 7/10) | — |
| Vendor RESTRICT migration (test DB) | 19/19 | 19/19 |
| Build | lulus | lulus |
| Playwright | tidak diulang (UI tidak berubah); baseline 577 lulus, 38 skipped | — |

## 10. Analisis deadlock
| Jalur | Lock pertama | Lalu |
|---|---|---|
| Job Sheet destroy (8B) | FOR UPDATE Job Sheet | baca dokumen, delete |
| PO Vendor (Logistik) | FOR UPDATE Job Sheet | insert PO Vendor, update Job Sheet |
| Transisi PPC | FOR UPDATE Job Sheet | update |
| Invoice (Finance) | FOR UPDATE Job Sheet | insert invoice |
| **DO (sekarang)** | **FOR UPDATE Job Sheet** | baca DO, cek/kunci nomor DO, insert DO |
Semua penulis Job Sheet kini mengunci baris Job Sheet terlebih dahulu → tidak ada inversi urutan dan tidak ada pola key-share-lalu-upgrade pada Job Sheet. Lock sekunder `generateDoNumber(true)` mengunci baris DO terbaru (milik Job Sheet lain) **setelah** lock Job Sheet; tidak ada jalur yang mengunci DO lalu Job Sheet, jadi tidak membentuk siklus. Tidak ada deadlock pada 10 skenario.

## 11. Risiko residual
Tidak ada unique constraint `delivery_orders.job_sheet_id` di DB (keunikan dijaga lock aplikasi; DO lama yang mungkin terduplikasi oleh kode sebelumnya tidak diperiksa/diubah); CASCADE DB (CP8A) tetap; SQLite tidak menguji lock nyata (peran harness PostgreSQL); perilaku approval quotation ketika quotation terhapus lebih dulu masih belum diuji (catatan CP8B).

## 12–13. Status database
Development: tidak berubah (inventaris FK read-only identik; tidak ada skrip yang menulis ke development). Produksi: tidak diakses. Test DB: kembali ke fixture baseline (user uji dihapus).
