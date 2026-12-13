# Fase 9 · Checkpoint 11B — Imutabilitas Quotation yang Disetujui & Hardening Edit Konkuren (E4)

## 1. Executive summary

`DpbQuotationController::update` kini mengunci baris Quotation di dalam transaksi dan memutuskan kelayakan edit dari **baris terkunci terbaru**. Akibatnya, form edit DPB yang basi tidak lagi dapat mengubah Quotation yang sudah disetujui customer dan memiliki Customer PO.

Edit dan approval customer (10B) kini mengantre pada lock baris yang sama:
- **Edit lebih dahulu:** customer menyetujui versi hasil edit.
- **Approval lebih dahulu:** edit ditolak dengan pesan yang sudah ada, `Quotation yang sudah disetujui tidak dapat diubah.`, dan produk, total, nomor, catatan, serta PO tidak berubah.

Bukti utama:
- Feature test **10/10**. Pada controller lama: 7/10.
- Harness PostgreSQL deterministik **5/5**. Pada kode lama: 2/5, mereproduksi E4.
- Audit residual 11A: E4 tidak lagi dapat direproduksi.

Hanya satu method controller yang diubah. Approval customer, Finance, schema, dan template cetak tidak disentuh.

## 2. Root cause E4

Alur lama:
1. Status diperiksa pada **model route-binding**.
2. Validasi dan verifikasi produk dijalankan.
3. Di dalam transaksi, `$quotation->update(...)` dipanggil pada model yang sama **tanpa membaca ulang dan tanpa lock**.

Approval yang commit di antara langkah 1 dan 3 tidak terlihat. Update tetap menulis produk, total, nomor, catatan, dan syarat bayar ke Quotation yang sudah `approved` dengan PO. Status tidak ikut tertulis karena dirty tracking Eloquent menganggap `pending_customer_approval` tidak berubah dari snapshot basi.

Bukti bahwa ini bukan teori:
- **Kode lama, skenario B:** edit sempat menunggu row lock approval saat `UPDATE` (`transactionid`), lalu tetap menimpa. Quotation `approved` menjadi Rp1.500.000.
- **Kode lama, skenario C2:** interleaving 11A terulang persis.

Temuan tambahan pada kode lama: bila Quotation dihapus setelah route binding, `UPDATE` memengaruhi 0 baris, tetapi respons tetap **sukses palsu** (`Quotation berhasil diperbarui.`).

## 3. Perubahan kode

Satu-satunya file aplikasi yang diubah adalah `app/Http/Controllers/DpbQuotationController.php`, method `update`:

- **Pre-check lama dipertahankan.** Status pada model binding, dengan pesan dan redirect yang sama, tetap diperiksa sebelum validasi. Urutan respons untuk keadaan yang sudah segar (status sudah final sebelum request) tidak berubah.
- **Validasi tidak berubah.** Aturan validasi, termasuk `unique` nomor, `verifiedProducts`, perhitungan `total_amount` (Σ `total_price`, disimpan via `DecimalColumnParam::fromFloat`), dan `guardTotalOverflow` (hanya `22003` `total_amount`) identik.
- **Keputusan dari baris terkunci.** Di dalam `DB::transaction`: `Quotation::whereKey(id)->lockForUpdate()->first()`, lalu:
  - `null` → `Quotation sudah tidak tersedia.` (pesan missing yang sama dengan `destroy` 8B);
  - status bukan `pending_customer_approval`/`rejected`, **atau** sudah ada Customer PO → `Quotation yang sudah disetujui tidak dapat diubah.` (pesan yang sudah ada);
  - selain itu → update pada baris terkunci dengan kolom yang sama seperti sebelumnya.
- **Pesan sukses dari baris terkunci.** `Revisi Quotation berhasil disimpan dan dikirim ulang ke Customer.` dipakai bila baris terkunci berstatus `rejected`, dan `Quotation berhasil diperbarui.` untuk pending.
- **Closure biasa, bukan arrow function.** Arrow function `fn` menangkap variabel *by value* sehingga hasil keputusan tidak sampai ke luar. Masalah ini ditemukan oleh feature test saat implementasi.
- **Tidak ada catch database baru.** Error lain dilempar seperti sebelumnya.

`edit()` (GET halaman form) tidak diubah karena hanya membaca. `CustomerQuotationController::updateStatus` tidak diubah; tidak ada kebutuhan teknis untuk itu.

## 4. Locking & transaction boundary

| Jalur | Urutan dalam transaksi |
|---|---|
| Edit DPB (11B) | quotations(Q) `FOR UPDATE` → cek status + PO → `UPDATE` Q |
| Approval customer (10B) | quotations(Q) `FOR UPDATE` → cek status + PO → `UPDATE` Q → insert PO (`KEY SHARE` pada Q, sudah dipegang) |
| Hapus Quotation (8B) | quotations(Q) `FOR UPDATE` → cek status + PO → delete |

