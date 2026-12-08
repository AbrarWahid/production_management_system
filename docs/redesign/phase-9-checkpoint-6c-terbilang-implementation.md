# Fase 9 · Checkpoint 6C — Terbilang Kuitansi Server-Authoritative & Safe Rendering

Commit implementasi: `067d0be` (opsi B, disetujui). Tidak ada perubahan pada `LegacyTerbilang`, `LegacyInvoiceCalculator`, rumus Finance, `Invoices/Print.jsx`, `Receipts/Print.jsx`, schema, migration, atau data.

## 1. Ringkasan
Halaman Buat Kuitansi tidak lagi menghitung terbilang di browser. Server mengirim teks dari `LegacyTerbilang` (tidak diubah) bersama status ketersediaannya. Nominal di luar domain legacy (bulat 1 … < 10^15) tidak lagi crash atau menampilkan "Undefined": halaman menampilkan pesan status dan tombol terbitkan dinonaktifkan; server menolak penyimpanan teks apa pun untuk nominal tersebut (422) tanpa menulis data.

## 2. File yang berubah
| File | Perubahan |
|---|---|
| `app/Http/Controllers/FinanceReceiptController.php` | konstanta `TERBILANG_UNAVAILABLE_MESSAGE`; helper `legacyAmountText()`; props `amountText`, `terbilangAvailable`, `terbilangUnavailableMessage` di `create`; penolakan 422 di `store` (sebelum validasi field dan lagi di dalam lock) |
| `resources/js/Pages/Finance/Receipts/Create.jsx` | fungsi `terbilang()`/`toTitleCase()` dihapus dari halaman; memakai props server; panel `role="status"`; tombol terbitkan `disabled` + `aria-describedby` |
| `tests/Feature/TerbilangServerAuthoritativeTest.php` (baru, 23) | props, penolakan langsung, penerbitan valid, otorisasi |
| `tests/Feature/TerbilangDirectRequestCharacterizationTest.php`, `TerbilangCharacterizationTest.php` | known-gap yang tertutup → test persyaratan (lihat §7) |
| `tests/Characterization/terbilang-matrix.mjs` | membaca fungsi kuitansi legacy dari commit `1610434` (matriks 28 baris tetap identik byte demi byte) |
| `tests/e2e/mutation.spec.js` | test CP6A (yang mengharapkan crash) diganti test CP6C desktop & mobile, dijalankan serial |

## 3. Alur server-authoritative
`create`: nominal resmi = `invoices.grand_total` tersimpan → `legacyAmountText()` → `LegacyTerbilang::text()` hanya bila nilai desimal tersimpan **persis bilangan bulat** (diperiksa pada string desimal mentah, bukan float hasil cast) → props. `store`: cek yang sama sebelum validasi field (pesan konsisten dengan frontend), lalu di dalam transaksi + `lockForUpdate` dicek ulang pada baris terkunci; bila tersedia, teks request wajib sama persis dan teks server yang disimpan. Validasi lama (status `pending_verification`, nominal = Grand Total, `payment_for` server, kuitansi tunggal, otorisasi) tidak berubah.

**Temuan presisi (tidak diperbaiki, di luar cakupan):** cast Eloquent `decimal:2` membaca `9999999999999.99` sebagai `"10000000000000.00"` (lewat float). Karena itu keputusan bulat/pecahan memakai nilai mentah database; tanpa ini nominal tersebut akan salah dianggap "Sepuluh Triliun Rupiah". Tampilan nominal sebesar itu di halaman Finance memakai cast yang sama — dicatat sebagai risiko.

## 4. Nominal yang didukung
Bulat 1 … 9.999.999.999.999 (batas kolom): teks identik dengan legacy, termasuk spasi ganda dan ejaan ("Satu Juta Lima Ratus␣␣Ribu Rupiah"), tombol terbitkan aktif. 41 kasus integer + matriks 28 input CP6A tetap identik.

## 5. Nominal tidak didukung
Rp0, Rp0,50, Rp1,50, Rp12,34, Rp4.110,89, negatif, pecahan besar: nominal tampil apa adanya (tidak dibulatkan/dinolkan), pesan "Terbilang untuk nominal ini belum tersedia karena format resminya belum ditetapkan. Kuitansi belum dapat diterbitkan untuk sementara." diumumkan pembaca layar, tombol terbitkan nonaktif, "Kembali" dan "Tolak Pembayaran" tetap tersedia. Tidak ada TypeError, console error, atau teks "Undefined".

