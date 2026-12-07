# Register Risiko Bisnis — diperbarui Fase 8 (belum diperbaiki, menunggu keputusan)

Proposal final lengkap: `risk-proposals-final.md`. Mitigasi R2/R4: `phase-9-checkpoint-1-r2-r4.md` (guard backend; FK cascade tetap ada sebagai risiko residual untuk penghapusan di luar aplikasi).

Tidak ada aturan bisnis yang diubah selama redesign. Setiap perbaikan di bawah memerlukan persetujuan.

## R1 · Rumus diskon invoice & Grand Total tidak dihitung ulang di backend — **Tinggi** (audit Fase 9 CP2: `phase-9-checkpoint-2-r1-audit.md`, menunggu keputusan rumus)
- **Lokasi:** `Finance/Invoices/Create.jsx` (`GrandTotal = SubTotal − DP + Diskon + PPN + Ongkir`), `FinanceInvoiceController@store` (menyimpan `discount/dpp/tax_ppn/grand_total` kiriman klien, hanya `numeric`).
- **Dampak:** customer ditagih lebih tinggi saat diskon positif; dokumen cetak menampilkan "Diskon" yang justru menambah total.
- **Skenario kesalahan:** staff mengisi diskon 100.000 → Grand Total naik 100.000. **Skenario eksploitasi:** request PATCH/POST yang dimodifikasi (staff Finance) dapat menyimpan total sembarang yang tidak sesuai produk.
- **Rekomendasi:** putuskan arti diskon (lihat `finance-invoice-fix-proposal.md`), `discount` `min:0`, hitung ulang DPP/PPN/Grand Total di backend dan tolak ketidaksesuaian; rekonsiliasi invoice historis `discount ≠ 0` lewat proses resmi.
- **Pengujian:** Laravel (rumus, pembulatan, penolakan nilai tidak konsisten), E2E Grand Total UI = backend, print 0 piksel untuk invoice lama.
- **Persetujuan:** Finance/pajak (definisi diskon & DPP) + pemilik produk.

## R2 · Hapus Inquiry = hard delete berantai — **Dimitigasi (Fase 9 CP1)** · sebelumnya Kritis (Fase 8: seluruh rantai sampai invoice & kuitansi ikut terhapus, terbukti uji rollback)
- **Lokasi:** `DpbInquiryController@destroy` tanpa guard status; FK `quotations.inquiry_id` & `vendor_quotations.inquiry_id` `cascadeOnDelete` (terbukti E2E: quotation ikut terhapus).
- **Dampak:** riwayat penawaran hilang permanen; bila rantai FK berlanjut (PO → Job Sheet → DO/Invoice), data transaksi dapat ikut terhapus atau gagal dengan error FK.
- **Skenario kesalahan:** Staff DPB menghapus inquiry yang sudah disetujui customer. **Skenario eksploitasi:** request DELETE langsung oleh akun staff DPB yang disalahgunakan.
- **Rekomendasi:** tolak hapus bila status bukan `pending` atau sudah memiliki quotation (pola sama dengan quotation/job sheet), atau soft delete (perubahan schema).
- **Pengujian:** Laravel (guard per status, tidak ada cascade), E2E mutation hapus inquiry pending tetap berhasil.
- **Persetujuan:** pemilik proses DPB (+ persetujuan schema bila soft delete).

## R3 · Status PPC tanpa validasi urutan — **Dimitigasi (Fase 9 CP3/3B)** · sebelumnya Sedang
- **Lokasi:** `PpcJobSheetController@updateStatus` menerima `pending|in_progress|completed` dari status mana pun.
- **Dampak:** status mundur setelah Surat Jalan/invoice terbit membuat alur & dashboard tidak konsisten (Job Sheet `pending` tetapi sudah berinvoice).
- **Skenario:** PATCH langsung `{status: 'pending'}` oleh Staff PPC pada Job Sheet `completed`. UI hanya menawarkan maju.
- **Rekomendasi:** matriks transisi di backend (hanya maju; mundur ditolak 422 atau hanya bila belum ada DO).
- **Pengujian:** Laravel matriks transisi; E2E mutation transisi maju yang sudah ada tetap lulus.
- **Persetujuan:** Ketua PPC.

## R4 · Hapus akun customer menghapus riwayat transaksi — **Dimitigasi (Fase 9 CP1)** · sebelumnya Kritis
- `users → inquiries` `cascadeOnDelete` + rantai R2; "Hapus Akun" di Profile tersedia untuk customer. Detail & test: `risk-proposals-final.md`.

## Temuan tambahan Fase 7 (non-bisnis, belum diubah)
| # | Temuan | Dampak | Rekomendasi |
|---|---|---|---|
| T1 ✅ (Fase 8 diperbaiki) | Tombol "Tutup" di toolbar cetak Job Sheet (`PPC/JobSheets/Print.jsx`) menuju `/ppc/job-sheets/{id}` — route tidak ada (404) | Pengguna mendapat halaman 404 saat menutup pratinjau | Ganti menjadi `window.close()` seperti dokumen lain atau ke `ppc.job-sheets.index`. File cetak dikunci dan baseline layar menangkap toolbar → perlu persetujuan |
| T2 (audit Fase 8: `t2-dead-code-audit.md`, menunggu persetujuan hapus) | `ServiceRequestController` + `Pages/Requests/{Index,Create}.jsx` tidak terdaftar di route mana pun (kode mati, memakai palet lama) | Tidak ada dampak runtime; beban pemeliharaan | Hapus setelah konfirmasi tidak direncanakan dipakai (menyentuh backend) |
| T3 ✅ (Fase 8 diperbaiki) | Toolbar cetak (5 dokumen) memakai warna lama | Kosmetik | Redesign memerlukan pembaruan baseline `*.screen.png` (toolbar ikut tertangkap di mode layar); `*.print.png` tidak terpengaruh |
