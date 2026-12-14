# Fase 9 · Checkpoint 10B — Hardening Race Approval Quotation Customer

## 1. Executive summary
`CustomerQuotationController::updateStatus` kini menangani Quotation yang dihapus secara sah setelah route binding: re-read terkunci yang mengembalikan `null` menghasilkan redirect terkontrol "Penawaran sudah tidak tersedia." alih-alih HTTP 500. Seluruh aturan approval, otorisasi, validasi, dan proteksi duplikasi PO tidak berubah. Bukti: feature test 10/10 (kode lama gagal tepat pada `Attempt to read property "status" on null`); harness PostgreSQL deterministik 8/8 (kode lama 5/8 — B1, B2, dan "tanpa 500" gagal). Tanpa migration; development tidak berubah (verifier 16/16).

## 2. Root cause
Di dalam transaksi, `Quotation::where('id', …)->lockForUpdate()->first()` menunggu DELETE yang memegang lock; setelah DELETE commit, re-read mengembalikan `null` dan baris berikutnya mengakses `$lockedQuotation->status` → ErrorException → 500.

## 3. File
| File | Perubahan |
|---|---|
| `app/Http/Controllers/CustomerQuotationController.php` | `updateStatus()` saja: cabang `null` di dalam transaksi + redirect terkontrol |
| `tests/Feature/CustomerQuotationApprovalRaceTest.php` | baru, 10 test |
| `tests/Concurrency/pgsql/approval-race.php` | baru, harness deterministik |
| `tests/Concurrency/pgsql/create-worker.php` | **diperlukan untuk pengujian:** juga melaporkan HTTP status & lokasi redirect (kompatibel; keluaran `result` tidak berubah) |
| `docs/…/evidence/phase-9/pgsql-approval-race.json` | evidence |

## 4. Perubahan kode
Di dalam transaksi, sesudah `lockForUpdate()->first()` dan **sebelum** akses properti apa pun: `if (! $lockedQuotation) { $missing = true; return; }`. Sesudah transaksi: `$missing` → `redirect()->route('quotations.index')->with('error', 'Penawaran sudah tidak tersedia.')`. Lock tetap dipegang sampai transaksi selesai; tidak ada `catch` exception database (error lain tetap terlihat).

## 5. Otorisasi & status (tidak berubah)
Route `POST /quotations/{quotation}/status` (auth + role customer). Cek pemilik (403) dan status `pending_customer_approval` sebelum validasi tetap; aturan validasi (termasuk `po_number` unik) tetap; di dalam transaksi pemeriksaan status + keberadaan PO dari baris terkunci tetap ("Penawaran ini sudah diproses sebelumnya."); update status, upload dokumen, dan pembuatan PO tetap; pesan sukses/redirect tetap.

## 6. Feature tests (SQLite, 10/10, 46 asersi)
| # | Test | Hasil |
|---|---|---|
| A | approval valid → `approved` + tepat 1 PO, pesan & redirect lama | PASS |
| A2 | penolakan valid tetap sama | PASS |
| B | Quotation sudah dihapus sebelum request → 404 (route binding) | PASS |
| C/H/I | model basi, Quotation dihapus setelah binding → 302 ke `quotations.index` + "Penawaran sudah tidak tersedia.", data identik, tanpa PO, tanpa 500 | PASS (kode lama: ErrorException) |
| C2 | model basi `pending`, baris terkunci sudah `approved` + PO → "sudah diproses sebelumnya", PO tetap satu | PASS |
| D | Quotation milik customer lain → 403 | PASS |
| E | status approved/rejected → pesan lama, tanpa perubahan | PASS |
| F | approval berulang → tanpa PO kedua | PASS |
| G | PO sudah ada walau status masih pending → ditolak, tanpa perubahan | PASS |
| — | validasi (`po_number` wajib/unik, `rejection_reason`) tetap | PASS |

## 7. Concurrency deterministik (PostgreSQL test; 7C+8E+9B diterapkan via migrator agar sama dengan development, lalu di-rollback)
Koordinasi: koneksi gerbang memegang FOR UPDATE pada Quotation; worker nyata dijalankan satu per satu dan masing-masing **terlihat menunggu lock** di `pg_stat_activity` sebelum langkah berikutnya; PostgreSQL memberikan lock baris sesuai urutan antre.
| # | Skenario | Lock wait | Hasil | HTTP | Data akhir |
|---|---|---|---|---|---|
| A1 | approval antre dulu, delete (8B) sesudahnya | keduanya menunggu | approval disetujui; delete "Quotation yang sudah disetujui tidak dapat dihapus." | 302 → `/purchase-orders` | approved, 1 PO |
| A2 | transaksi approval (lock + approved + PO) ditahan, delete nyata | delete menunggu | delete ditolak | — | approved, 1 PO |
| B1 | delete antre dulu, approval sesudahnya | keduanya menunggu | delete sah; approval "Penawaran sudah tidak tersedia." | 302 → `/quotations` | Quotation hilang, 0 PO |
| B2 | delete ditahan, approval nyata | approval menunggu | "Penawaran sudah tidak tersedia." | 302 | 0 PO |
| C | dua approval bersamaan | keduanya menunggu | satu disetujui, satu "sudah diproses sebelumnya" | 302 / 302 | tepat 1 PO |
Tanpa SQLSTATE, tanpa 40P01, tanpa exception 500, 0 PO yatim; cleanup ke baseline test (11 CASCADE). Kode lama: B1/B2 → `exception_500: ErrorException Attempt to read property "status" on null` (5/8).

## 8. Regression
| Suite | Hasil |
|---|---|
| `CustomerQuotationApprovalRaceTest` (baru) | 10/10 |
| Approval race PostgreSQL (baru) | 8/8 (kode lama 5/8) |
| Laravel | 404/404 (3.373 asersi; +10) |
| PostgreSQL concurrency | 21/21 |
| Delete race 8B / DO race 8C | 19/19 · 10/10 |
| Upstream RESTRICT 9A | 29/29 |
| Migration 9B | 36/36 (4B kini "Penawaran sudah tidak tersedia."; 1B/2B/3B/5B masih 500) |
| Build | lulus |
| Playwright | tidak dijalankan |

## 9. Verifikasi development
`tests/Preflight/upstream-restrict-dev-verify.php` (read-only): 16/16 — 11 FK RESTRICT, 32 migration, 0 pending, data identik. Tidak ada request yang menulis ke development.

## 10. Risiko residual
`po_number` divalidasi unik di luar transaksi: dua approval berbeda dengan nomor sama bersamaan dapat berakhir 23505 → 500 (sengaja tidak ditangkap; risiko terpisah). Berkas dokumen PO disimpan di dalam transaksi (berkas yatim bila transaksi gagal). Pengecekan pemilik/status awal tetap memakai model binding (aman: `inquiry_id` tidak berubah dan status dicek ulang dari baris terkunci).

## 11. Empat race defect yang masih terbuka
`InquiryController::store` (1B), `DpbQuotationController::store` (2B), `DpbInquiryController::updateFeasibility` (3B), `DpbJobSheetController::store` (5B) — masih 500 (23503) bila induk dihapus lebih dulu; tanpa data yatim.

## 12. Status
Development: tidak berubah. Produksi: tidak diakses.
