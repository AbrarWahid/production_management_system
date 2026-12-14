# Fase 9 · Checkpoint 10A — Penutupan Verifikasi 9E & Desain Hardening Race Pembuatan Dokumen

Tidak ada migration, rollback, perubahan schema/data development, atau perubahan controller/model/route.

## 1. Executive summary
- **False failure 9E ditutup:** pemeriksaan "sequence identik" di skrip 9E terlalu umum. Skrip verifikasi read-only baru `tests/Preflight/upstream-restrict-dev-verify.php` membandingkan development dengan snapshot sebelum migration (commit `2995e61`) dan lulus **16/16**. `migrations_id_seq` 38 → 39 = id baris 9B (batch 7); 14 sequence lain identik. Evidence lama (`dev-upstream-restrict-apply.json`, 35/36) **tidak diubah**; evidence baru `dev-upstream-restrict-postverify.json`.
- **Development sehat:** 32 migration, 0 pending, 11 FK RESTRICT, 38 index & 139 constraint sesuai, 0 orphan, data 19 tabel identik.
- **Lima race 500** diaudit dan dirancang perbaikannya; dua temuan tambahan (potensi Quotation / Job Sheet ganda) dicatat untuk diuji di checkpoint implementasi.

## 2. False failure 9E
Skrip 9E membandingkan seluruh 15 sequence secara utuh. Migration 9B menambah tepat satu baris `migrations` (id 39), sehingga `migrations_id_seq` naik 38 → 39 — akibat langsung perubahan yang diizinkan, bukan perubahan data bisnis.

## 3. Perubahan verifier
- `upstream-restrict-dev-apply.php`: pemeriksaan sequence diganti aturan presisi — 14 sequence non-`migrations` identik; `migrations_id_seq` = sebelum + 1 = id baris 9B. Tidak dijalankan ulang (skrip itu juga akan berhenti di prasyarat karena 9B sudah diterapkan).
- Jalur verifikasi dipisahkan: `upstream-restrict-dev-verify.php` hanya membaca (transaksi `READ ONLY`, di-rollback), menolak selain `production_management` + APP_ENV=local, dapat dijalankan berulang.

## 4. Hasil verifikasi read-only (16/16)
| Pemeriksaan | Hasil |
|---|---|
| environment local, `production_management` | PASS |
| 32 migration tercatat, 0 pending, tidak ada tanpa file | PASS |
| 9B tercatat tepat satu kali, batch 7 | PASS |
| repository = sebelum + hanya `…9B#7` | PASS |
| 11 FK RESTRICT; lima FK hulu = definisi sebelum dengan CASCADE → RESTRICT | PASS |
| ON UPDATE NO ACTION, MATCH SIMPLE, NOT DEFERRABLE, validated (11); kolom FK NOT NULL | PASS |
| seluruh constraint lain identik (termasuk unique 5B, enam FK RESTRICT lama); unique 5B ada | PASS |
| index identik (38); 0 orphan | PASS |
| data 19 tabel non-`migrations` identik; `migrations` tepat +1 baris | PASS |
| 14 sequence identik; `migrations_id_seq` = 38 + 1 = id 9B (39) | PASS |

