# Fase 9 · Checkpoint 10C — Hardening Race Pembuatan Quotation DPB & Pencegahan Duplikasi

## 1. Executive summary
`DpbQuotationController::store` kini mengunci Inquiry induk di dalam transaksi sebelum pemeriksaan apa pun. Hasil: Inquiry yang dihapus secara sah setelah route binding → redirect terkontrol "Inquiry sudah tidak tersedia." (bukan 500), dan dua request bersamaan menghasilkan **tepat satu** Quotation. **Duplikasi terbukti nyata pada kode lama:** dua request bersamaan membuat **dua** Quotation untuk satu Inquiry. Bukti: feature test 8/8 (kode lama gagal pada skenario stale-parent dengan FK violation); harness PostgreSQL deterministik 8/8 (kode lama 4/8). Tanpa migration, tanpa unique constraint; development tidak berubah (verifier 16/16).

## 2. Root cause
Inquiry tidak pernah dikunci. Di dalam transaksi hanya `quotation()->lockForUpdate()->exists()` — tidak mengunci apa pun bila belum ada Quotation. Akibatnya (a) insert untuk Inquiry yang baru dihapus gagal FK 23503 → 500; (b) dua request sama-sama melihat "belum ada" lalu sama-sama insert.

## 3. Analisis duplikasi
`quotations` hanya memiliki unique pada `quotation_number`; tidak ada unique pada `inquiry_id`. Pada kode lama, dua request bersamaan dengan nomor berbeda → **2 Quotation** (harness C, kode lama). Dengan kode baru, request kedua menunggu lock Inquiry, lalu membaca ulang dan mendapat "Quotation untuk Inquiry ini sudah dibuat." Perlindungan ini berlaku untuk jalur controller; penulisan langsung ke database tetap tidak dibatasi (unique constraint memerlukan checkpoint schema terpisah). Catatan harness: run pertama kode lama menunjukkan 23505 karena kedua worker menghasilkan `uniqid()` yang sama (artefak uji); `create-worker.php` kini memakai `uniqid('', true)` dan run ulang menunjukkan duplikasi sebenarnya.

## 4–5. Perubahan kode & parent locking
Hanya `DpbQuotationController::store()`:
1. Di dalam transaksi (di dalam `guardTotalOverflow`, tidak berubah): `Inquiry::whereKey($inquiry->getKey())->lockForUpdate()->first()`.
2. `null` → `$missing` → sesudah transaksi: `redirect()->route('dpb.quotations.index')->with('error', 'Inquiry sudah tidak tersedia.')`.
3. Pemeriksaan Quotation yang sudah ada dari Inquiry terkunci; pembuatan melalui `$lockedInquiry->quotation()->create(...)`.
4. Lock dipegang sampai commit. Pemeriksaan `exists()` sebelum transaksi tetap ada sebagai jalan pintas (bukan perlindungan concurrency). Tidak ada `catch` baru; guard 22003 tetap satu-satunya penanganan khusus.
Lock order: sama dengan destroy Inquiry R2 (lock Inquiry dulu) → satu antrean per Inquiry, tanpa inversi; nomor Quotation dikunci sesudah Inquiry (seperti sebelumnya).

## 6. Otorisasi & status (tidak berubah)
Route `POST /dpb/quotations/{inquiry}`, `role:staff_dpb` (ketua DPB, Finance, Logistik, customer → 403; tamu → login). Validasi input, verifikasi produk, total, `DecimalColumnParam`, guard overflow, penomoran, pesan sukses/redirect tidak berubah. **Temuan (tidak diubah):** `store()` tidak pernah memeriksa `feasibility_status` (hanya `index()` yang memfilter Inquiry feasible); menambah aturan status akan mengubah aturan bisnis, jadi dicatat untuk keputusan terpisah.

