# Fase 9 · Checkpoint 9A — Audit & Desain Integritas Referensial Hulu (AUDIT/DESIGN ONLY)

Tidak ada migration, schema development, kode aplikasi, Finance, atau data yang diubah. Verifikasi: `tests/Concurrency/pgsql/upstream-restrict-verify.php` (hanya `production_management_test`) + `guard-worker.php` → `evidence/phase-9/pgsql-upstream-restrict-verify.json`, **29/29**.

## 1. Executive summary
Kelima FK hulu masih CASCADE di development (0 orphan, 0 data terkait). **Tidak ada proses aplikasi yang mengandalkan CASCADE**: keempat endpoint hapus (akun R4, Inquiry R2, Quotation 8B, Job Sheet 8B) hanya menghapus baris **tanpa anak**, dan tidak ada jalur aplikasi yang menghapus PO customer atau Vendor Quotation. Dengan kelima FK RESTRICT (diuji di test DB): penghapusan **sah** tetap berjalan (akun tanpa transaksi, Inquiry tanpa Quotation, Quotation rejected tanpa PO, Job Sheet tanpa dokumen), respons endpoint **identik** dengan kondisi sekarang, dan penghapusan langsung di DB yang selama ini menghapus berantai (akun/Inquiry/Quotation/PO yang punya anak) kini ditolak **23001**. Concurrency deterministik tanpa deadlock / tanpa 500; seluruh harness lulus. **Rekomendasi: GO untuk membuat migration (test DB dulu) dengan kelima FK RESTRICT**; keputusan eksplisit diperlukan untuk `vendor_quotations.inquiry_id` (§5).

## 2. Inventaris FK (katalog development)
| Constraint | Child.kolom → Parent | ON DELETE | ON UPDATE | MATCH | Deferrable | Validated | NOT NULL | Index | Orphan | Baris anak |
|---|---|---|---|---|---|---|---|---|---|---|
| `inquiries_customer_id_foreign` | inquiries.customer_id → users.id | CASCADE | NO ACTION | SIMPLE | tidak | ya | ya | tidak ada | 0 | 0 |
| `quotations_inquiry_id_foreign` | quotations.inquiry_id → inquiries.id | CASCADE | NO ACTION | SIMPLE | tidak | ya | ya | tidak ada | 0 | 0 |
| `vendor_quotations_inquiry_id_foreign` | vendor_quotations.inquiry_id → inquiries.id | CASCADE | NO ACTION | SIMPLE | tidak | ya | ya | tidak ada | 0 | 0 |
| `purchase_orders_quotation_id_foreign` | purchase_orders.quotation_id → quotations.id | CASCADE | NO ACTION | SIMPLE | tidak | ya | ya | tidak ada | 0 | 0 |
| `job_sheets_po_id_foreign` | job_sheets.po_id → purchase_orders.id | CASCADE | NO ACTION | SIMPLE | tidak | ya | ya | tidak ada | 0 | 0 |
Data development: users 11 (3 customer), vendors 2; inquiries/quotations/VQ/PO/Job Sheet 0. Enam FK RESTRICT (vendor ×2, dokumen ×4) sesuai CP7F/8H.

## 3. Audit workflow
| Operasi | Jalur | Guard | Ketergantungan CASCADE |
|---|---|---|---|
| Hapus akun (`ProfileController::destroy`) | HTTP | R4: lock user, tolak bila punya Inquiry | tidak — hanya akun tanpa Inquiry |
| Hapus Inquiry (`DpbInquiryController::destroy`) | HTTP | R2: lock, status pending/rejected, tanpa Quotation & tanpa VQ | tidak |
| Hapus Quotation (`DpbQuotationController::destroy`) | HTTP | 8B: lock, pending/rejected, tanpa PO | tidak |
| Hapus Job Sheet (`DpbJobSheetController::destroy`) | HTTP | 8B: lock, pending, tanpa PO Vendor/DO/invoice | tidak (FK `job_sheets.po_id` hanya relevan saat PO dihapus) |
| Approval quotation + PO customer | HTTP | lock quotation, insert PO | insert saja |
| Buat Job Sheet, transisi PPC | HTTP | lock baris anak / Job Sheet | insert/update saja |
| Vendor Quotation (`updateFeasibility`) | HTTP | `firstOrCreate` | **tidak pernah menghapus** VQ |
| Hapus PO customer / VQ | — | tidak ada endpoint | — |
| Model event / observer / command / seeder | — | tidak ada penghapusan | — |
| Test harness | `fixture()` TRUNCATE … CASCADE (tidak terpengaruh ON DELETE); `cascade-audit.php` (karakterisasi CASCADE, ber-guard) | — | hanya untuk karakterisasi |