## 5. Inventaris lima race defect (reproduksi ulang di test DB: CP9B harness 36/36, kelima 500 masih terjadi)
| # | Endpoint · route · otorisasi | Induk → anak | Transaksi & lock saat ini | Race (induk dihapus lebih dulu) | Sekarang | Seharusnya |
|---|---|---|---|---|---|---|
| 1 | `InquiryController::store` · `POST /inquiries` · role customer | users → inquiries | transaksi hanya untuk insert; tidak mengunci baris user | akun dihapus (R4, sesi lain) → insert 23503 | 500 | respons terkontrol: sesi diakhiri, ke login dengan pesan "Akun sudah tidak tersedia." |
| 2 | `DpbQuotationController::store` · `POST /dpb/quotations/{inquiry}` · staff DPB | inquiries → quotations (1:1) | cek `quotation()->exists()` di luar; di dalam transaksi `quotation()->lockForUpdate()->exists()` (tidak mengunci apa pun bila belum ada); inquiry tidak dikunci | Inquiry dihapus (R2) → insert 23503 (guard 22003 me-rethrow) | 500 | redirect index + "Inquiry sudah tidak tersedia." |
| 3 | `DpbInquiryController::updateFeasibility` · `PATCH /dpb/inquiries/{inquiry}/feasibility` · staff DPB | inquiries → vendor_quotations | **tanpa transaksi**; `update()` model basi (0 baris bila terhapus) lalu `firstOrCreate` VQ | Inquiry dihapus → VQ insert 23503 | 500 | redirect index + "Inquiry sudah tidak tersedia."; tanpa update/insert parsial |
| 4 | `CustomerQuotationController::updateStatus` · `POST /quotations/{quotation}/status` · role customer + pemilik | quotations → purchase_orders (1:1) | otorisasi & cek status dari model basi di luar; di dalam transaksi `lockForUpdate()->first()` — hasil null tidak ditangani | Quotation dihapus (8B) → `null->status` (ErrorException) | 500 | redirect `quotations.index` + "Penawaran sudah tidak tersedia." |
| 5 | `DpbJobSheetController::store` · `POST /dpb/job-sheets/{purchase_order}` · staff DPB | purchase_orders → job_sheets (1:1) | cek `jobSheet()->exists()` di luar; di dalam `jobSheet()->lockForUpdate()->exists()` (tidak mengunci bila belum ada); PO tidak dikunci | PO dihapus (SQL; tidak ada endpoint) → insert 23503 | 500 | redirect index + "Purchase Order sudah tidak tersedia." |
Dampak data: tidak ada yatim/kehilangan data di kelima kasus (FK menolak insert). **Temuan tambahan (belum diuji):** #2 dan #5 memakai pola yang di CP8C terbukti menghasilkan anak ganda (tidak ada unique pada `quotations.inquiry_id` / `job_sheets.po_id`); dua request bersamaan kemungkinan membuat Quotation / Job Sheet ganda. #4: `po_number` divalidasi unik di luar transaksi; dua approval berbeda dengan nomor sama dapat berakhir 23505 → 500 (risiko terpisah, bukan cakupan race induk).

## 6. Desain locking & lock order
Pola CP8B/8C: di dalam satu transaksi, ambil ulang induk `Model::whereKey(id)->lock…()->first()` **sebelum** pemeriksaan apa pun; induk hilang → hasil `missing`; pemeriksaan status/anak dari baris terkunci; insert anak dari baris terkunci; validasi input tetap seperti sekarang (urutan dipertahankan).
| # | Lock induk | Alasan |
|---|---|---|
| 1 | `User` `sharedLock()` (FOR SHARE) | banyak Inquiry per akun: share tidak saling memblokir; tetap bentrok dengan R4 (FOR UPDATE); tidak ada jalur yang menaikkan share user ke update dalam transaksi yang sama |
| 2 | `Inquiry` `lockForUpdate()` | relasi 1:1 — sekaligus menyerialkan pembuatan ganda; urutan sama dengan R2 |
| 3 | `Inquiry` `lockForUpdate()`, lalu `Vendor::firstOrCreate`, lalu VQ | update inquiry + insert VQ atomik; urutan inquiry → vendor; tidak ada jalur vendor → inquiry |
| 4 | `Quotation` `lockForUpdate()` (sudah ada) + tangani null; otorisasi pemilik dicek ulang dari baris terkunci | sama dengan 8B destroy |
| 5 | `PurchaseOrder` `lockForUpdate()` | 1:1; menyerialkan pembuatan ganda; tidak ada jalur yang mengunci Job Sheet lalu PO |
Lock order terhadap endpoint hapus: R4 (user), R2 (inquiry), 8B quotation & job sheet destroy semuanya mengunci baris yang dihapus lebih dulu, lalu memeriksa anak; pembuat yang diperbaiki mengunci induk yang sama lebih dulu → satu sumber antrean per induk, tanpa inversi. Tidak ada transaksi yang memegang lock anak lalu meminta induk.

