# Fase 9 · Checkpoint 6B — Rancangan Safe Rendering & Kompatibilitas Terbilang (DESIGN-ONLY)

Tidak ada kode aplikasi, algoritma terbilang, rumus, template cetak, data, atau schema yang diubah. Keputusan sementara pemilik proyek: nol **PENDING**, desimal **PENDING**, < Rp1 **PENDING**, maksimum **PENDING**, ejaan **LEGACY**, dokumen historis **PRESERVE**.

## 1. Ringkasan rancangan
Batasi pembuatan terbilang kuitansi pada **domain yang sudah didefinisikan legacy** — bilangan bulat `1 ≤ n < 10^15` (persis domain `LegacyTerbilang`), dengan output identik. Di luar domain itu, terbilang dinyatakan **"belum tersedia"** (bukan "nominal tidak sah"): halaman tidak crash, menampilkan pesan yang dapat diakses, tombol terbitkan dinonaktifkan, dan server menolak penyimpanan teks apa pun untuk nominal tersebut. Invoice print tidak disentuh.

## 2. Akar masalah TypeError
`Receipts/Create.jsx` → `terbilang(angka)` memakai `simpan[angka]` untuk `angka < 12`. Indeks non-bulat (mis. `0.5`, `1.5`) menghasilkan `undefined`:
- bila panggilan **teratas** sudah `< 12` non-bulat → fungsi mengembalikan `undefined` → `toTitleCase(undefined).replace` → **TypeError saat render** (komponen gagal, halaman kosong);
- bila sisa pecahan muncul di **rekursi** (mis. `4110.89 % 10 = 0.89…`) → `"… " + undefined` → string `"undefined"` → Title Case → **"Undefined"**.
Penjaga `amountVal > 0` membuat 0, negatif, `NaN` → `""`; `Infinity` → `" Rupiah"`. Kolom `decimal(15,2)` maksimum 9.999.999.999.999,99 < 10^15, sehingga kategori **≥ 10^15 tidak dapat terjadi** untuk nominal tersimpan (hanya input tidak valid).

## 3. Rancangan safe rendering (halaman Buat Kuitansi)
**Domain didukung:** `Number.isFinite(n) && Number.isInteger(n) && n >= 1 && n < 1e15` → panggil `terbilang()` lama tanpa perubahan → output identik (41 kasus paritas + matriks CP6A).
**Di luar domain:** `amount_text` = `null`; tidak memanggil `terbilang()`.

| Elemen | Perilaku diusulkan |
|---|---|
| Nominal | tetap ditampilkan `Money` apa adanya — tanpa pembulatan, tanpa diubah menjadi nol |
| Field "Uang Sejumlah (Terbilang)" | diganti panel `role="status"` + `aria-live="polite"` (token `status-warning-*`) |
| Pesan | "Terbilang untuk nominal Rp X belum dapat dibuat otomatis karena format resminya belum ditetapkan Finance. Kuitansi belum dapat diterbitkan untuk saat ini; tidak ada data yang disimpan." |
| Tombol "Terbitkan Kuitansi" | `disabled` + `aria-describedby` ke pesan |
| Tombol "Kembali" & "Tolak Pembayaran" | tetap aktif (penolakan pembayaran tidak bergantung terbilang) |
| Cakupan | tanpa stack trace; tidak menyalahkan pengguna; responsif 390–1440 px; fokus dan target sentuh sesuai design system |
Pemisahan konsep: **kegagalan konversi** (terbilang belum tersedia) ≠ **kelayakan penerbitan** (status `pending_verification`, nominal = Grand Total, `payment_for` server) — keduanya dicek dan dilaporkan terpisah.

**Opsi implementasi:**
- **A (minimal, frontend):** penjaga domain di `Receipts/Create.jsx`, memanggil fungsi lama tanpa diubah. Tidak ada prop backend baru.
- **B (sumber tunggal, server):** `FinanceReceiptController@create` mengirim prop `amountText = LegacyTerbilang::text(grand_total)` (null di luar domain); halaman tidak lagi menghitung terbilang. Lebih kuat (browser tidak pernah menghitung), tetapi **menambah prop backend → perlu persetujuan**.

## 4. Rancangan validasi server
Di `FinanceReceiptController@store`, setelah lock & pengecekan status/nominal yang ada:
1. `$expected = LegacyTerbilang::text((float) $locked->grand_total)`.
2. **Bila `null`** (0, < 1, pecahan, negatif historis, ≥ 10^15) → tolak 422 `amount_text`: "Terbilang untuk nominal ini belum tersedia; kuitansi belum dapat diterbitkan." Tidak ada data yang ditulis (transaksi di-rollback). Ini menutup request langsung dengan `""`, `"Undefined"`, `"NaN"`, teks arbitrer, atau teks legacy "… Undefined …".
3. **Bila tidak null** → perilaku sekarang dipertahankan: wajib sama persis, lalu teks server disimpan.
Tanpa kebijakan pembulatan atau batas maksimum baru; penolakan bersifat **sementara** sampai keputusan Finance (pesan tidak menyatakan nominal tidak sah). Konsekuensi yang perlu disetujui: kuitansi untuk Grand Total berpecahan **tidak dapat diterbitkan** sampai format desimal diputuskan (hari ini dapat terbit dengan teks "Undefined").

