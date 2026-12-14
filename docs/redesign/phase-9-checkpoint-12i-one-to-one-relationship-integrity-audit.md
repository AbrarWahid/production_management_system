# Fase 9 · Checkpoint 12I — Audit Integritas Relasi Satu-ke-Satu & Kelayakan Unique Constraint

Audit, desain, dan verifikasi read-only. Tidak ada migration, schema, controller, data, atau workflow yang diubah. Production tidak diakses.

Tambahan checkpoint ini:
- `tests/Preflight/one-to-one-integrity-readonly.sql`
- `tests/Concurrency/pgsql/one-to-one-db-audit.php`
- `evidence/phase-9/pgsql-one-to-one-db-audit.json`
- dokumen ini.

## 1. Executive summary

- **Lima relasi** diperlakukan sebagai maksimal satu anak per induk oleh model (`hasOne`), controller (lock induk + cek "sudah ada"), dan UI. **Tidak satu pun dilindungi unique constraint** di database. Empat relasi diminta checkpoint; relasi kelima, Quotation → PO customer, ditemukan lewat model.
- **Bukti di PostgreSQL terisolasi:** database **menerima** anak kedua untuk kelima relasi tersebut. Kontrol 5B (Invoice/Kuitansi) menolaknya dengan `23505`.
- **Guard aplikasi terbukti:** harness 10B, 10C, 10D, 8C, dan `run.php` lulus ulang. Jalur aplikasi normal tidak menghasilkan duplikat.
- **Data:** development dan basis E2E memiliki 0 duplikat, 0 NULL, dan 0 orphan. **Production belum diperiksa.**
- **Rekomendasi:** keempat relasi yang diminta (dan relasi kelima) **siap secara teknis untuk UNIQUE biasa**. Tidak ada riwayat anak, soft delete, atau status "aktif". Tetapi constraint ini **mengubah respons race** bila guard aplikasi dilewati, dan memerlukan konfirmasi kardinalitas bisnis (12A §8 #5), preflight production, serta checkpoint migration terpisah.

## 2. Matriks kardinalitas

| Induk | Anak (kolom FK) | Aturan bisnis | Guard aplikasi | Constraint database | Rekomendasi |
|---|---|---|---|---|---|
| Inquiry | Quotation (`quotations.inquiry_id`) | satu penawaran per RFQ; revisi = edit Quotation yang sama (11B); hapus Quotation pending/ditolak membuka penilaian ulang (11H) | `DpbQuotationController::store`: lock Inquiry → cek `quotation()->exists()` (10C) | FK RESTRICT; **tanpa unique** | UNIQUE biasa (perlu konfirmasi bisnis) |
| Quotation | PO customer (`purchase_orders.quotation_id`) | approval membuat tepat satu PO | `CustomerQuotationController::updateStatus`: lock Quotation → status + `purchaseOrder()->exists()` (10B) | FK RESTRICT; **tanpa unique** | UNIQUE biasa (perlu konfirmasi) |
| PO | Job Sheet (`job_sheets.po_id`) | satu Job Sheet per PO; hapus Job Sheet pending tanpa dokumen (8B) | `DpbJobSheetController::store`: lock PO → `jobSheet()->exists()` (10D) | FK RESTRICT; **tanpa unique** | UNIQUE biasa (perlu konfirmasi) |
| Job Sheet | DO (`delivery_orders.job_sheet_id`) | satu Surat Jalan per Job Sheet; DO tidak dapat dihapus lewat app | `LogistikDeliveryOrderController::store`: lock Job Sheet → `deliveryOrder()->exists()` (8C) | FK RESTRICT; **tanpa unique** | UNIQUE biasa (perlu konfirmasi: pengiriman bertahap/parsial?) |
| Job Sheet | PO Vendor (`outbound_pos.job_sheet_id`) | satu PO Vendor per Job Sheet outhouse (R3/3B); tidak dapat dihapus lewat app | `LogistikOutboundPoController::store`: lock Job Sheet → `outboundPo()->exists()` | FK RESTRICT; **tanpa unique** | UNIQUE biasa (perlu konfirmasi: multi-vendor per Job Sheet?) |
| Job Sheet | Invoice | satu Invoice | lock Job Sheet | **unique 5B** | sudah ada |
| Invoice | Kuitansi | satu Kuitansi | lock Invoice | **unique 5B** | sudah ada |

Tidak ada relasi dengan "banyak anak historis, satu aktif": tidak ada soft delete (`deleted_at` tidak ada) dan tidak ada status aktif/arsip pada anak. Karena itu **partial UNIQUE tidak diperlukan**.

## 3. Aturan bisnis per relasi

- **Bukti kardinalitas:** `hasOne` di model; guard "sudah dibuat" di semua endpoint pembuat; antrean UI (DPB/Logistik/Finance) yang menampilkan induk tanpa anak; dokumentasi R3 dan 11G/11H.
- **Tidak ada endpoint** yang membuat anak kedua secara sah. Tidak ada yang memindahkan anak ke induk lain (kolom FK tidak pernah di-update).
- **Ketidakpastian bisnis:** pengiriman bertahap (beberapa Surat Jalan per Job Sheet) dan beberapa vendor per Job Sheet saat ini **tidak didukung** oleh workflow. UNIQUE akan menutup kemungkinan itu secara permanen, sampai migration dibalik.

## 4. Schema & constraint aktual (development, read-only)

- **Kolom FK:** kelima kolom FK `bigint NOT NULL`, dengan FK `ON DELETE RESTRICT` (7C/8E/9B).
- **Index yang ada** pada tabel-tabel ini: hanya `pkey` dan unique nomor dokumen (`quotation_number`, `po_number`, `job_sheet_number`, `do_number`, `outbound_pos.po_number`, `invoice_number`), ditambah `invoices_job_sheet_id_unique` dan `receipts_invoice_id_unique` (5B).
- **Tanpa index** (biasa maupun unik) pada `quotations.inquiry_id`, `purchase_orders.quotation_id`, `job_sheets.po_id`, `delivery_orders.job_sheet_id`, `outbound_pos.job_sheet_id`.
- **Tidak ada** partial index atau soft delete.
- Schema test terisolasi identik (dump schema yang sama).

## 5. SQL pendeteksi duplikat

`tests/Preflight/one-to-one-integrity-readonly.sql` (portabel PostgreSQL/SQLite; hitungan dan ID saja) memuat 10 pemeriksaan:
- R1–R7: induk dengan lebih dari satu anak;
- N1: FK NULL;
- O1: orphan;
- S1: anak pada induk berstatus tidak sesuai.

| Basis data | Hasil |
|---|---|
| Development (read-only) | 10/10 = 0 (development hampir kosong, jadi **tidak** mewakili production) |
| E2E SQLite (query_only) | 10/10 = 0 |
| Production | **belum diperiksa** (bagian dari preflight 12B; jalankan bersama `production-readonly-preflight.sql`) |

## 6. Reproduksi konkurensi tingkat aplikasi

Harness existing dijalankan ulang pada PostgreSQL 18.7 terisolasi:

| Relasi | Harness | Hasil |
|---|---|---|
| Quotation → PO | `approval-race` (10B) | 8/8 |
| Inquiry → Quotation | `quotation-creation-race` (10C) | 8/8 |
| PO → Job Sheet | `job-sheet-creation-race` (10D) | 8/8 |
| Job Sheet → DO | `do-race` (8C) | 10/10 |
| Job Sheet → PO Vendor | `run.php` (3B, deterministik sejak 12H) | 21/21 |

Request kedua menunggu lock induk lalu mendapat respons "sudah dibuat". Tidak ada duplikat.

## 7. Reproduksi perlindungan tingkat database (`one-to-one-db-audit.php`)

SQL langsung di database test terisolasi, masing-masing dalam transaksi yang di-rollback:

| Anak kedua untuk induk yang sama | Hasil |
|---|---|
| R1 Quotation, R2 PO customer, R3 Job Sheet, R4 DO, R5 PO Vendor | **diterima** (tanpa perlindungan database) |
| R6 Invoice, R7 Kuitansi (kontrol) | ditolak `23505` (`invoices_job_sheet_id_unique`, `receipts_invoice_id_unique`) |

Hapus induk yang memiliki anak (Inquiry, Quotation, PO, Job Sheet) **ditolak** dengan `23001` (FK RESTRICT 9B/8E tetap berlaku).

Ini membuktikan **tidak adanya perlindungan database**. Ini tidak berarti jalur aplikasi normal dapat menghasilkan duplikat (§6). Risikonya datang dari jalur tulis baru, skrip/import, SQL manual, atau regresi guard di masa depan.

## 8. Kelayakan unique constraint

Kelima relasi memenuhi syarat **UNIQUE biasa (opsi A)**: maksimal satu anak sepanjang masa, kolom `NOT NULL`, tanpa riwayat.
- Partial UNIQUE (B) tidak relevan.
- "Tidak perlu" (C) tidak berlaku.
- Keputusan bisnis (D) **tetap diperlukan** untuk mengonfirmasi bahwa pengiriman bertahap dan multi-vendor memang tidak akan didukung.

## 9. Desain migration (konseptual, tidak dibuat)

Satu migration per kelompok, dengan pola 5B (cek duplikat → gagal sebelum DDL):

| Constraint | SQL konseptual |
|---|---|
| `quotations_inquiry_id_unique` | `ALTER TABLE quotations ADD CONSTRAINT quotations_inquiry_id_unique UNIQUE (inquiry_id)` |
| `purchase_orders_quotation_id_unique` | `… purchase_orders … UNIQUE (quotation_id)` |
| `job_sheets_po_id_unique` | `… job_sheets … UNIQUE (po_id)` |
| `delivery_orders_job_sheet_id_unique` | `… delivery_orders … UNIQUE (job_sheet_id)` |
| `outbound_pos_job_sheet_id_unique` | `… outbound_pos … UNIQUE (job_sheet_id)` |

- **Preflight:** R1–R5 = 0 (SQL §5); NULL tidak relevan (`NOT NULL`).
- **FK existing:** tidak berubah. Index unik justru **menambah** index pendukung untuk pemeriksaan RESTRICT (saat ini tidak ada index FK).
- **Rollback:** `DROP CONSTRAINT …` (down()). Tidak ada perubahan data.
- **Verifikasi pasca-migration:** tambahkan V-check ke `production-readonly-verify.sql`: constraint ada dan R1–R5 = 0.
- **Backup/restore rehearsal:** wajib, seperti 12B.

## 10. Lock & downtime

- **Lock:** `ADD CONSTRAINT … UNIQUE` membangun index dengan **ACCESS EXCLUSIVE** pada tabel anak selama pembangunan. Durasinya bergantung pada volume, yang **tidak diketahui**, sehingga tidak ada estimasi.
- **`lock_timeout`:** seperti 7C/8E/9B (5 s, `SET LOCAL`), dalam mode maintenance.
- **Alternatif tanpa blokir tulis:** `CREATE UNIQUE INDEX CONCURRENTLY` lalu `ADD CONSTRAINT … UNIQUE USING INDEX`. `CONCURRENTLY` **tidak boleh di dalam transaksi**, sehingga migration Laravel harus menonaktifkan transaksi (`$withinTransaction = false`). Index `INVALID` yang tertinggal bila gagal harus dibersihkan manual. Tidak direkomendasikan untuk volume kecil; keputusan diambil setelah volume production diketahui.

## 11. Dampak terhadap controller

Dengan guard lock induk yang ada, pelanggaran unique **tidak terjadi** pada jalur normal: request kedua selalu menunggu lalu ditolak "sudah dibuat".

Bila guard dilewati (jalur baru, regresi), insert kedua akan gagal `23505` → **HTTP 500**, karena tidak ada endpoint yang memetakan constraint relasi ini.

| Endpoint | Lock induk | Guard duplikat | `23505` relasi | Retry/efek samping |
|---|---|---|---|---|
| `DpbQuotationController::store` | Inquiry | ya | tidak dipetakan (retry 11F hanya untuk nomor) | tidak ada file |
| `CustomerQuotationController::updateStatus` | Quotation | ya | tidak dipetakan (11D hanya nomor PO); file PO baru dibersihkan pada exception apa pun | — |
| `DpbJobSheetController::store` | PO | ya | tidak dipetakan (12D hanya nomor) | — |
| `LogistikDeliveryOrderController::store` | Job Sheet | ya | tidak dipetakan | — |
| `LogistikOutboundPoController::store` | Job Sheet | ya | tidak dipetakan (12E hanya nomor) | Job Sheet → `in_progress` di-rollback |

**Pekerjaan implementasi terpisah (opsional):** memetakan `23505` constraint relasi ke respons "sudah dibuat" yang sama. Ini tidak wajib selama guard tetap ada; constraint tetap berfungsi sebagai jaring pengaman.

## 12. Rencana regresi (bila migration disetujui)

- **Harness konkurensi:** approval 10B, Quotation 10C, Job Sheet 10D, DO 8C, PO Vendor (`run.php`, 12E, 12G).
- **Integritas:** hapus induk (8B), FK RESTRICT (9A/9B), `document-number-race` 12D, `manual-number-race` 12E, `vendor-po-lifecycle-race` 12G, `one-to-one-db-audit` (anak kedua harus ditolak `23505`).
- **Suite umum:** Laravel penuh (SQLite: unique juga berlaku), PostgreSQL integration, Playwright smoke dan print 5/5.
- **Preflight:** development preflight, production preflight + verify (12B), dan SQL §5.

## 13. Verifikasi development

- `upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data identik.
- `feasibility-integrity-readonly.sql`: 10/10 = 0.
- `one-to-one-integrity-readonly.sql`: 10/10 = 0.
- Tidak ada DDL atau penulisan di development.

## 14. Keputusan bisnis yang diperlukan

1. Konfirmasi: satu Quotation per Inquiry, satu PO customer per Quotation, dan satu Job Sheet per PO **selamanya**, termasuk setelah koreksi.
2. Apakah pengiriman **bertahap** (lebih dari satu Surat Jalan per Job Sheet) akan pernah didukung?
3. Apakah **beberapa vendor/PO Vendor** per Job Sheet akan pernah didukung?
4. Persetujuan checkpoint migration (pola 5B + preflight + rehearsal) setelah preflight production.
5. Perlukah pemetaan `23505` relasi menjadi respons terkontrol (§11)?

## 15. Risiko residual

- Sampai constraint ada, integritas 1:1 hanya dijaga aplikasi. Jalur tulis di luar controller (SQL manual, import) dapat menduplikasi.
- Data production lama tidak diketahui.
- Bila constraint ditambahkan tanpa pemetaan `23505`, regresi guard di masa depan akan tampil sebagai HTTP 500, bukan duplikat diam-diam. Ini lebih aman, tetapi tetap 500.

## 16. Status production

Tidak diakses. Status tetap **NO-GO** (12A/12B).

## 17. Commit lokal

Commit "docs: 12I one-to-one relationship integrity audit and unique constraint feasibility" (basis `f6ba9b4`).
