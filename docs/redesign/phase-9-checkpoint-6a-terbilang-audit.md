# Fase 9 · Checkpoint 6A — Audit Terbilang Finance (AUDIT-ONLY)

Tidak ada implementasi, rumus, template cetak, data, atau schema yang diubah. Format resmi menunggu keputusan Finance Polman.

## 1. Peta alur
| Tahap | Kuitansi | Invoice |
|---|---|---|
| Nominal | `invoices.grand_total` (dihitung server oleh `LegacyInvoiceCalculator`, CP2B) | sama |
| Konversi angka → kata | **JS** `terbilang()` + `toTitleCase()` di `Finance/Receipts/Create.jsx` (saat form dibuka): `amountVal > 0 ? toTitleCase(terbilang(amountVal)) + " Rupiah" : ""` | **JS terpisah** `terbilang()` + `capitalize()` di `Finance/Invoices/Print.jsx` (saat cetak): `capitalize(terbilang(Math.floor(Number(grand_total) \|\| 0)).replace(/\s+/g,' ').trim()) + ' Rupiah'` |
| Validasi | `FinanceReceiptController@store`: `amount_text required|string`; bila `LegacyTerbilang::text(grand_total)` ≠ null → wajib sama persis (422), lalu teks server disimpan; bila null → teks browser diterima (perilaku lama) | tidak ada (tidak disimpan) |
| Penyimpanan | `receipts.amount_text` (teks tetap) | tidak disimpan; dihitung ulang setiap cetak |
| Tampilan/cetak | `Finance/Receipts/Print.jsx` menampilkan `receipt.amount_text` tersimpan | dihitung saat render |
`LegacyTerbilang` (PHP) adalah kembaran **implementasi kuitansi**, bukan implementasi invoice.

## 2. Tabel input → output aktual (dari kode sumber, `tests/Fixtures/terbilang-legacy-matrix-js.json`)
| Input | Kuitansi (JS) | Invoice cetak (JS) | PHP `LegacyTerbilang` |
|---|---|---|---|
| −1500, −0,5 | `""` | **TypeError** (halaman cetak gagal) | null |
| 0 | `""` | `" Rupiah"` | null |
| 0,01 / 0,5 / 0,99 | **TypeError** (halaman kuitansi gagal) | `" Rupiah"` | null |
| 1 | Satu Rupiah | Satu Rupiah | Satu Rupiah |
| 1,5 | **TypeError** | Satu Rupiah | null |
| 12,34 | Undefined Belas Rupiah | Dua Belas Rupiah | null |
| 21 / 100 / 1000 / 1001 | identik ketiganya | identik | identik |
| 1.500.000 | Satu Juta Lima Ratus␣␣Ribu Rupiah (spasi ganda) | Satu Juta Lima Ratus Ribu Rupiah | = kuitansi |
| 20.000.000 | Dua Puluh␣␣Juta Rupiah | Dua Puluh Juta Rupiah | = kuitansi |
| 1.234.567.890.123 | … **Triliun** … Puluh␣␣Ribu … | … **Trilyun** … | = kuitansi |
| 999.999.999.999.999 | teks lengkap | teks lengkap | = kuitansi |
| ≥ 10^15 (10^15, 10^16, 10^21) | `" Rupiah"` | `" Rupiah"` | null |
| 4.110,89 | Empat Ribu Seratus Undefined Rupiah | Empat Ribu Seratus Sepuluh Rupiah | null |
| 1.933.788,72 | … Delapan Puluh Undefined Rupiah | … Delapan Puluh Delapan Rupiah | null |
| "4956250.00" | teks benar | teks benar | teks benar |
| NaN / "abc" / null | `""` | `" Rupiah"` | null |
| Infinity | `" Rupiah"` | `" Rupiah"` | null |

## 3. Error kuitansi < Rp1 (dan desimal < Rp12)
- **Lokasi:** frontend, `Receipts/Create.jsx` → `terbilang(x)` mengembalikan `undefined` untuk `0 < x < 12` non-bulat (`simpan[0.5]`), lalu `toTitleCase(undefined)` → `TypeError: Cannot read properties of undefined (reading 'replace')` saat render.
- **Waktu:** sebelum penyimpanan — form tidak pernah tampil, jadi tidak ada request dan **tidak ada data parsial**; cetak tidak terdampak karena kuitansi tidak bisa dibuat.
- **Dampak:** invoice tersebut tidak dapat diberi kuitansi lewat UI (alur macet), bukan kehilangan data.
- **Keterjangkauan dengan validasi CP2D:** nominal ≥ 0 dan DP ≤ Sub Total, jadi Grand Total < 1 terjadi bila DP penuh + diskon/ongkir < Rp1, atau produk bernilai sangat kecil. Grand Total **= 0** (DP penuh tanpa diskon/ongkir) membuat UI mengirim `amount_text = ""` → ditolak validasi `required` → kuitansi juga tidak bisa dibuat.
- **Reproduksi aman:** Playwright `mutation` (E2E SQLite) "CP6A terbilang kuitansi" (Rp0,50 dan Rp1,50 → TypeError; Rp4.110,89 → "Undefined"; tidak ada kuitansi) dan Laravel `TerbilangCharacterizationTest` (grup `known-gap`).