## 6. Perlindungan request langsung
Untuk nominal tidak didukung, teks `Undefined`, `NaN`, bebas, kosong, maupun teks legacy "… Undefined …" ditolak 422 dengan pesan yang sama; tidak ada kuitansi dan status tetap `pending_verification`. Untuk nominal didukung, teks berbeda (termasuk spasi dirapikan) ditolak 422.

## 7. Perubahan assertion (known gap yang ditutup)
| Sebelumnya | Sekarang | Alasan |
|---|---|---|
| `test_currently_any_non_empty_text_is_stored_for_amounts_legacy_terbilang_cannot_express` (20 kasus, diterima) | `test_forged_text_for_amounts_legacy_terbilang_cannot_express_is_rejected_without_writing` (422) | celah ditutup CP6C |
| `test_currently_a_decimal_grand_total_stores_the_legacy_undefined_text_verbatim` | `test_decimal_grand_total_with_the_legacy_undefined_text_is_rejected` | sama |
| `test_currently_the_server_cannot_verify_the_text_for_non_integer_amounts` | `test_free_text_for_non_integer_amounts_is_rejected` | sama |
| `test_currently_a_zero_grand_total_cannot_get_a_receipt_because_the_ui_sends_empty_text` | `test_zero_grand_total_is_held_back_with_the_unavailable_message` | tetap ditolak, kini dengan pesan eksplisit |
| Playwright CP6A (mengharapkan TypeError & "Undefined") | Playwright CP6C desktop + mobile (tanpa crash, panel, tombol nonaktif, axe) | sama |
Matriks karakterisasi PHP↔JS (28) tetap di grup `known-gap` sebagai catatan perilaku legacy.

## 8. Hasil pengujian (commit `067d0be`)
| Suite | Lulus | Gagal | Skipped | Baseline 6B |
|---|---|---|---|---|
| Laravel | 318 (3.142 asersi) | 0 | 0 | 295 (2.885) |
| PostgreSQL concurrency | 21 | 0 | — | 21 |
| PostgreSQL unique constraint | 8 | 0 | — | 8 |
| Playwright penuh | 577 | 0 | 38 | 575 / 38 |
| Playwright mutation | 26 (dua kali berturut-turut) | 0 | 0 | 25 |
| axe | 44/44 + halaman Buat Kuitansi (5 nominal tak didukung, desktop & mobile) | — | — | 44/44 |
| Visual & cetak | 0 baseline berubah; 5 dokumen 0 piksel | — | — | sama |
| build / npm audit / composer audit | lulus / 0 / 0 | — | — | sama |
Database pengembangan (read-only setelah regression): 29 migration, 0 invoice, 0 kuitansi, 2 unique constraint — tidak berubah.

## 9. Kompatibilitas historis
`Invoices/Print.jsx`, `Receipts/Print.jsx`, `LegacyTerbilang`, `LegacyInvoiceCalculator`, dan migration tidak berubah sejak `1610434`; kuitansi lama dicetak dari teks tersimpan (diuji); lima baseline cetak 0 piksel.

## 10. Risiko tersisa
Kuitansi untuk nominal di luar domain tertahan sampai Finance menetapkan format; presisi cast `decimal:2` untuk nominal ≥ ~Rp1 T berpecahan; invoice print tetap memakai fungsi JS sendiri (Trilyun, pembulatan ke bawah, error untuk negatif historis).

## 11. Keputusan Finance yang masih PENDING
Nol, desimal, < Rp1, nominal maksimum, kesamaan teks invoice–kuitansi, perubahan cetak ulang invoice lama. Ejaan: LEGACY. Dokumen historis: PRESERVE.

## 12. Rekomendasi
Setelah format resmi ditetapkan: perluas domain `LegacyTerbilang` (atau fungsi baru) sesuai keputusan, dengan test per kategori; tinjau cast `decimal:2` untuk nominal besar sebagai perubahan terpisah.
