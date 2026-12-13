# Production GO/NO-GO Checklist — Rilis Fase 9 (migration 5B · 7C · 8E · 9B)

Diisi oleh operator production dan disetujui approver change **sebelum** jendela maintenance dibuka. Satu baris "Tidak" atau "Belum" = **NO-GO**. Lampirkan bukti (nama file/ID tiket) di kolom bukti. Status per Checkpoint 12B: **semua baris belum diisi → NO-GO**.

| # | Syarat | Ya / Tidak / Belum | Bukti |
|---|---|---|---|
| 1 | Change disetujui; operator, approver, dan rollback authority ditetapkan | Belum | |
| 2 | Maintenance window disetujui dan diumumkan; durasi ≥ waktu rehearsal + verifikasi + cadangan restore | Belum | |
| 3 | Versi PostgreSQL production dikonfirmasi (preflight §1) dan kompatibel (FK, savepoint, `pg_get_constraintdef` standar; diuji di 18.7) | Belum | |
| 4 | Preflight read-only dijalankan pada target yang benar; output disimpan | Belum | |
| 5 | Migration pending hanya 5B/7C/8E/9B (atau sudah `Ran`); tidak ada migration aplikasi lain yang pending / tidak dikenal | Belum | |
| 6 | Duplikat `invoices.job_sheet_id` dan `receipts.invoice_id` = 0 | Belum | |
| 7 | Orphan pada 11 FK = 0 | Belum | |
| 8 | Hasil integritas feasibility (Q1–Q10) dicatat; temuan ditinjau pemilik bisnis (koreksi manual, bukan otomatis) | Belum | |
| 9 | Duplikat relasi 1:1 (`quotations.inquiry_id`, `job_sheets.po_id`, `delivery_orders.job_sheet_id`, `outbound_pos.job_sheet_id`) dicatat | Belum | |
| 10 | Backup penuh dibuat dengan checksum dan disimpan di lokasi yang disetujui | Belum | |
| 11 | Restore rehearsal ke database scratch berhasil; jumlah tabel, migration, constraint cocok | Belum | |
| 12 | Keempat migration dijalankan pada salinan hasil restore; durasi per migration dicatat; `production-readonly-verify.sql` = `SUMMARY PASS` | Belum | |
| 13 | `lock_timeout` (5 s bawaan 7C/8E/9B; `PGOPTIONS` untuk 5B) dan `statement_timeout` sesi migration disetujui berdasarkan durasi rehearsal | Belum | |
| 14 | Mode maintenance dan penghentian worker/cron yang menulis sudah diuji | Belum | |
| 15 | Tidak ada transaksi aktif > 5 menit pada saat mulai | Belum | |
| 16 | Monitoring (12B §8) aktif: log aplikasi, HTTP 500, SQLSTATE 23503/23505/22003/40P01/55P03/57014, transaksi panjang | Belum | |
| 17 | Incident response: kontak, kanal, kriteria eskalasi, dan kriteria rollback ditetapkan | Belum | |
| 18 | Arsip pembanding dokumen cetak (Invoice, Kuitansi, Quotation, Job Sheet, DO) disiapkan | Belum | |
| 19 | Rilis kode Fase 9 yang akan dideploy diidentifikasi (commit) dan lulus suite di lingkungan uji | Belum | |
| 20 | Risiko residual 12A (nomor JS/DO/Invoice, PO Vendor, edit nomor Quotation, edit Inquiry customer, file) diterima atau ditutup secara eksplisit oleh pemilik bisnis | Belum | |

**Keputusan:** ☐ GO ☐ NO-GO — nama & tanda tangan approver: ______ — tanggal/jam: ______
