# Fase 9 · Checkpoint 1 — Perlindungan Data R2 & R4

## Audit relasi
- FK `cascadeOnDelete` (tidak diubah): users → inquiries → quotations → purchase_orders → job_sheets → {delivery_orders, invoices → receipts, outbound_pos}; inquiries → vendor_quotations.
- Satu-satunya FK ke `users` di domain bisnis: `inquiries.customer_id`. Seluruh dokumen transaksi customer bergantung pada inquiry; quotation mensyaratkan inquiry, PO mensyaratkan quotation, dst.
- Route: `dpb.inquiries.destroy` (middleware `role:staff_dpb`), `profile.destroy` (auth, password `current_password`).

## Aturan yang diterapkan
**R2 — `DpbInquiryController@destroy`:** hapus hanya jika status `pending`/`rejected`, tidak punya quotation, dan tidak punya vendor quotation. Selain itu redirect dengan flash `error` (`DELETE_BLOCKED_MESSAGE`), tanpa perubahan data.
**R4 — `ProfileController@destroy`:** password tetap diverifikasi lebih dulu; akun yang memiliki inquiry ditolak dengan error `account` (`DELETE_BLOCKED_MESSAGE`), tetap login, tanpa perubahan data. Akun tanpa inquiry mengikuti alur Breeze lama (logout → delete → invalidate session).

## Pencegahan race condition
Cek dan hapus berjalan dalam `DB::transaction` dengan `lockForUpdate()` pada baris induk (inquiry / user). Di PostgreSQL, INSERT baris anak (quotation, vendor quotation, inquiry) mengambil `FOR KEY SHARE` pada baris induk untuk cek FK, sehingga bentrok dengan `FOR UPDATE`: transaksi yang kalah menunggu, lalu (a) penghapusan melihat anak baru dan menolak, atau (b) INSERT gagal karena induk sudah terhapus — tidak ada dokumen yang hilang. SQLite (pengujian) mengunci seluruh database saat menulis.

## UI
- DPB Inquiries: tombol hapus hanya untuk status `pending`/`rejected`; penolakan backend tampil sebagai toast error.
- Profile: penjelasan statis di section Hapus Akun + pesan `role="alert"` di dialog saat ditolak.

## Pengujian
Laravel `DataProtectionTest` (21 test) + 4 E2E mutation (UI dan DELETE langsung, hitungan 10 tabel sebelum/sesudah).
