# Fase 9 · Checkpoint 8A — Audit Integritas Referensial & Risiko CASCADE (AUDIT-ONLY)

Tidak ada migration, FK, schema, kode aplikasi, atau data development yang diubah. Skrip: `tests/Preflight/fk-inventory.php` (read-only; evidence `dev-fk-inventory.json`), `tests/Concurrency/pgsql/cascade-audit.php` (hanya `production_management_test`, satu transaksi yang di-rollback, savepoint per skenario; FK vendor di-mirror RESTRICT seperti development hanya di dalam transaksi itu; evidence `pgsql-cascade-audit.json`).

## 1. Executive summary
Setelah CP7F hanya 2 dari 11 FK yang RESTRICT (vendor, development saja); **9 FK masih CASCADE** dan membentuk satu rantai dari `users` sampai `receipts`. Terbukti di PostgreSQL: menghapus **satu** baris customer, inquiry, quotation, PO customer, atau Job Sheet **completed** menghapus seluruh dokumen hilir — termasuk **invoice lunas, kuitansi, PO Vendor lunas, dan Delivery Order** — tanpa error, dan semua halaman tetap 200 (data hilang diam-diam). Database tidak mencegah ini; perlindungan hanya di aplikasi (guard R2/R4 + guard status). Temuan baru yang **dapat dipicu lewat aplikasi**: guard `DpbQuotationController::destroy` dan `DpbJobSheetController::destroy` membaca status dari model route-binding tanpa lock (TOCTOU) — direproduksi menghapus quotation yang baru disetujui beserta PO customer, dan Job Sheet yang baru mendapat PO Vendor beserta PO-nya. `payments` tidak punya FK (polimorfik) → baris yatim saat invoice dihapus (tabel kosong, tidak dipakai controller).

## 2. Inventaris FK (katalog PostgreSQL, development)
| Parent ← Child | Constraint | Kolom | ON DELETE | ON UPDATE | NOT NULL | Deferrable | Validated | Index pendukung |
|---|---|---|---|---|---|---|---|---|
| users ← inquiries | `inquiries_customer_id_foreign` | customer_id | CASCADE | NO ACTION | ya | tidak | ya | **tidak** |
| inquiries ← quotations | `quotations_inquiry_id_foreign` | inquiry_id | CASCADE | NO ACTION | ya | tidak | ya | tidak |
| inquiries ← vendor_quotations | `vendor_quotations_inquiry_id_foreign` | inquiry_id | CASCADE | NO ACTION | ya | tidak | ya | tidak |
| quotations ← purchase_orders | `purchase_orders_quotation_id_foreign` | quotation_id | CASCADE | NO ACTION | ya | tidak | ya | tidak |
| purchase_orders ← job_sheets | `job_sheets_po_id_foreign` | po_id | CASCADE | NO ACTION | ya | tidak | ya | tidak |
| job_sheets ← outbound_pos | `outbound_pos_job_sheet_id_foreign` | job_sheet_id | CASCADE | NO ACTION | ya | tidak | ya | tidak |
| job_sheets ← delivery_orders | `delivery_orders_job_sheet_id_foreign` | job_sheet_id | CASCADE | NO ACTION | ya | tidak | ya | tidak |
| job_sheets ← invoices | `invoices_job_sheet_id_foreign` | job_sheet_id | CASCADE | NO ACTION | ya | tidak | ya | ya (unique CP5B) |
| invoices ← receipts | `receipts_invoice_id_foreign` | invoice_id | CASCADE | NO ACTION | ya | tidak | ya | ya (unique CP5B) |
| vendors ← outbound_pos | `outbound_pos_vendor_id_foreign` | vendor_id | **RESTRICT** | NO ACTION | ya | tidak | ya | tidak |
| vendors ← vendor_quotations | `vendor_quotations_vendor_id_foreign` | vendor_id | **RESTRICT** | NO ACTION | ya | tidak | ya | tidak |
Database test identik kecuali kedua FK vendor (CASCADE, baseline harness). Tanpa FK: `payments.reference_id/reference_type` (polimorfik, 0 baris), `sessions.user_id`.

## 3. Peta dependensi (CASCADE kecuali ditandai)
```
users ─► inquiries ─┬─► vendor_quotations ◄─[RESTRICT]─ vendors ─[RESTRICT]─► outbound_pos
                    └─► quotations ─► purchase_orders ─► job_sheets ─┬─► outbound_pos
                                                                      ├─► delivery_orders
                                                                      └─► invoices ─► receipts
                                                     payments ┄┄(tanpa FK, polimorfik)┄┄ invoices
```
Langsung: 9 FK CASCADE. Transitif: `users` → 9 tabel; `inquiries` → 8; `quotations` → 6; `purchase_orders` → 5; `job_sheets` → 4; `invoices` → 1.

