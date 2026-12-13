# Production GO/NO-GO Checklist — Rilis Fase 9 (migration 5B · 7C · 8E · 9B · 12J)

Diisi oleh operator production dan disetujui approver change **sebelum** jendela maintenance dibuka. Satu baris "Tidak" atau "Belum" = **NO-GO**. Lampirkan bukti (nama file/ID tiket) di kolom bukti. Status per Checkpoint 12N: **semua baris belum diisi → NO-GO**. Validator lokal yang lulus tidak mengisi baris mana pun.

| # | Syarat | Ya / Tidak / Belum | Bukti |
|---|---|---|---|
| 1 | Change disetujui; operator, approver, dan rollback authority ditetapkan | Belum | |
| 2 | Maintenance window disetujui dan diumumkan; durasi ≥ waktu rehearsal + verifikasi + cadangan restore | Belum | |
| 3 | Versi PostgreSQL production dikonfirmasi (preflight §1) dan kompatibel (FK, savepoint, `pg_get_constraintdef` standar; diuji di 18.7) | Belum | |
| 4 | Preflight read-only dijalankan pada target yang benar; output disimpan | Belum | |
| 5 | Inventaris migration diverifikasi per **nama dan batch** (preflight §2): pending hanya 5B/7C/8E/9B/12J (atau sudah `Ran`); tidak ada `NOT IN REPOSITORY` | Belum | |
| 6 | Duplikat `invoices.job_sheet_id` dan `receipts.invoice_id` = 0 | Belum | |
| 7 | Orphan pada 11 FK = 0 | Belum | |
| 8 | Hasil integritas feasibility (Q1–Q10) dicatat; temuan ditinjau pemilik bisnis (koreksi manual, bukan otomatis) | Belum | |
| 9 | Preflight 1:1 (12J) PASS: preflight §12 VERDICT = `READY AFTER 7C/8E/9B …` atau `READY (pre-migration)` (handoff §7); duplikat/NULL/orphan pada `quotations.inquiry_id`, `purchase_orders.quotation_id`, `job_sheets.po_id`, `delivery_orders.job_sheet_id`, `outbound_pos.job_sheet_id` = 0; tidak ada drift nama/definisi | Belum | |
| 10 | Backup penuh dibuat dengan checksum dan disimpan di lokasi yang disetujui | Belum | |
| 11 | Restore rehearsal ke database scratch berhasil; jumlah tabel, migration, constraint cocok | Belum | |
| 12 | Representative migration rehearsal: kelima migration dijalankan pada salinan hasil restore; durasi per migration dicatat; `production-readonly-verify.sql` = `SUMMARY PASS` dan `one-to-one-constraints-verify.sql` C1–C3 PASS | Belum | |
| 13 | `lock_timeout` (5 s bawaan 7C/8E/9B/12J; `PGOPTIONS` untuk 5B) dan `statement_timeout` sesi migration disetujui berdasarkan durasi rehearsal | Belum | |
| 14 | Mode maintenance dan penghentian worker/cron yang menulis sudah diuji | Belum | |
| 15 | Tidak ada transaksi aktif > 5 menit pada saat mulai | Belum | |
| 16 | Monitoring (12B §8) aktif: log aplikasi, HTTP 500, SQLSTATE 23503/23505/22003/40P01/55P03/57014, transaksi panjang | Belum | |
| 17 | Incident response: kontak, kanal, kriteria eskalasi, dan kriteria rollback ditetapkan | Belum | |
| 18 | Arsip pembanding dokumen cetak (Invoice, Kuitansi, Quotation, Job Sheet, DO) disiapkan | Belum | |
| 19 | Rilis kode Fase 9 yang akan dideploy (memuat 12J, `23b5d40`+) diidentifikasi dan lulus suite di lingkungan uji; urutan deploy disetujui: **kode 12J sebelum atau bersama migration 12J** (runbook §0 matriks) | Belum | |
| 20 | Risiko residual 12A (nomor JS/DO/Invoice, PO Vendor, edit nomor Quotation, edit Inquiry customer, file) diterima atau ditutup secara eksplisit oleh pemilik bisnis | Belum | |
| 21 | FK preflight PASS (11 FK siap RESTRICT; orphan = 0) dan unique preflight PASS (5B tanpa duplikat; nama 12J belum dipakai) | Belum | |
| 22 | Rollback 12J disiapkan: batch dibaca dari `migrations`; perintah `migrate:rollback --batch=<B> --path=<file>` diuji `--pretend` pada salinan restore | Belum | |
| 23 | Post-migration verifier (`production-readonly-verify.sql`, `one-to-one-constraints-verify.sql`) disiapkan dan diuji pada salinan restore | Belum | |
| 24 | Persetujuan eksplisit deployment production (terpisah dari persetujuan preflight) | Belum | |

**Keputusan:** ☐ GO ☐ NO-GO — nama & tanda tangan approver: ______ — tanggal/jam: ______