## 4. Paritas PHP ↔ JavaScript
- PHP vs JS kuitansi: **11 identik, 0 berbeda**, 17 input dikembalikan `null` oleh PHP (negatif, nol, desimal, < 1, ≥ 10^15, tidak valid) sehingga server menerima teks browser apa adanya. Tidak ada perbedaan tersembunyi.
- 41 kasus integer sebelumnya (`legacy-terbilang-js.json`) tetap identik.
- **JS kuitansi vs JS invoice berbeda** untuk nominal yang sama: spasi ganda vs tunggal, "Triliun" vs "Trilyun", desimal ("Undefined" vs dibulatkan ke bawah), negatif (kosong vs error), nol (kosong vs " Rupiah"). Akibatnya invoice dan kuitansi untuk transaksi yang sama dapat menampilkan terbilang yang berbeda.

## 5. Dampak dokumen
- **Kuitansi historis:** teks tersimpan dicetak apa adanya; perubahan format kelak **tidak** mengubah kuitansi lama kecuali ada migrasi data (tidak diusulkan).
- **Invoice historis:** terbilang dihitung ulang setiap cetak — perubahan fungsi invoice **akan** mengubah cetak ulang invoice lama.
- Data uji: seed E2E memakai teks kuitansi huruf kecil ("Lima juta … rupiah") — dibuat saat redesign, **bukan** bukti format resmi. Baseline cetak bergantung pada teks seed tersebut.
- Dev PostgreSQL: 0 kuitansi (tidak ada data historis untuk ditinjau).

## 6. Risiko perubahan
Mengubah fungsi invoice mengubah cetak ulang invoice lama (perlu keputusan apakah boleh); menyamakan fungsi kuitansi dengan invoice mengubah teks kuitansi baru (spasi, ejaan); validasi server untuk desimal mengharuskan format pecahan disepakati dulu; baseline cetak (5 dokumen) harus tetap 0 piksel untuk data lama.

## 7. Alternatif format (untuk keputusan Finance — tidak dipilih)
| Topik | Perilaku lama | Alternatif yang mungkin |
|---|---|---|
| Nol | kuitansi kosong (ditolak), invoice " Rupiah" | "Nol Rupiah" · tetap tidak boleh diterbitkan |
| Pecahan | kuitansi "Undefined"/error, invoice dibulatkan ke bawah | "… Rupiah Lima Puluh Sen" · bulatkan (ke bawah/terdekat) sebelum dikonversi · tolak nominal berpecahan |
| < Rp1 | kuitansi error | "Lima Puluh Sen" · tolak |
| Maksimum | ≥ 10^15 → " Rupiah" | batas = kapasitas kolom (9.999.999.999.999,99) dengan pesan jelas |
| Negatif | kuitansi kosong, invoice error | tolak (sudah dicegah validasi CP2D untuk invoice baru) |
| Ejaan | "Milyar", "Triliun" (kuitansi) / "Trilyun" (invoice) | KBBI: "Miliar", "Triliun" · pertahankan ejaan lama |
| Huruf & spasi | Title Case, spasi ganda (kuitansi); spasi tunggal (invoice) | Title Case satu spasi · huruf kecil · pertahankan |
| Sumber kebenaran | browser (kuitansi), cetak (invoice) | satu fungsi server untuk keduanya |

**Rekomendasi teknis (bukan keputusan bisnis):** satu implementasi terbilang di server untuk invoice dan kuitansi, dengan ejaan/spasi/pecahan sesuai keputusan Finance; kuitansi lama tetap memakai teks tersimpan.

## 8. Pertanyaan untuk Finance Polman
1. Bagaimana nol ditulis, dan bolehkah kuitansi Rp0 diterbitkan?
2. Bagaimana pecahan rupiah ditulis ("sen", dibulatkan, atau dilarang)?
3. Jika dibulatkan: ke bawah atau ke terdekat, dan pada tahap mana?
4. Bagaimana nominal < Rp1 diperlakukan?
5. Nominal maksimum yang harus didukung?
6. Ejaan resmi: "Milyar/Miliar", "Triliun/Trilyun"?
7. Huruf kapital & spasi: Title Case satu spasi, atau format lain?
8. Haruskah invoice dan kuitansi memakai teks yang persis sama?
9. Bolehkah cetak ulang invoice lama berubah teks terbilangnya?

## 9. Rencana implementasi setelah format disetujui (Checkpoint 6B)
1. Bekukan output lama sebagai fixture (sudah: `terbilang-legacy-matrix-js.json`, `legacy-terbilang-js.json`).
2. Implementasi satu fungsi server sesuai format resmi + test per kategori (nol, < 1, pecahan, satuan … triliun, maksimum, negatif, tidak valid).
3. Kuitansi: server menghasilkan `amount_text` untuk semua nominal valid (form hanya menampilkan); invoice: dipakai saat cetak bila disetujui, dengan keputusan eksplisit soal cetak ulang invoice lama.
4. Kuitansi lama tidak diubah; baseline cetak untuk data lama tetap 0 piksel; ubah test `known-gap` CP6A menjadi test persyaratan.