## 4. Audit aplikasi
Route DELETE: `dpb/inquiries/{inquiry}`, `dpb/quotations/{quotation}`, `dpb/job-sheets/{job_sheet}` (staff_dpb), `profile` (pengguna sendiri). Tidak ada SoftDeletes, observer, policy, event hapus, job/command/seeder yang menghapus dokumen. Model event hanya `Inquiry::creating` (nomor dokumen).
| Endpoint | Guard | Lock | Hasil |
|---|---|---|---|
| Inquiry destroy | status deletable + tidak ada quotation/VQ (R2) | `lockForUpdate` dalam transaksi | aman |
| Profile destroy | tidak punya inquiry (R4) | `lockForUpdate` dalam transaksi | aman |
| Quotation destroy | status `pending_customer_approval`/`rejected` | **tidak** (model route-binding) | segar: menolak quotation approved; **basi: menghapus** (A3) |
| Job Sheet destroy | status `pending` | **tidak** | segar: menolak completed; **basi: menghapus** (A4) |

## 5. Matriks pengujian cascade (PostgreSQL terisolasi, semua di-rollback; `restored=true` untuk tiap skenario)
Rantai: customer → inquiry (+VQ) → quotation approved → PO customer → Job Sheet completed/outhouse → PO Vendor completed & **paid**, DO delivered, invoice **paid** → kuitansi; + 1 baris `payments`.
| Skenario | Terhapus | Tetap / catatan |
|---|---|---|
| S1 kuitansi (SQL) | receipts 1 | invoice tetap `paid` tanpa kuitansi |
| S2 invoice (SQL) | invoices 1, receipts 1 | Job Sheet tetap `completed` tanpa invoice; 1 `payments` yatim; 8 halaman 200 |
| S3/S3b Job Sheet completed (SQL / Eloquent) | job_sheets, outbound_pos (paid), delivery_orders, invoices (paid), receipts | 8 halaman 200 (data hilang diam-diam) |
| S4 PO customer | + purchase_orders | — |
| S5/S5b quotation approved (SQL / Eloquent) | + quotations | — |
| S6 inquiry | + inquiries, vendor_quotations | — |
| S7/S7b akun customer (SQL / Eloquent) | + users — seluruh 10 tabel rantai | — |
| S8 vendor | — | **ditolak 23001** (RESTRICT) |
| S9 DO saja | delivery_orders 1 | Job Sheet tetap `completed` |
| S10 PO Vendor saja | outbound_pos 1 | Job Sheet tetap `completed`; riwayat bayar vendor hilang |
| S11 VQ saja | vendor_quotations 1 | — |
| A1 Quotation destroy (approved, segar) | — | ditolak "Quotation yang sudah disetujui tidak dapat dihapus." |
| A2 Job Sheet destroy (completed, segar) | — | ditolak "Hanya Job Sheet dengan status Pending…" |
| A3 Quotation destroy, model basi (dimuat pending; approval + PO commit sebelum delete) | quotation approved + PO customer | **"berhasil dihapus"** |
| A4 Job Sheet destroy, model basi (dimuat pending; PO Vendor + `in_progress` sebelum delete) | Job Sheet in_progress + PO Vendor | **"berhasil dihapus"** |
(A3/A4: baris dibuat dan terhapus dalam skenario yang sama, sehingga selisih bersih tabel 0; buktinya flag `…_masih_ada = false`.) Jendela A3/A4 di dunia nyata = antara route-model binding dan `delete()` dalam satu request (milidetik); simulasi memaksa interleaving itu.

## 6. Temuan & klasifikasi
| # | Kelas | Jalur | Pemicu | Guard aplikasi | DB mengizinkan | Mitigasi (usulan) | Trade-off |
|---|---|---|---|---|---|---|---|
| F1 | **CRITICAL** | job_sheets → invoices → receipts | hapus Job Sheet/PO/quotation/inquiry/customer di DB; A4 | status `pending` (tanpa lock) | ya | RESTRICT `invoices.job_sheet_id`, `receipts.invoice_id` | hapus induk harus eksplisit; Job Sheet pending yang tak punya invoice tetap dapat dihapus |
| F2 | **CRITICAL** | invoices → receipts | hapus invoice | tidak ada endpoint | ya | RESTRICT `receipts.invoice_id` | koreksi kuitansi harus lewat proses Finance |
| F3 | **HIGH** | job_sheets → outbound_pos (paid) / delivery_orders | hapus Job Sheet; A4 | status `pending` (tanpa lock) | ya | RESTRICT pada keduanya + lock pada guard | sama dengan F1 |
| F4 | **HIGH** | quotations → purchase_orders → job_sheets → … | hapus quotation; A3 | status pending/rejected (tanpa lock) | ya | lock + cek ulang status/PO di transaksi (seperti R2); RESTRICT `purchase_orders.quotation_id`, `job_sheets.po_id` | quotation draft tanpa PO tetap dapat dihapus |
| F5 | **HIGH** | users/inquiries → seluruh rantai | hapus di DB/Tinker | R2/R4 dengan lock (aman di aplikasi) | ya | RESTRICT `inquiries.customer_id`, `quotations.inquiry_id` | penghapusan akun/inquiry berdokumen hanya lewat proses arsip |
| F6 | **MEDIUM** | inquiries → vendor_quotations | hapus inquiry | R2 (menolak bila ada VQ) | ya | RESTRICT atau biarkan (data pendukung) | rekomendasi DPB hilang bila inquiry dihapus di DB |
| F7 | **MEDIUM** | hapus satu dokumen hilir (S1, S9, S10) | SQL | tidak ada endpoint | ya | (bukan FK) — status induk tidak ikut berubah | butuh kebijakan koreksi dokumen |
| F8 | **LOW** | payments (tanpa FK, polimorfik) | hapus invoice | — | ya (yatim) | dokumentasi / FK bila modul dipakai | tabel kosong, tidak dipakai controller |
| F9 | **LOW** | sessions.user_id (tanpa FK) | hapus user | — | ya | tidak perlu | data sementara |