## 7. Feature tests (`DpbQuotationCreationRaceTest`, 8 test, 30 asersi)
| # | Test | Hasil |
|---|---|---|
| A | pembuatan valid → 1 Quotation `pending_customer_approval`, total 10000.00 | PASS |
| B | Inquiry dihapus sebelum route binding → 404 | PASS |
| C/I | Inquiry dihapus setelah binding (model basi) → 302 `dpb.quotations.index` + "Inquiry sudah tidak tersedia.", 0 Quotation | PASS (kode lama: FK violation) |
| D | karakterisasi: tidak ada aturan status di `store()` (Inquiry `rejected` tetap diterima seperti sebelumnya) | PASS |
| E/F | Quotation sudah ada / pembuatan berulang / model basi → "sudah dibuat", tetap 1 | PASS |
| G | ketua DPB, Finance, Logistik, customer → 403; tamu → login | PASS |
| H | validasi input (produk kosong, nomor kosong, quantity 0) tetap | PASS |
| J | error database tak terkait (QueryException simulasi) tidak disembunyikan | PASS |
Duplikasi bersamaan (F nyata) dibuktikan di harness PostgreSQL (SQLite tidak menguji lock).

## 8. Concurrency deterministik (PostgreSQL test; 7C+8E+9B via migrator, lalu di-rollback)
Gerbang FOR UPDATE pada Inquiry; worker nyata (`create-worker.php` quotation, `guard-worker.php` inquiry/R2) dijalankan berurutan, masing-masing terlihat menunggu lock di `pg_stat_activity`.
| # | Skenario | Lock wait | Hasil | HTTP | Akhir |
|---|---|---|---|---|---|
| A1 | creation antre dulu, R2 delete sesudahnya | keduanya | Quotation dibuat; R2 "Inquiry ini tidak dapat dihapus…" | 302 → `/dpb/quotations` | Inquiry + 1 Quotation |
| A2 | transaksi creation ditahan, R2 nyata | R2 menunggu | R2 ditolak | — | 1 Quotation |
| B1 | R2 antre dulu, creation sesudahnya | keduanya | Inquiry dihapus; creation "Inquiry sudah tidak tersedia." | 302 → `/dpb/quotations` | 0 Quotation |
| B2 | delete ditahan, creation nyata | creation menunggu | "Inquiry sudah tidak tersedia." | 302 | 0 Quotation |
| C | dua creation bersamaan | keduanya | satu dibuat, satu "Quotation untuk Inquiry ini sudah dibuat." | 302 / 302 | **tepat 1** |
Tanpa SQLSTATE, tanpa 40P01, tanpa 500, 0 Quotation yatim; cleanup ke baseline (11 CASCADE). **Kode lama 4/8:** B1/B2 → `exception_500 QueryException 23503`; C → **2 Quotation**.

## 9. Regression
| Suite | Hasil |
|---|---|
| `DpbQuotationCreationRaceTest` (baru) | 8/8 |
| Quotation creation race PostgreSQL (baru) | 8/8 (kode lama 4/8) |
| Laravel | 412/412 (3.403 asersi; termasuk `InvoiceSecurityTest` 94 yang memakai `dpb.quotations.store`) |
| PostgreSQL concurrency / precision / integration | 21/21 · 48/48 · 16/16 |
| Delete race 8B / DO race 8C / approval race 10B | 19/19 · 10/10 · 8/8 |
| Upstream RESTRICT 9A / Migration 9B | 29/29 · 36/36 (2B dan 4B kini respons terkontrol; 1B/3B/5B masih 500) |
| Build | lulus |
| Playwright | tidak dijalankan |

## 10. Verifikasi development
`tests/Preflight/upstream-restrict-dev-verify.php` (read-only): 16/16 — 11 FK RESTRICT, 32 migration, 0 pending, data identik. Tidak ada request yang menulis ke development.

## 11. Risiko residual
Tanpa unique constraint `quotations.inquiry_id`, penulisan langsung ke DB (di luar controller) masih dapat membuat duplikat; `store()` tidak memeriksa `feasibility_status` (perilaku lama, perlu keputusan bisnis); `update()` Quotation tidak termasuk cakupan ini.

## 12. Tiga creation race defect yang masih terbuka
`InquiryController::store` (1B), `DpbInquiryController::updateFeasibility` (3B), `DpbJobSheetController::store` (5B) — masih 500 (23503) bila induk dihapus lebih dulu; Job Sheet juga berpotensi ganda (pola sama dengan kode lama di sini).

## 13. Status
Development: tidak berubah. Produksi: tidak diakses.