## 5. Strategi kompatibilitas historis
- **Kuitansi lama:** `Receipts/Print.jsx` mencetak `receipts.amount_text` tersimpan; rancangan tidak menyentuh penyimpanan maupun cetak → teks lama (termasuk "Undefined" bila pernah ada) tetap identik. Tidak perlu pembeda lama/baru.
- **Invoice lama:** terbilang dihitung ulang saat cetak; **fungsi invoice print tidak diubah** → cetak ulang identik. Bila kelak fungsi invoice perlu diubah, alternatif pembeda: (1) tetap tidak diubah; (2) tanggal batas via konfigurasi (tanpa schema, rentan salah konfigurasi); (3) kolom `invoices.amount_text` diisi saat terbit (migration + backfill dengan fungsi lama) — semua butuh persetujuan terpisah.
- **Baseline cetak:** lima dokumen tetap 0 piksel (data seed tidak berubah; nominal seed bulat).

## 6. Dampak
| Dokumen | Nominal bulat 1 … < 10^15 | Di luar domain |
|---|---|---|
| Kuitansi baru | identik dengan sekarang | tidak crash; belum dapat diterbitkan (sebelumnya crash / "Undefined" / ditolak karena kosong) |
| Kuitansi lama | tidak berubah | tidak berubah |
| Invoice (cetak) | tidak berubah | tidak berubah (termasuk error cetak untuk nominal negatif historis — dicatat, tidak diperbaiki) |
| Rumus Finance | tidak berubah | tidak berubah |

## 7. File yang nantinya diubah (CP6C)
- `resources/js/Pages/Finance/Receipts/Create.jsx` — penjaga domain + panel status + tombol nonaktif (opsi A), atau konsumsi prop `amountText` (opsi B).
- `app/Http/Controllers/FinanceReceiptController.php` — penolakan 422 untuk kategori null di `store`; (opsi B) prop di `create`.
- Test: `TerbilangCharacterizationTest`, `TerbilangDirectRequestCharacterizationTest` (known-gap → persyaratan), `InvoiceSecurityTest`, mutation `CP6A`.
Tidak diubah: `LegacyTerbilang`, `LegacyInvoiceCalculator`, `Invoices/Print.jsx`, `Receipts/Print.jsx`, schema, data.

## 8. Test plan
| Kasus | Legacy benar (dipertahankan) | Known gap (hari ini) | Persyaratan CP6C (menunggu persetujuan) |
|---|---|---|---|
| Nominal bulat valid (41 + matriks) | identik JS↔PHP ✅ ada | — | tetap identik |
| Teks palsu untuk nominal bulat | ditolak 422 ✅ ada | — | tetap ditolak |
| Rp0 | teks kosong ditolak ✅ ada | teks "Undefined"/arbitrer diterima ✅ ada | halaman tampil pesan, tombol nonaktif; server 422 "belum tersedia" |
| Rp0,50 · Rp1,50 | — | halaman TypeError ✅ ada (Playwright); teks arbitrer diterima ✅ ada | tidak crash; pesan; server 422 |
| Rp12,34 · Rp4.110,89 | — | "Undefined" tampil & tersimpan ✅ ada | tidak memanggil `terbilang`; pesan; server 422 |
| Negatif (historis) | — | halaman: teks kosong; cetak invoice TypeError (Node) ✅ ada | kuitansi: pesan + 422; invoice print tidak diubah |
| ≥ 10^15 / tidak valid | — | " Rupiah" (Node) ✅ ada | di luar domain → pesan + 422 (tidak dapat tersimpan karena batas kolom) |
| Request langsung "Undefined"/"NaN"/arbitrer | — | diterima untuk kategori null ✅ ada (20 kasus) | 422, tanpa data parsial |
| Dokumen historis | cetak kuitansi memakai teks tersimpan ✅ ada; baseline cetak 0 piksel ✅ ada | — | tetap identik |
| Aksesibilitas | — | — | axe 0 pelanggaran pada halaman dengan panel; pesan diumumkan; tombol nonaktif dijelaskan |
Test known-gap lama **tidak dihapus**: saat CP6C diterapkan, setiap test known-gap yang tertutup diganti test penolakan dengan nama baru, dan perubahan ekspektasi dicatat.

## 9. Risiko regresi
- Kuitansi berpecahan yang hari ini bisa terbit (dengan "Undefined") menjadi tertahan — perlu persetujuan eksplisit dan komunikasi ke Finance.
- Kesalahan batas domain (mis. `Number.isInteger` pada string `"4956250.00"`) — wajib konversi `Number()` seperti kode lama dan diuji dengan nilai string dari props.
- Opsi B menambah prop; bila frontend dan server memakai domain berbeda akan muncul pesan yang tidak konsisten → satu definisi domain (server) lebih aman.
- Baseline visual halaman Buat Kuitansi tidak berubah untuk data seed (nominal bulat); panel baru hanya muncul di kasus luar domain.

## 10. Keputusan Finance yang masih PENDING
Nol, pecahan/desimal, < Rp1, nominal maksimum, apakah invoice & kuitansi harus memakai teks identik, dan apakah cetak ulang invoice lama boleh berubah. Ejaan: **LEGACY** (diputuskan). Dokumen historis: **PRESERVE** (diputuskan).

## 11. Usulan implementasi minimal CP6C
1. **Frontend (opsi A):** penjaga domain + panel status + tombol terbitkan nonaktif di `Receipts/Create.jsx`; fungsi `terbilang()` tidak diubah.
2. **Server:** 422 "belum tersedia" bila `LegacyTerbilang::text()` = null; perilaku nominal bulat tidak berubah.
3. **Test:** ubah known-gap yang tertutup menjadi test persyaratan (Laravel + Playwright `mutation`); jalankan regression penuh; pastikan 0 perubahan baseline cetak.
Keputusan yang dibutuhkan untuk mulai CP6C: (a) setuju menahan sementara kuitansi untuk nominal di luar domain; (b) opsi A atau B.