## 7. Dampak Finance
F1/F2: invoice lunas, kuitansi (teks terbilang historis), dan status pembayaran DP/pelunasan hilang tanpa jejak; F3: riwayat PO Vendor `paid` hilang dari Pembayaran Vendor; F8: pembayaran yatim. Halaman Finance tetap 200 → kehilangan tidak terlihat.

## 8. Dampak PPC & Logistik
F3/F4/F5: Job Sheet completed, DO, dan PO Vendor hilang; Kanban PPC dan daftar Logistik tetap 200 tanpa baris. S9/S10: Job Sheet `completed` tanpa DO/PO → status tidak lagi didukung dokumen.

## 9. Alternatif (per temuan signifikan)
| Opsi | Efek | Workflow | Historis |
|---|---|---|---|
| Pertahankan CASCADE | perilaku sekarang | tidak berubah | hilang bila induk dihapus di DB |
| RESTRICT | DB menolak (23001) bila ada anak | hapus anak dulu / lewat proses | terlindungi |
| NO ACTION | sama, dicek akhir pernyataan (23503), dapat dibuat deferrable | sama | terlindungi |
| Guard aplikasi + lock | menutup A3/A4 | tidak berubah | tidak melindungi SQL langsung |
| Soft delete | data tetap, disembunyikan | query perlu filter | terlindungi, kompleksitas tinggi |
| Arsip / status nonaktif | dokumen tetap, tidak aktif | butuh keputusan bisnis | terlindungi |
Tidak semua CASCADE harus diubah: F6/F9 dapat dipertahankan; F1–F5 adalah kandidat RESTRICT/NO ACTION + guard terkunci.

## 10. Rekomendasi prioritas
1. **Tanpa schema (prioritas 1):** kunci + cek ulang di transaksi untuk Quotation destroy dan Job Sheet destroy (pola R2/R4) — menutup A3/A4 yang dapat dipicu aplikasi.
2. **Migration (prioritas 2):** RESTRICT pada `receipts.invoice_id`, `invoices.job_sheet_id`, `outbound_pos.job_sheet_id`, `delivery_orders.job_sheet_id` (F1–F3), dengan desain/verifikasi/runbook seperti CP7B–7F.
3. **Migration (prioritas 3):** RESTRICT pada `job_sheets.po_id`, `purchase_orders.quotation_id`, `quotations.inquiry_id`, `inquiries.customer_id` (F4–F5) — perlu cek bahwa endpoint hapus yang diizinkan (quotation draft, Job Sheet pending, inquiry/akun tanpa dokumen) tetap berfungsi.
4. **Keputusan bisnis:** kebijakan koreksi/pembatalan dokumen Finance & Logistik (F7), arsip vs hapus, modul `payments` (F8).

## 11. Risiko residual
Sampai mitigasi diterapkan: satu `DELETE` di DB dapat menghapus dokumen Finance; race A3/A4 di aplikasi; SQLite (test/E2E) tetap CASCADE; tidak ada index pada sebagian besar kolom FK (pemeriksaan RESTRICT/CASCADE memindai tabel anak).

## 12–13. Status database
Development: tidak berubah — inventaris FK read-only identik sebelum/sesudah; FK vendor RESTRICT; 30 migration. **Catatan:** dalam regression saya juga menjalankan ulang `vendor-restrict-dev-probe.php`, yang menyisipkan baris dummy di development dalam transaksi yang di-rollback — bertentangan dengan aturan CP8A bahwa pengujian destruktif hanya di test DB. Skrip memverifikasi 20 tabel identik (baris + md5) dan sequence tidak bergerak; tidak ada data tertinggal. Produksi: tidak diakses. Test DB: kembali ke baseline (FK vendor CASCADE, `payments` 0, tanpa user CP8A).

## 14. Pengujian
| Suite | Hasil |
|---|---|
| Cascade audit (baru) | 19 skenario, semua `restored=true` |
| Laravel | 367/367 (3.235 asersi; DataProtection 21, LogistikTransition 18, PpcStatusTransition 27, InvoiceSecurity 94, RoleAccessMatrix 13) |
| PostgreSQL concurrency / unique / precision / integration | 21/21 · 8/8 · 48/48 · 16/16 |
| Verifikasi Vendor RESTRICT (test DB) | 19/19 |
| Playwright | tidak diulang (tidak ada perubahan aplikasi); baseline 577 lulus, 38 skipped |
