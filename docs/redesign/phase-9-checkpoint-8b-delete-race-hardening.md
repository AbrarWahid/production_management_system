# Fase 9 · Checkpoint 8B — Hardening Race Condition Hapus Quotation & Job Sheet

## 1. Executive summary
`DpbQuotationController::destroy` dan `DpbJobSheetController::destroy` kini memutuskan penghapusan pada baris **terkunci dan terbaru** (`lockForUpdate` dalam transaksi) beserta dokumen turunannya, bukan pada snapshot route-binding. Race CP8A (A3/A4) tertutup dan dibuktikan secara deterministik di PostgreSQL terisolasi: kode lama gagal 13/19 skenario (menghapus quotation approved + PO customer, Job Sheet + PO Vendor/DO/invoice, dan dua DELETE bersamaan sama-sama "berhasil"); kode baru 19/19. Tidak ada perubahan schema, migration, Finance, cetak, UI, atau data development.

## 2. Root cause
Guard membaca `$quotation->status` / `$jobSheet->status` dari model yang dimuat route-model binding di awal request, lalu memanggil `delete()` tanpa transaksi/lock; perubahan yang commit di antara keduanya tidak terlihat, dan CASCADE menghapus dokumen hilir.

## 3. File yang diubah
- `app/Http/Controllers/DpbQuotationController.php` — `destroy()`
- `app/Http/Controllers/DpbJobSheetController.php` — `destroy()`
- Test: `tests/Feature/DeleteRaceGuardTest.php` (17), `tests/Concurrency/pgsql/delete-race.php` + `delete-worker.php` (19 skenario) → `evidence/phase-9/pgsql-delete-race.json`

## 4. Alur sebelum / sesudah
| | Sebelum | Sesudah |
|---|---|---|
| Quotation | cek status model binding → `delete()` | `DB::transaction` → `Quotation::whereKey(id)->lockForUpdate()->first()` → tidak ada → "Quotation sudah tidak tersedia." · status ∉ {pending_customer_approval, rejected} **atau** ada PO customer → "Quotation yang sudah disetujui tidak dapat dihapus." · selain itu `delete()` → commit |
| Job Sheet | cek status model binding → `delete()` | `DB::transaction` → `JobSheet::whereKey(id)->lockForUpdate()->first()` → tidak ada → "Job Sheet sudah tidak tersedia." · status ≠ pending → "Hanya Job Sheet dengan status Pending yang dapat dihapus." · ada PO Vendor / DO / invoice → "Job Sheet yang sudah memiliki PO Vendor, Delivery Order, atau Invoice tidak dapat dihapus." · selain itu `delete()` → commit |
Pesan sukses, redirect, route, dan otorisasi (`EnsureRole:staff_dpb`) tidak berubah; dua pesan baru hanya untuk kondisi yang sebelumnya tidak ditangani.

## 5–7. Lock & guard
Lock: `SELECT … FOR UPDATE` pada satu baris (quotation atau Job Sheet), diambil **sebelum** semua pemeriksaan. Di READ COMMITTED, setelah menunggu lock PostgreSQL mengembalikan versi baris terbaru; pemeriksaan relasi (pernyataan terpisah) melihat semua dokumen yang sudah commit. Guard relasi: quotation → `purchaseOrder()`; Job Sheet → `outboundPo()`, `deliveryOrder()`, `invoice()`.