Ketiganya mengunci satu baris yang sama sebagai langkah pertama, sehingga tidak ada inversi atau siklus deadlock. Insert PO dari jalur mana pun (termasuk SQL langsung) memerlukan `KEY SHARE` pada Q yang berkonflik dengan `FOR UPDATE`. Karena itu pemeriksaan PO di bawah lock tidak dapat disalip.

Query di luar lock:
- Pre-check status pada model binding.
- Validasi `unique` nomor (`select count(*) …`). Balapan nomor antar-Quotation termasuk keluarga E3 dan berada di luar cakupan 11B.

Tidak ada penulisan sebelum status terbaru diperiksa.

## 5. Status preservation

- **Status yang boleh diedit:** `pending_customer_approval` dan `rejected`, sama seperti sebelumnya.
- **Hasil edit:** `pending_customer_approval` dan `rejection_reason = null`, sama seperti sebelumnya. Tidak ada status transition baru.
- **Pemeriksaan Customer PO:** baru pada endpoint ini, tetapi menyamakan aturan yang sudah berlaku di approval 10B ("sudah diproses") dan delete 8B ("tidak dapat dihapus"). Keadaan "pending tetapi punya PO" hanya mungkin lewat SQL langsung.
- **Otorisasi tidak berubah:** `role:staff_dpb`. Ketua DPB, Finance, PPC, Logistik, dan customer mendapat 403; tamu diarahkan ke login.

## 6. Verifikasi integritas data

Setiap penolakan dibandingkan dengan **snapshot seluruh baris** `quotations` ditambah seluruh baris `purchase_orders` Quotation tersebut, sebelum dan sesudah request (`assertSame`). Harness PostgreSQL memeriksa status, nomor, produk (JSON lengkap), `total_amount`, catatan, syarat bayar, dan daftar nomor PO.

Pada setiap penolakan (B, C1, C2), keadaannya **identik** dengan hasil approval: `approved`, produk asli, Rp1.000.000,00, satu PO.

## 7. Feature tests — `tests/Feature/DpbQuotationEditRaceTest.php`

**10/10, 52 asersi** (SQLite in-memory).

| Test | Isi |
|---|---|
| A + I | Edit pending yang sah: nomor, produk, catatan, syarat bayar tersimpan; total desimal 3 × 3.333,33 + 10 × 1.250,5 = **22.504,99** (formula sama) |
| — | Revisi Quotation `rejected` tetap dikirim ulang (`pending`, alasan dihapus, pesan revisi) |
| B + J | Sudah approved + PO sebelum request → pesan lama; snapshot identik |
| C + J | Approved + PO **setelah route binding** (model terikat masih pending) → ditolak pada baris terkunci; data asli |
| D + J | Pending tetapi sudah punya PO → ditolak; snapshot identik |
| E | Dihapus sebelum binding → 404; dihapus setelah binding → `Quotation sudah tidak tersedia.` |
| F | Ketua DPB, Finance, PPC, Logistik, customer → 403; tamu → login; data tetap |
| G + H | Nomor kosong/terpakai, produk kosong, qty 0, total baris ≠ qty × harga → error validasi yang sama; data tetap |
| K | Error database lain (`NOT NULL` asli, SQLSTATE `23000`) tetap dilempar; baris di-rollback |
| L | Setelah edit pending, approval customer tetap berjalan (PO terbit, produk hasil edit); edit berikutnya ditolak |

**Pada controller lama:** 7/10. C gagal karena edit basi tersimpan, D gagal, dan E-setelah-binding gagal karena sukses palsu.

## 8. Hasil konkurensi deterministik — `tests/Concurrency/pgsql/quotation-edit-race.php`

Lingkungan uji:
- Request HTTP sungguhan lewat kernel Laravel, masing-masing di proses dan koneksi PostgreSQL terpisah (`residual-audit-worker.php`).
- Database `production_management_test` pada instance PostgreSQL 18.7 privat. FK-nya identik dengan development setelah 7C/8E/9B: 11 `RESTRICT` tervalidasi, dibuat dari schema test tanpa menjalankan migrator.
- Request pertama dijeda dengan advisory gate setelah query yang dipilih. Lock wait dibuktikan dengan edge di `pg_stat_activity` + `pg_blocking_pids`, tanpa `sleep` sebagai bukti.

