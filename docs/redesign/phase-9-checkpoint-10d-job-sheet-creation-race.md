# Fase 9 · Checkpoint 10D — Hardening Race Pembuatan Job Sheet & Pencegahan Duplikasi

## 1. Executive summary
`DpbJobSheetController::store` kini mengunci Purchase Order (PO) customer induk di dalam transaksi sebelum pemeriksaan apa pun. PO yang terhapus setelah route binding → redirect terkontrol "Purchase Order sudah tidak tersedia." (bukan 500), dan dua request bersamaan menghasilkan **tepat satu** Job Sheet. **Duplikasi terbukti nyata pada kode lama:** dua request bersamaan membuat **dua** Job Sheet untuk satu PO. Bukti: feature test 9/9 (kode lama gagal pada skenario stale-parent dengan FK violation); harness PostgreSQL deterministik 8/8 (kode lama 4/8). Tanpa migration, tanpa unique constraint; development tidak berubah (verifier 16/16).

## 2. Root cause
PO tidak pernah dikunci. Di dalam transaksi hanya `jobSheet()->lockForUpdate()->exists()` — tidak mengunci apa pun bila belum ada Job Sheet. Akibatnya (a) insert untuk PO yang baru dihapus gagal FK 23503 → 500; (b) dua request sama-sama melihat "belum ada" lalu sama-sama insert.

## 3. Bukti duplicate risk (kode lama, PostgreSQL test)
`job_sheets` hanya memiliki unique pada `job_sheet_number`; tidak ada unique pada `po_id`. Harness C dengan kode lama: kedua request "Job Sheet berhasil diregistrasi." → **2 Job Sheet** untuk satu PO. Kode baru: satu dibuat, request kedua menunggu lock PO lalu "Job Sheet untuk Purchase Order ini sudah dibuat." → tepat 1. Tidak ada duplikat yang dibuat di development.

## 4–5. Perubahan kode & parent locking
Hanya `DpbJobSheetController::store()`:
1. Di dalam transaksi: `PurchaseOrder::whereKey($purchaseOrder->getKey())->lockForUpdate()->first()`.
2. `null` → `$missing` → sesudah transaksi: `redirect()->route('dpb.job-sheets.index')->with('error', 'Purchase Order sudah tidak tersedia.')`.
3. Pemeriksaan Job Sheet yang sudah ada dari PO terkunci; `execution_type` dan penomoran diturunkan dari Inquiry milik PO terkunci (sebelumnya dimuat dari model binding sebelum transaksi; nilainya sama karena Quotation/Inquiry tidak dapat dihapus selama PO ada — RESTRICT 9B + guard 8B/R2).
4. Pembuatan melalui `$lockedPo->jobSheet()->create(...)`; lock dipegang sampai commit.
5. Pemeriksaan `exists()` sebelum transaksi tetap ada sebagai jalan pintas (bukan perlindungan concurrency). Tidak ada `catch` exception database.
Lock order: PO → nomor Job Sheet (seperti sebelumnya). Tidak ada endpoint hapus PO; hapus Quotation (8B) mengunci Quotation dan menolak bila PO ada; hapus Job Sheet (8B) mengunci Job Sheet (anak) saja. PPC & Logistik mengunci Job Sheet, bukan PO → tidak ada inversi.

## 6. Otorisasi & status (tidak berubah)
Route `POST /dpb/job-sheets/{purchase_order}`, `role:staff_dpb` (ketua DPB, PPC, Logistik, Finance, customer → 403; tamu → login). Validasi (`job_sheet_number`, `pic`, `delivery_date`, `details`), penomoran, status awal `pending`, pesan sukses/redirect tidak berubah. Audit: `purchase_orders` **tidak memiliki kolom status**; satu-satunya syarat kelayakan adalah "belum ada Job Sheet" (`index()` memakai `doesntHave('jobSheet')`). Tidak ada aturan baru.