## 7. Desain respons error
| Kondisi | Respons |
|---|---|
| Induk sudah dihapus | redirect ke index modul + flash `error` "<Dokumen> sudah tidak tersedia." (pola 8B/8C); #1: logout + ke login |
| Induk berubah status / tidak lagi memenuhi syarat | pesan yang sudah ada (mis. "Penawaran ini sudah diproses sebelumnya.") |
| Anak sudah dibuat | pesan yang sudah ada ("… sudah dibuat.") |
| Pembaruan bersamaan | diserialkan oleh lock; yang kedua melihat keadaan terbaru |
| FK conflict tak terduga (setelah lock seharusnya tidak terjadi), 23505, error DB lain | **tidak ditangkap** — tetap terlihat sebagai error (tidak diubah menjadi validasi) |
| Validasi input | tetap seperti sekarang (redirect back + errors / 422) |

## 8. Desain pengujian concurrency deterministik (per checkpoint)
- PostgreSQL `production_management_test`, baseline 11 CASCADE + migration 7C/8E/9B diterapkan via migrator lalu di-rollback (pola harness 9B), sehingga sama dengan development.
- Worker nyata: `create-worker.php` (pembuat), `guard-worker.php` / `delete-worker.php` (hapus); koneksi kedua memegang tulisan pertama tanpa commit; harness menunggu `pg_stat_activity.wait_event_type = 'Lock'` untuk `application_name` worker sebelum commit/rollback — tanpa `sleep` sebagai penentu.
- Urutan A (anak dulu): hapus menunggu → ditolak pesan aplikasi; anak tetap. Urutan B (induk dulu): pembuat menunggu → respons terkontrol; tanpa anak yatim; tanpa 500.
- Tambahan #2 & #5: dua pembuat bersamaan → tepat satu anak, satu "sudah dibuat".
- Laravel feature (SQLite): model basi (induk berubah status / sudah dihapus), respons, otorisasi; tidak ada perubahan perilaku normal.

## 9. Urutan checkpoint implementasi (direvisi berdasarkan risiko & ukuran perubahan)
| Checkpoint | Endpoint | Alasan urutan |
|---|---|---|
| 10B | `CustomerQuotationController::updateStatus` | perubahan terkecil (lock sudah ada, tambah penanganan null + cek ulang dari baris terkunci); menyangkut PO customer (dokumen bisnis) |
| 10C | `DpbQuotationController::store` | lock induk + kemungkinan Quotation ganda |
| 10D | `DpbJobSheetController::store` | lock induk + kemungkinan Job Sheet ganda |
| 10E | `DpbInquiryController::updateFeasibility` | perubahan terbesar (belum bertransaksi); menyentuh vendor |
| 10F | `InquiryController::store` | peluang terendah (akun sendiri dihapus dari sesi lain); keputusan respons logout perlu disetujui |
Setiap checkpoint: satu endpoint, Laravel feature test + harness PostgreSQL kedua urutan, regression penuh, tanpa migration.

## 10. Risiko residual
Kelima 500 tetap ada sampai 10B–10F; potensi anak ganda (#2, #5) belum diuji; 23505 `po_number` pada approval bersamaan; file unggahan approval disimpan di dalam transaksi (berkas yatim bila rollback); SQLite tidak menguji lock; development (11 RESTRICT) ≠ test DB baseline (CASCADE).

## 11–12. Status
Development: tidak berubah (hanya query read-only). Produksi: tidak diakses.

## 13. Regression (hasil aktual)
| Suite | Hasil |
|---|---|
| Verifikasi pascamigrasi development (baru, read-only) | 16/16 (dijalankan dua kali) |
| Laravel | 394/394 (3.327 asersi) |
| Migration 9B (test DB; mereproduksi kelima 500) | 36/36 |
| Upstream RESTRICT 9A (termasuk harness concurrency 21/21, delete race, DO race, precision, integration di dalamnya) | 29/29 |
| Delete race 8B / DO race 8C | 19/19 · 10/10 |
| Playwright / build | tidak dijalankan (tidak ada perubahan aplikasi/front-end) |