## 8–9. Matriks & hasil concurrency (PostgreSQL `production_management_test`)
Koordinasi deterministik: koneksi kedua menahan tulisan pesaing **tanpa commit**; DELETE berjalan di proses terpisah; harness menunggu sampai `pg_stat_activity` menunjukkan proses DELETE `wait_event_type = 'Lock'`, lalu commit pesaing (atau melepas gerbang). Tanpa `sleep()` sebagai penentu.
| # | Skenario | Kode baru | Kode lama |
|---|---|---|---|
| A/B | quotation pending / rejected tanpa PO | terhapus | terhapus |
| C | quotation approved | ditolak | ditolak |
| D | quotation pending + PO | ditolak | ditolak |
| E | approval (lock + approved + PO, = CustomerQuotationController) commit saat DELETE menunggu | **ditolak**, quotation & PO tetap | dihapus |
| F | PO diinsert (FK key-share saja) saat DELETE menunggu | **ditolak** | dihapus |
| G | Job Sheet pending tanpa dokumen | terhapus | terhapus |
| H/I | in_progress / completed | ditolak | ditolak |
| J/K/L | pending + PO Vendor / DO / invoice | ditolak (pesan dokumen) | dihapus beserta dokumen |
| M | transisi → in_progress (lock + update) commit saat DELETE menunggu | **ditolak** | dihapus |
| N | PO Vendor (lock + insert + in_progress, = LogistikOutboundPoController) | **ditolak**, PO Vendor tetap | dihapus |
| N2 | DO diinsert tanpa lock Job Sheet (FK key-share) | **menunggu lalu ditolak** | dihapus |
| N3 | invoice diinsert | **ditolak**, invoice tetap | dihapus |
| O | dua DELETE bersamaan (quotation; Job Sheet) | satu "berhasil", satu "sudah tidak tersedia" | dua-duanya "berhasil" |
| P | tidak ada dokumen hilang akibat race | ya | tidak |
Kode lama: 6/19; kode baru: 19/19 (DELETE menunggu 38–78 ms). Laravel `DeleteRaceGuardTest` 17/17 (A–D, G–L, model basi quotation/Job Sheet, baris sudah terhapus, otorisasi ketua DPB / Logistik / customer → 403). Audit CP8A A3/A4 kini ditolak dan dokumen tetap.

## 10. Analisis deadlock
| Jalur | Lock pertama | Lalu |
|---|---|---|
| Approval quotation (customer) | FOR UPDATE quotation | update status, insert PO (key-share quotation — sudah dipegang) |
| DPB buat Job Sheet | FOR UPDATE baris job_sheets milik PO (bila ada) | insert Job Sheet (key-share PO) |
| Logistik PO Vendor | FOR UPDATE Job Sheet | insert PO Vendor, update Job Sheet |
| PPC transisi | FOR UPDATE Job Sheet | update |
| Finance invoice | FOR UPDATE Job Sheet | insert invoice |
| Logistik DO | (tanpa lock Job Sheet) | insert DO (key-share Job Sheet) |
| **Destroy quotation / Job Sheet** | FOR UPDATE baris itu | baca relasi, delete (tanpa anak → cascade kosong) |
Semua jalur mengunci **induk lebih dulu** atau hanya memegang key-share tanpa peningkatan lock sesudahnya, jadi tidak ada inversi urutan maupun pola "key-share lalu upgrade" yang memicu deadlock; destroy hanya memegang satu baris. Tidak ada deadlock pada 19 skenario. **Gap (tidak diperbaiki, di luar scope):** `LogistikDeliveryOrderController::store` tidak mengunci Job Sheet dan memeriksa status dari model route-binding. Bila destroy menang lebih dulu, insert DO menunggu key-share lalu gagal FK (23503 → error 500 untuk pengguna Logistik); **tidak ada data hilang** (dibuktikan N2 untuk urutan sebaliknya). Usulan minimal: `JobSheet::whereKey()->lockForUpdate()` + cek status di transaksi DO store.

## 11. Risiko residual
CASCADE DB (CP8A F1–F5) tetap ada untuk penghapusan langsung di database; gap DO store di atas; urutan sebaliknya (destroy menang, lalu approval) membuat approval menemukan baris terhapus — perilaku controller approval tidak diuji/diubah di checkpoint ini; SQLite (PHPUnit) tidak menguji lock nyata — itu peran harness PostgreSQL.

## 12–13. Status database
Development: tidak berubah (inventaris FK read-only identik; tidak ada skrip yang menulis ke development). Produksi: tidak diakses. Test DB: kembali ke fixture baseline (user/vendor uji dihapus, FK vendor CASCADE).

## 14. Regression
| Suite | Hasil | Baseline |
|---|---|---|
| Laravel | 384/384 (3.288 asersi; +17 DeleteRaceGuardTest; DataProtection 21, LogistikTransition 18, PpcStatusTransition 27, RoleAccessMatrix 13) | 367/367 |
| PostgreSQL concurrency / unique / precision / integration | 21/21 · 8/8 · 48/48 · 16/16 | sama |
| Delete race (baru) | 19/19 (kode lama 6/19) | — |
| Vendor RESTRICT migration (test DB) | 19/19 | 19/19 |
| Cascade audit CP8A | 19 skenario restored; A3/A4 kini ditolak | — |
| Build | lulus | — |
| Playwright | tidak diulang (UI tidak berubah); baseline 577 lulus, 38 skipped | — |