## 7. Feature tests (`DpbJobSheetCreationRaceTest`, 9 test, 39 asersi)
| # | Test | Hasil |
|---|---|---|
| A/K | pembuatan valid (inhouse & outhouse) → 1 Job Sheet `pending`, `execution_type` dari Inquiry, nomor/PIC/detail tersimpan | PASS |
| B | PO dihapus sebelum route binding → 404, 0 Job Sheet | PASS |
| C/I | PO dihapus setelah binding (model basi) → 302 `dpb.job-sheets.index` + "Purchase Order sudah tidak tersedia.", 0 Job Sheet | PASS (kode lama: FK violation) |
| D | karakterisasi: PO tanpa kolom status; tidak ada aturan baru | PASS |
| E/F | Job Sheet sudah ada / berulang / model basi → "sudah dibuat", tetap 1 (nomor pertama) | PASS |
| G | ketua DPB, PPC, Logistik, Finance, customer → 403; tamu → login; 0 Job Sheet | PASS |
| H | validasi input tetap | PASS |
| J | error database tak terkait (QueryException simulasi) tidak disembunyikan | PASS |
| L | Job Sheet hasil pembuatan tetap dapat ditransisikan PPC `pending → in_progress`; tidak ada DO/PO Vendor/invoice yang dibuat | PASS |

## 8. Concurrency deterministik (PostgreSQL test; 7C+8E+9B via migrator, lalu di-rollback)
Tidak ada endpoint hapus PO; penghapusan induk disimulasikan dengan `DELETE FROM purchase_orders` di proses terpisah (jalur level database, bukan workflow aplikasi). Gerbang FOR UPDATE pada PO; worker dijalankan berurutan, masing-masing terlihat menunggu lock di `pg_stat_activity`.
| # | Skenario | Lock wait | Hasil | HTTP | Akhir |
|---|---|---|---|---|---|
| A1 | creation antre dulu, DELETE PO sesudahnya | keduanya | Job Sheet dibuat; DELETE **23001** (RESTRICT) | 302 → `/dpb/job-sheets` | PO + 1 Job Sheet |
| A2 | transaksi creation ditahan, DELETE PO | DELETE menunggu | 23001 | — | 1 Job Sheet |
| B1 | DELETE PO antre dulu, creation sesudahnya | keduanya | DELETE berhasil; creation "Purchase Order sudah tidak tersedia." | 302 → `/dpb/job-sheets` | 0 Job Sheet |
| B2 | DELETE ditahan, creation nyata | creation menunggu | "Purchase Order sudah tidak tersedia." | 302 | 0 Job Sheet |
| C | dua creation bersamaan | keduanya | satu dibuat, satu "sudah dibuat" | 302 / 302 | **tepat 1** |
Tanpa 40P01, tanpa 500, 0 Job Sheet yatim; cleanup ke baseline (11 CASCADE). **Kode lama 4/8:** B1/B2 → `exception_500 QueryException 23503`; C → **2 Job Sheet**.

## 9. Regression
| Suite | Hasil |
|---|---|
| `DpbJobSheetCreationRaceTest` (baru) | 9/9 |
| Job sheet creation race PostgreSQL (baru) | 8/8 (kode lama 4/8) |
| Laravel | 421/421 (3.442 asersi; termasuk PPC 27, Logistik 18, DeleteRaceGuard 17) |
| PostgreSQL concurrency / precision / integration | 21/21 · 48/48 · 16/16 |
| Delete race 8B / DO race 8C / approval 10B / quotation 10C | 19/19 · 10/10 · 8/8 · 8/8 |
| Upstream RESTRICT 9A / Migration 9B | 29/29 · 36/36 (2B, 4B, 5B kini respons terkontrol; 1B/3B masih 500) |
| Build | lulus |
| Playwright | tidak dijalankan |

## 10. Verifikasi development
`tests/Preflight/upstream-restrict-dev-verify.php` (read-only): 16/16 — 11 FK RESTRICT, 32 migration, 0 pending, data identik. Tidak ada request yang menulis ke development.

## 11. Risiko residual
Tanpa unique constraint `job_sheets.po_id`, penulisan langsung ke DB atau jalur lain yang tidak mengunci PO masih dapat membuat duplikat (perlu checkpoint schema terpisah); tidak ada endpoint hapus PO (penghapusan hanya lewat DB, kini ditolak 23001 bila Job Sheet ada); `update()` Job Sheet tidak termasuk cakupan ini.

## 12. Dua race defect yang masih terbuka
`InquiryController::store` (1B) dan `DpbInquiryController::updateFeasibility` (3B) — masih 500 (23503) bila induk dihapus lebih dulu; tanpa data yatim.

## 13. Status
Development: tidak berubah. Produksi: tidak diakses.
