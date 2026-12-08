# Fase 9 · Checkpoint 7A — Audit Foreign Key Vendor & Integritas Referensial (AUDIT-ONLY)

Tidak ada kode aplikasi, migration, foreign key, schema, atau data yang diubah. Reproduksi hanya di PostgreSQL terisolasi `production_management_test`, di dalam transaksi yang di-rollback (rollback terverifikasi). Skrip: `tests/Concurrency/pgsql/vendor-cascade.php`; bukti: `evidence/phase-9/pgsql-vendor-cascade.json`.

## 1. Executive summary
**Risiko kehilangan data serius, terbukti:** satu `DELETE` pada `vendors` (SQL langsung maupun `Vendor::delete()`) berhasil tanpa error dan secara diam-diam menghapus **semua PO Vendor** (`outbound_pos`) — termasuk yang sudah **selesai dan dibayar** — serta **rekomendasi vendor DPB** (`vendor_quotations`). Job Sheet tetap ada dengan status lama (`completed` / `in_progress`, `outhouse`) tetapi kehilangan PO-nya; halaman tidak error (200) melainkan baris menghilang tanpa jejak, dan riwayat pembayaran vendor di Finance hilang. Delivery Order, invoice, dan kuitansi tidak terdampak. **Saat ini tidak ada jalur aplikasi** yang menghapus vendor; risikonya berasal dari operasi database/skrip/administratif.

## 2. Diagram relasi
```
users ─┐
       └─< inquiries ─< vendor_quotations >─ vendors ─< outbound_pos >─ job_sheets
              │                                                    (hasOne, app-enforced)     │
              └─< quotations ─< purchase_orders ─< job_sheets ─┬─< delivery_orders           │
                                                               └─< invoices ─< receipts      │
   Semua panah FK: ON DELETE CASCADE, ON UPDATE NO ACTION ─────────────────────────────────────┘
```

## 3. Inventaris foreign key aktual (katalog `pg_constraint`, identik di database pengembangan dan test)
| Tabel.kolom | → Tujuan | Constraint | ON DELETE | ON UPDATE | Nullable | Unique |
|---|---|---|---|---|---|---|
| `outbound_pos.vendor_id` | vendors | `outbound_pos_vendor_id_foreign` | **CASCADE** | NO ACTION | tidak | tidak |
| `outbound_pos.job_sheet_id` | job_sheets | `outbound_pos_job_sheet_id_foreign` | CASCADE | NO ACTION | tidak | **tidak** (hasOne hanya dijaga aplikasi: lock Job Sheet + cek `exists`) |
| `vendor_quotations.vendor_id` | vendors | `vendor_quotations_vendor_id_foreign` | **CASCADE** | NO ACTION | tidak | tidak |
| `vendor_quotations.inquiry_id` | inquiries | `vendor_quotations_inquiry_id_foreign` | CASCADE | NO ACTION | tidak | tidak |
| `delivery_orders.job_sheet_id` | job_sheets | `delivery_orders_job_sheet_id_foreign` | CASCADE | NO ACTION | tidak | tidak (`do_number` unik) |
| `invoices.job_sheet_id` | job_sheets | `invoices_job_sheet_id_foreign` | CASCADE | NO ACTION | tidak | ya (CP5B, pengembangan) |
| `job_sheets.po_id` → purchase_orders → quotations → inquiries → users | | | CASCADE (rantai) | NO ACTION | tidak | — |
Eloquent: `OutboundPo::vendor()`/`jobSheet()` (belongsTo), `JobSheet::outboundPo()` (hasOne). `Vendor` tanpa SoftDeletes, tanpa event/observer. Kolom vendor hanya ada di `outbound_pos` dan `vendor_quotations`; `Inquiry::$fillable` memuat `vendor_id` yang **tidak ada** di schema (sisa lama, tidak berbahaya).