| Skenario | Lock wait | HTTP / flash | Status akhir | Produk & total | Customer PO |
|---|---|---|---|---|---|
| A — edit dulu | approval menunggu `select … "id" = $1 … for update` milik edit (`transactionid`) | edit 302 `Quotation berhasil diperbarui.`; approval 302 → `/purchase-orders` `Penawaran disetujui! …` | `approved` | hasil edit, 1.500.000,00 | 1 |
| B — approval dulu | edit menunggu `select … "quotations"."id" = $1 … for update` milik approval | approval 302 sukses; edit 302 → `/dpb/quotations` `Quotation yang sudah disetujui tidak dapat diubah.` | `approved` | asli, 1.000.000,00 | 1 |
| C1 — form basi | — (berurutan: GET edit 200 saat pending → approval → PATCH form lama) | approval sukses; edit ditolak (pesan lama) | `approved` | asli | 1 |
| C2 — interleaving E4 11A | edit dijeda setelah binding + validasi, approval selesai | approval sukses; edit ditolak pada baris terkunci | `approved` | asli | 1 |
| Z | tanpa `40P01`, tanpa HTTP 500, tanpa SQLSTATE, 0 PO yatim | | | | |

**Kode baru 5/5** (`pgsql-quotation-edit-race.json`).

**Kode lama 2/5** (`pgsql-quotation-edit-race-old-code.json`):
- **A:** edit lama tidak pernah mengunci baris, sehingga tidak ada antrean.
- **B:** edit menunggu row lock approval saat `UPDATE`, lalu menimpa menjadi Rp1.500.000.
- **C2:** E4 terulang.

Database dikosongkan setelah setiap run.

## 9. Regression

| Suite | Hasil |
|---|---|
| Feature test baru | 10/10 |
| Laravel penuh | 447/447, 3.649 asersi |
| PostgreSQL concurrency (`run.php`) | 21/21 |
| Approval race 10B / Quotation creation 10C / Job Sheet 10D / DO 8C | 8/8 · 8/8 · 8/8 · 10/10 |
| Delete race 8B | 19/19 |
| Precision / PostgreSQL integration | 48/48 · 16/16 |
| Upstream RESTRICT 9A / Migration verification 9B | 29/29 · 36/36 |
| Feasibility 10E / Customer Inquiry 10F | 5/5 · 3/3 |
| Audit residual 11A | E4 **tidak lagi direproduksi**; E1–E3, E5–E7 tetap (di luar cakupan) |
| Build | `npm run build` lulus |
| Playwright smoke / print | 55/55 · 5/5 (termasuk halaman Quotation DPB & customer) |
| Playwright quality | 430/431 — lihat catatan |
| Playwright mutation | 26/26, termasuk buat Quotation DPB, approval customer + PO, penolakan customer, hapus Quotation |

Suite PostgreSQL lama dijalankan **berurutan** (tanpa Playwright paralel) pada salinan aplikasi dan instance PostgreSQL sekali pakai. Apply/rollback 7C/8E/9B internal suite-suite itu hanya terjadi di salinan tersebut.

**Catatan Playwright quality.** Satu kegagalan: `public.spec.js:66` (dialog RFQ di halaman landing publik), pelanggaran axe `color-contrast`. Kegagalan ini **tidak terkait** 11B:
- Halaman itu tidak memakai controller DPB, dan tidak ada perubahan frontend.
- Dijalankan berulang 10× pada controller baru gagal 6/10. Pada controller **sebelum 11B** gagal 7/10, dengan target `.eyebrow`/`select-value`.

Ini masalah intermiten yang sudah ada (kemungkinan axe mengukur saat transisi dialog). Tidak diperbaiki di checkpoint ini dan dicatat sebagai residual. Ringkasan ada di `evidence/phase-9/11b-regression.json`.

## 10. Verifikasi development

Hanya `php tests/Preflight/upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data identik dengan snapshot. Tidak ada request tulis ke development.

## 11. Risiko residual

- Perlindungan berlaku untuk jalur aplikasi yang mengunci Quotation. Update SQL langsung tidak dibatasi; tidak ada constraint/trigger imutabilitas di database.
- Validasi `unique` nomor tetap di luar transaksi. Dua edit yang mengganti nomor ke nilai yang sama, atau edit vs pembuatan Quotation baru, dapat berakhir `23505` → 500 (keluarga E3/P3, checkpoint 11C/11D).
- Pola stale-write serupa (potensi P6) pada edit Job Sheet, Delivery Order, dan PO Vendor belum diperbaiki.
- Tidak ada workflow koreksi admin untuk Quotation yang sudah disetujui. Ini sesuai batasan checkpoint.
- Intermiten axe `color-contrast` pada dialog RFQ landing (§9).

## 12. Status E5

**Belum diperbaiki.** `CustomerInvoiceController::pay` masih tanpa lock: invoice yang sudah lunas dapat kembali `pending_verification` dan bukti terverifikasi tidak lagi dirujuk. Audit residual setelah 11B masih mereproduksinya. Perbaikan memerlukan checkpoint terpisah dengan persetujuan karena menyentuh alur Finance.

## 13. Status production

Tidak diakses. Tidak ada migration, rollback, push, atau deploy.

## 14. Commit lokal

Commit "fix(dpb): refuse stale quotation edits on the locked row (CP11B)" (basis `7e733cc`). Hash dicatat di laporan akhir.