## 4. Matriks penghapusan (Phase A; transaksi di-rollback; CURRENT = development sekarang, PROPOSED = kelima FK RESTRICT)
| # | Skenario | CURRENT | PROPOSED |
|---|---|---|---|
| A | akun tanpa transaksi (SQL / Eloquent) | terhapus | terhapus |
| B | akun dengan Inquiry (SQL / Eloquent) | **terhapus berantai** | **23001** |
| C | Inquiry tanpa Quotation | terhapus | terhapus |
| D | Inquiry dengan Quotation (SQL / Eloquent) | **terhapus berantai** | **23001** |
| E | Inquiry dengan Vendor Quotation saja | **VQ ikut terhapus** | **23001** (opsi A: VQ ikut terhapus) |
| F | Quotation rejected tanpa PO | terhapus | terhapus |
| G | Quotation dengan PO (SQL / Eloquent) | **terhapus berantai** | **23001** |
| H | PO dengan Job Sheet (SQL / Eloquent) | **terhapus berantai** | **23001** |
| I | Job Sheet tanpa dokumen | terhapus | terhapus |
| J | rantai berdokumen (hapus akun / Inquiry / PO) | 23001 (8E) | 23001 |
| L1–L8 | endpoint R4/R2/8B (akun tanpa/ dengan Inquiry, Inquiry tanpa/dengan Quotation/VQ, Quotation rejected/dengan PO, Job Sheet pending) | respons aplikasi | **identik**, tanpa 500 |
| M | insert/update normal (Inquiry, VQ, Quotation→approved, PO, Job Sheet→in_progress) | normal | normal |
| N | rollback | katalog & data = baseline | — |

## 5. Analisis Vendor Quotation (`vendor_quotations.inquiry_id`)
| Aspek | A. Tetap CASCADE | B. RESTRICT |
|---|---|---|
| Workflow DPB | tidak berubah | tidak berubah — R2 sudah menolak hapus Inquiry yang punya VQ (L5 identik) |
| Histori penawaran vendor | hilang bila Inquiry dihapus langsung di DB | terlindungi (23001) |
| Hapus Inquiry via aplikasi | hanya Inquiry tanpa VQ (R2) | sama |
| Risiko kehilangan dokumen | rekomendasi DPB / harga vendor hilang tanpa jejak (CP7A) | tidak |
| Bila VQ menjadi bagian proses bisnis (dasar PO Vendor / audit harga) | tidak dapat diterima | sesuai |
Rekomendasi teknis: **B (RESTRICT)** — tidak ada biaya workflow, karena aplikasi tidak pernah menghapus Inquiry ber-VQ; sisi vendor sudah RESTRICT sejak CP7F. Tetap butuh keputusan eksplisit (apakah VQ dianggap dokumen historis).

## 6. Analisis concurrency (Phase B; PROPOSED di-commit sementara di test DB; koordinasi `pg_stat_activity` wait_event `Lock`)
| # | Skenario | Hasil |
|---|---|---|
| P1 | insert Quotation ditahan vs DELETE Inquiry | menunggu → 23001; Quotation tetap |
| P2 | approval (lock + approved + PO) ditahan vs DELETE Quotation | menunggu → 23001; PO tetap |
| P3 | insert Job Sheet ditahan vs DELETE PO | menunggu → 23001; Job Sheet tetap |
| P4 | insert Inquiry ditahan vs DELETE akun | menunggu → 23001; Inquiry tetap |
| P5 | insert VQ ditahan vs DELETE Inquiry | menunggu → 23001; VQ tetap |
| P6 | DELETE Inquiry (tanpa anak) ditahan vs insert Quotation | insert menunggu → 23503; tanpa yatim (sama seperti CASCADE) |
| P7 | insert Quotation ditahan vs endpoint R2 | R2 menunggu → pesan aplikasi (tanpa 500) |
| P8 | insert Inquiry ditahan vs endpoint R4 | R4 menunggu → pesan aplikasi (tanpa 500) |
Lock order: semua guard hapus (R2, R4, 8B) mengunci baris induk lebih dulu; penulis anak mengambil key-share induk lewat FK (approval, Job Sheet, PPC: lock baris terkait lebih dulu). Tidak ada inversi baru; tidak ada 40P01. RESTRICT tidak mengubah insert/update; perubahan SQLSTATE hanya pada DELETE induk berpenghuni (CASCADE → 23001) yang tidak dilakukan aplikasi. Residual yang sudah ada (tidak berubah oleh RESTRICT): insert anak setelah induk terhapus lebih dulu → 23503 di controller pembuat (mis. DPB buat Quotation untuk Inquiry yang baru dihapus) → error 500 untuk pengguna; tanpa data yatim.