## 4. Migration vs schema
`2026_07_21_031259_create_outbound_pos_table` dan `…031255_create_vendor_quotations_table` mendefinisikan `->constrained()->cascadeOnDelete()`; katalog PostgreSQL sesuai (CASCADE). Tidak ada perbedaan.

## 5. Jalur penghapusan
| Jalur | Klasifikasi | Dampak ke PO Vendor |
|---|---|---|
| Route/controller hapus vendor | **tidak ada** (route vendor hanya index/create/store/edit/update PO & pembayaran) | — |
| `DpbQuotationController::destroy` | aplikasi (DPB); hanya quotation `pending_customer_approval`/`rejected` | belum ada PO/Job Sheet → tidak ada |
| `DpbJobSheetController::destroy` | aplikasi (DPB); hanya Job Sheet `pending` | PO Vendor selalu mengubah Job Sheet ke `in_progress` dalam transaksi yang sama → Job Sheet `pending` tidak punya PO |
| `DpbInquiryController` (hapus inquiry, guard R2) / `ProfileController` (hapus akun, guard R4) | aplikasi, dilindungi R2/R4 | menolak bila ada dokumen hilir |
| Model event/observer/command/scheduler/seeder | tidak ada yang menghapus vendor | — |
| SQL langsung, skrip, tinker, alat DB | **hanya melalui database** | **CASCADE: PO & rekomendasi hilang** |
| Penghapusan user customer/inquiry langsung di DB | hanya melalui database | rantai CASCADE sampai PO, DO, invoice, kuitansi |
Catatan: `DpbInquiryController` membuat vendor dengan `Vendor::firstOrCreate(['name' => …])` dari teks rekomendasi DPB.

## 6. Bukti reproduksi (PostgreSQL terisolasi, transaksi di-rollback)
| | Skenario 1: PO selesai & dibayar (SQL `DELETE`) | Skenario 2: PO berjalan (`Vendor::delete()`) |
|---|---|---|
| Vendor terhapus | ya, tanpa error | ya, tanpa error |
| `outbound_pos` | 1 → **0** | 1 → **0** |
| `vendor_quotations` | 1 → **0** | 1 → **0** |
| Job Sheet | tetap ada, `completed`/`outhouse` (baris identik) | tetap ada, `in_progress`/`outhouse` |
| DO / invoice / kuitansi | tidak berubah | (tidak ada) |
| Constraint violation | tidak ada | tidak ada |
| Halaman Logistik PO Vendor | 200; 1 → 0 baris | 200; 1 → 0 baris |
| Finance Pembayaran Vendor | 200; 1 → **0** baris (riwayat bayar hilang) | 200 |
| Logistik Buat PO untuk Job Sheet itu | 302 (sudah ada PO) → **200** (form terbuka lagi) | 302 → **200** |
| DPB Detail Inquiry / Daftar Job Sheet | 200 | 200 |
| Rollback | jumlah semua tabel kembali identik | identik |

## 7. Dampak dokumen historis
Kelima dokumen cetak tidak memakai relasi vendor → tidak berubah. Yang hilang: dokumen PO Vendor (nomor, nominal, status, status bayar) dan rekomendasi vendor DPB — tanpa jejak/audit trail.

## 8. Dampak workflow
Job Sheet outhouse `in_progress` tanpa PO: Logistik dapat menerbitkan PO baru (store hanya menolak bila PO ada atau Job Sheet `completed`) dan status vendor tidak dapat diselesaikan sampai PO baru dibuat. Job Sheet `completed` tanpa PO: data biaya/pembayaran vendor hilang sementara Finance customer tetap jalan. Tidak ada null reference/500 karena FK menjamin PO tak pernah tanpa vendor — baris dihapus, bukan menjadi yatim.

## 9. Alternatif mitigasi (tidak diterapkan)
| Opsi | Perlindungan | Operasional | Historis | Migration | Risiko |
|---|---|---|---|---|---|
| A. Pertahankan CASCADE | hanya karena tidak ada endpoint hapus | tidak berubah | **hilang bila vendor dihapus di DB** | tidak | satu perintah SQL menghapus riwayat PO & pembayaran |
| B. `restrictOnDelete` (`outbound_pos.vendor_id`, opsional `vendor_quotations.vendor_id`) | database menolak (23503) hapus vendor yang punya PO | vendor tanpa PO tetap bisa dihapus | terlindungi | ya: drop + add FK dalam satu transaksi (`ALTER TABLE … DROP CONSTRAINT …, ADD CONSTRAINT … ON DELETE RESTRICT`); tidak perlu preflight data (tidak ada baris yang melanggar — kolom NOT NULL dan FK sudah valid); kunci `ACCESS EXCLUSIVE` singkat + validasi FK | rollback = migration `down()` kembali ke CASCADE; perlu persetujuan operator DB |
| C. Soft delete vendor | data tetap | butuh kolom `deleted_at` (migration), filter di `Vendor::all()` pemilihan vendor, `exists:vendors,id` | terlindungi bila FK juga RESTRICT | ya | kompleksitas query & keputusan bisnis "vendor nonaktif" |
| D. Guard aplikasi (Policy/guard bila kelak ada endpoint hapus, audit log) | hanya jalur aplikasi | — | tidak melindungi SQL langsung | tidak | hari ini tidak ada endpoint untuk dijaga |

## 10. Rekomendasi prioritas
1. **Butuh migration (prioritas tinggi):** Opsi B untuk `outbound_pos.vendor_id` (dan dipertimbangkan untuk `vendor_quotations.vendor_id`) — perlindungan di lapisan database, perubahan kecil, mudah di-rollback; uji di PostgreSQL terisolasi, lalu runbook seperti CP5C.
2. **Tanpa schema:** tetap tanpa endpoint hapus vendor; bila kelak dibutuhkan, tambahkan guard relasi (Opsi D) di atas B.
3. **Butuh keputusan bisnis:** perlu tidaknya konsep vendor nonaktif (Opsi C); sikap terhadap rantai CASCADE lain (users/inquiries → … → PO, DO, invoice, kuitansi) dan `outbound_pos.job_sheet_id` tanpa unique constraint.

## 11. Risiko residual
Rantai CASCADE dari `users`/`inquiries`/`quotations`/`purchase_orders`/`job_sheets` tetap dapat menghapus dokumen hilir bila dihapus langsung di DB (aplikasi menjaga dengan R2/R4 dan guard status); `outbound_pos.job_sheet_id` tidak unik di DB; `Inquiry::$fillable` memuat kolom yang tidak ada.

## 12. Pengujian
Baseline sebelumnya: Laravel 366/366; concurrency 21/21; precision 48/48; integration 16/16; Playwright 577 lulus, 38 skipped; lima cetak 0 piksel.
Hasil baru (CP7A): Laravel 366/366 (3.231 asersi; termasuk LogistikTransition 18, PpcStatusTransition 27, DataProtection 21, RoleAccessMatrix 13); concurrency 21/21; unique 8/8; precision persistence 48/48; PgsqlIntegration 16/16 (67 asersi); reproduksi cascade 2 skenario, rollback terverifikasi. Playwright tidak dijalankan ulang (tidak ada perubahan kode aplikasi). Database pengembangan: 2 vendor, 0 PO, 29 migration — tidak tersentuh.

## 13. File yang berubah
`tests/Concurrency/pgsql/vendor-cascade.php`, `docs/redesign/evidence/phase-9/pgsql-vendor-cascade.json`, dokumen ini.

## 14. Keputusan yang memerlukan persetujuan
1. Menerapkan Opsi B (RESTRICT) untuk `outbound_pos.vendor_id`; ikut `vendor_quotations.vendor_id` atau tidak.
2. Perlu/tidaknya vendor nonaktif (soft delete).
3. Peninjauan rantai CASCADE lain dan unique `outbound_pos.job_sheet_id` sebagai checkpoint terpisah.