## 7. Hasil isolated verification
29/29: Phase A matriks A–M (CURRENT, PROPOSED, opsi A untuk VQ), N1 rollback; Phase B P1–P8, harness concurrency 21/21 · delete race 19/19 · DO race 10/10 · precision 48/48 · PgsqlIntegration lulus dengan PROPOSED; N2 baseline test dipulihkan (11 CASCADE, katalog identik). Catatan: run pertama 23/29 karena bug checker (`?? 'x'` memperlakukan SQLSTATE null = "diizinkan" sebagai tidak ada); diperbaiki dengan `array_key_exists`, data/ekspektasi tidak diubah.

## 8. Desain migration (belum dibuat)
Satu migration PostgreSQL, pola CP7C/8E: guard driver (`pgsql` DDL; `sqlite` no-op terdokumentasi; lainnya exception), wajib di dalam transaksi, `SET LOCAL lock_timeout = '5s'`, verifikasi definisi tepat `… ON DELETE CASCADE` + NOT DEFERRABLE + validated per FK sebelum `ALTER TABLE … DROP CONSTRAINT <nama>, ADD CONSTRAINT <nama> … ON DELETE RESTRICT`; nama/kolom/ON UPDATE/MATCH dipertahankan; tanpa index/data. Urutan dari anak terdalam ke hulu: `job_sheets` (po_id), `purchase_orders` (quotation_id), `quotations` (inquiry_id), `vendor_quotations` (inquiry_id — hanya bila opsi B disetujui), `inquiries` (customer_id) — urutan tidak memengaruhi atomicity (satu transaksi). Lock: ACCESS EXCLUSIVE pada kelima tabel anak + induk (users, inquiries, quotations, purchase_orders) selama transaksi (ms). `down()` simetris; rollback dengan `--path` + `--batch`. Data historis: tidak diubah. Downtime: milidetik (tabel kosong di development). SQLite tetap CASCADE.

## 9. Risiko residual
`users` ikut terkunci ACCESS EXCLUSIVE sejenak saat migration (login tertahan selama transaksi); belum ada index pada kolom FK hulu (pemeriksaan RESTRICT memindai tabel anak); 500 pada insert anak ke induk yang baru dihapus (perilaku lama); SQLite berbeda dari PostgreSQL; rollback mengembalikan penghapusan berantai.

## 10. Rekomendasi per FK
| FK | Rekomendasi | Alasan |
|---|---|---|
| `inquiries.customer_id` | RESTRICT | melindungi histori pengajuan; R4 sudah menolak akun ber-Inquiry |
| `quotations.inquiry_id` | RESTRICT | R2 sudah menolak Inquiry ber-Quotation |
| `vendor_quotations.inquiry_id` | RESTRICT (butuh keputusan) | lihat §5 |
| `purchase_orders.quotation_id` | RESTRICT | PO customer adalah dokumen bisnis; tidak ada endpoint hapus PO |
| `job_sheets.po_id` | RESTRICT | Job Sheet tanpa dokumen tetap dapat dihapus via 8B (anak, bukan induk) |

## 11. GO / NO-GO
**GO** untuk checkpoint berikutnya: membuat migration (§8) dan memverifikasinya melalui migrator Laravel di test DB. **NO-GO** untuk development/produksi sampai checkpoint preflight/backup/penerapan terpisah disetujui. Keputusan eksplisit dibutuhkan untuk VQ (opsi A/B).

## 12–14. Status & regression
Development: tidak berubah (5 CASCADE, 6 RESTRICT, 31 migration, users 11, vendors 2; hanya query read-only). Produksi: tidak diakses. Test DB: baseline (11 CASCADE).
| Suite | Hasil | Baseline 8H |
|---|---|---|
| Upstream RESTRICT verification (baru) | 29/29 | — |
| Laravel | 393/393 (3.320 asersi) | 393/393 |
| PostgreSQL concurrency / unique / precision / integration | 21/21 · 8/8 · 48/48 · 16/16 | sama |
| Delete race 8B / DO race 8C | 19/19 · 10/10 | sama |
| Vendor RESTRICT / Finance RESTRICT 8D / Migration 8E | 19/19 · 20/20 · 30/30 | sama |
| Build | lulus | lulus |
| Playwright | tidak dijalankan; baseline 577 lulus, 38 skipped | — |
