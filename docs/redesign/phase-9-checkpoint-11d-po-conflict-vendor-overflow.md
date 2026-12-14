# Fase 9 · Checkpoint 11D — Konflik Nomor Customer PO & Overflow Nominal PO Vendor (E1 + E7)

## 1. Executive summary

**E1:** nomor Customer PO yang direbut approval lain *setelah* validasi kini menghasilkan error validasi `po_number` yang sama dengan aturan `unique` existing (`The po number has already been taken.`), bukan HTTP 500. Transaksi rollback, sehingga Quotation tetap `pending_customer_approval` dan tidak ada PO parsial. File dokumen PO yang baru disimpan oleh request yang gagal dihapus; file historis tidak disentuh.

**E7:** nominal PO Vendor di atas kapasitas `outbound_pos.amount` `numeric(15,2)` ditolak validasi sebelum menulis apa pun, baik saat create maupun update. Nilai tepat di batas tetap diterima dan tersimpan persis.

Bukti:
- Feature test **11/11** (controller lama 6/11).
- Harness PostgreSQL deterministik **6/6** (kode lama 1/6).
- Audit residual 11A: E1 dan E7 tidak lagi direproduksi.

Tidak ada perubahan schema, constraint, generator nomor, Finance, atau template cetak.

## 2. Root cause E1

`CustomerQuotationController::updateStatus` memvalidasi `po_number` dengan `unique:purchase_orders,po_number` **sebelum** transaksi. Validasi itu melindungi dari nomor yang sudah ada, tetapi tidak dari approval lain yang sedang berjalan. Lock Quotation (10B) bersifat per Quotation, sehingga dua approval untuk Quotation **berbeda** tidak saling mengantre.

Akibatnya insert kedua menunggu entri unik yang belum di-commit milik insert pertama, lalu gagal `23505` (`purchase_orders_po_number_unique`) dan tidak ditangani → HTTP 500.

Dokumen PO disimpan di dalam transaksi (setelah update status, sebelum insert PO), sehingga file itu tertinggal walau DB rollback.

## 3. Lingkup unique

Katalog development (read-only): `purchase_orders_po_number_unique UNIQUE (po_number)`. Nomor PO customer **unik global, lintas customer**, sama dengan aturan validasi. Lingkup ini dipertahankan: tidak diubah menjadi per customer. Pertanyaan bisnisnya dicatat di 11A (P11).

## 4. Penanganan konflik Customer PO

`updateStatus` (hanya method ini):

- Validasi, lock Quotation, pemeriksaan status/PO, update status, penyimpanan dokumen, dan insert PO tidak berubah urutannya.
- Transaksi dibungkus `try/catch (Throwable)`. Setelah rollback:
  1. File dokumen yang disimpan **request ini** dihapus bila ada.
  2. Pemetaan ke error validasi hanya bila `QueryException` adalah pelanggaran unik **khusus kolom nomor PO**: PostgreSQL `23505` dengan pesan memuat `"purchase_orders_po_number_unique"`, atau SQLite `23000` `UNIQUE constraint failed: purchase_orders.po_number`.
  3. Aturan `unique:purchase_orders,po_number` yang sama lalu **dijalankan ulang**. Baris pesaing sudah commit (PostgreSQL baru melapor `23505` setelah pesaing commit), sehingga validator menghasilkan `ValidationException` dengan pesan dan redirect identik dengan validasi normal.
  4. Selain itu, termasuk `23505` dari constraint lain, exception asli dilempar ulang.
- Nomor PO tidak pernah diubah otomatis dan tidak ada retry.
- Pengguna dapat mengirim ulang dengan nomor lain (diuji).

## 5. Cleanup file

| Kondisi | Hasil |
|---|---|
| Validasi gagal (termasuk nomor sudah terpakai) | file belum disimpan; tidak ada yang dihapus |
| Konflik nomor setelah validasi | rollback; file baru request ini dihapus; error validasi |
| `23505` constraint lain / error DB lain / exception lain di transaksi | rollback; file baru dihapus; exception asli dilempar (500) |
| Quotation sudah diproses / hilang (10B) | file belum disimpan |
| Sukses | file dirujuk PO baru |

Cleanup hanya memakai path yang dikembalikan `store()` dalam request yang sama, dan hanya setelah transaksi gagal. File historis, file PO lain, dan file yang sudah ada sebelum request tidak pernah dihapus (diuji: `historis.pdf` milik PO lain dan `lain.pdf` tetap).

**Residual:** bila proses PHP mati di antara `store()` dan rollback, file baru dapat tertinggal (checkpoint file lifecycle).

## 6. Root cause E7

`LogistikOutboundPoController::store`/`update` memvalidasi `amount` dengan `required|numeric|min:0` tanpa batas atas. Kolom `outbound_pos.amount` adalah `numeric(15,2)` (katalog development: precision 15, scale 2). Nilai ≥ 10¹³ lolos validasi lalu ditolak PostgreSQL dengan `22003` → HTTP 500. SQLite tidak menolak karena tidak memberlakukan precision.

## 7. Kapasitas decimal PO Vendor

- **Kapasitas:** `numeric(15,2)` = 13 digit bulat + 2 desimal; maksimum **9.999.999.999.999,99**. PostgreSQL membulatkan input ke 2 desimal (*half away from zero*), jadi `9999999999999.995` menjadi `10000000000000.00` dan overflow.
- **Validasi baru:** `max:9999999999999.99` ditambahkan pada create **dan** update (konstanta `AMOUNT_MAX`). Ini aturan yang sama dengan nominal Finance invoice (Checkpoint 2D).
- **Perbandingan:** `max` Laravel membandingkan dengan `BigNumber` secara **tepat** (bukan float). `9999999999999.99` diterima; `9999999999999.995`, `10000000000000`, `1e14`, dan bilangan 20 digit ditolak.
- **Batas konservatif:** input dengan lebih dari 2 desimal di antara `.99` dan `.995` (misalnya `9999999999999.991`) juga ditolak walau PostgreSQL akan membulatkannya ke bawah.
- **Tidak berubah:** `min:0`, `numeric`, dan `required`. Penyimpanan tetap mengirim string input apa adanya, sehingga tidak ada regresi presisi float.
- **Kolom lain tidak disamakan:** `invoices.*` dan `quotations.total_amount` sudah memiliki penjaga sendiri.

## 8. Feature tests — `tests/Feature/PoConflictVendorOverflowTest.php`

**11/11, 69 asersi** (SQLite in-memory, `Storage::fake`).

| Test | Isi |
|---|---|
| A | Approval normal: PO + dokumen tersimpan & dirujuk, status `approved` |
| B | Nomor sudah terpakai sebelum request → error validasi existing; tanpa PO; tanpa file baru |
| C, D, F, G, H | Nomor direbut approval lain tepat setelah query validasi → error validasi yang **sama**; Quotation tetap pending; tidak ada PO parsial; tepat satu PO bernomor itu; file baru dihapus, `historis.pdf` & `lain.pdf` tetap; kirim ulang dengan nomor lain berhasil |
| E | Pelanggaran unik lain (`quotations.quotation_number`) tetap dilempar asli; error DB lain (`NOT NULL` di `purchase_orders.quotation_id`) tetap dilempar; keduanya membersihkan file baru dan me-rollback status |
| — | Approval tanpa dokumen dan penolakan tidak berubah |
| I, J | PO Vendor 1.500.000,50 dan **9.999.999.999.999,99** diterima; Job Sheet → `in_progress` |
| K | 10¹³, `9999999999999.995`, `1e14`, 20 digit → error `amount`; 0 PO Vendor; Job Sheet tetap `pending` |
| L | Update ke batas diterima; di atas batas ditolak, nilai tetap |
| M | Ketua Logistik, Finance, customer → 403; negatif, non-angka, kosong, vendor tak ada, nomor PO Vendor terpakai → error seperti sebelumnya |
| N | Pembayaran vendor oleh Finance pada nominal batas: `payment_status = paid`, nominal tidak berubah |

**Controller lama: 6/11.** C gagal karena HTTP 500; kedua test E gagal karena file baru tertinggal; K dan L gagal karena nilai di atas kapasitas lolos validasi.

## 9. Konkurensi PostgreSQL deterministik — `tests/Concurrency/pgsql/po-number-race.php`

Lingkungan uji:
- Request HTTP sungguhan, masing-masing di proses dan koneksi terpisah (`residual-audit-worker.php`).
- `production_management_test` PostgreSQL 18.7 privat dengan FK identik development (11 `RESTRICT` setelah 7C/8E/9B, dari schema test tanpa migrator).
- Upload ke direktori sekali pakai.
- Lock wait dibuktikan dengan edge `pg_stat_activity` + `pg_blocking_pids`, tanpa `sleep`.

| Skenario | Bukti tunggu | Hasil |
|---|---|---|
| A — dua Quotation berbeda, nomor PO sama | approval kedua menunggu (`transactionid`) pada `insert into "purchase_orders"` milik approval pertama yang dijeda | pertama 302 → `/purchase-orders`; kedua 302 kembali ke halaman Quotation dengan `po_number: The po number has already been taken.`, **tanpa 500**; tepat 1 PO; Quotation kedua tetap pending; file request kedua dihapus; tidak ada file tak dirujuk |
| B — nomor berbeda | approval kedua selesai saat pertama masih dijeda | keduanya sukses; 2 PO; 2 file dirujuk |
| C1 — trigger gagal (`23514`) pada insert PO setelah dokumen disimpan | — | 500 dengan SQLSTATE asli; Quotation & PO identik; file baru dihapus; `historis.pdf` tetap |
| C2 — trigger `23505` dengan constraint lain (`cp11d_other_unique`) | — | **tidak** dipetakan ke `po_number`: 500 dengan `23505`/`cp11d_other_unique`; rollback; file baru dihapus |
| E7 — kolom `numeric(15,2)` asli | — | batas tersimpan persis `9999999999999.99`; 10¹³, `9999999999999.995`, `1e14` ditolak validasi (0 baris, Job Sheet tetap `pending`); update di atas batas ditolak, nilai tetap; update sah berhasil |
| Z | tanpa `40P01`, tanpa `22003`, trigger uji terhapus | |

**Kode baru 6/6** (`pgsql-po-number-race.json`).

**Kode lama 1/6** (`pgsql-po-number-race-old-code.json`):
- A: 500 `23505` dan file yatim.
- C1/C2: file yatim.
- E7: empat request 500 `22003`.
- Hanya B (perilaku normal) yang lulus.

## 10. Regression

| Suite | Hasil |
|---|---|
| Feature test baru | 11/11 |
| Laravel penuh | 469/469, 3.779 asersi |
| PostgreSQL concurrency / precision / integration | 21/21 · 48/48 · 16/16 |
| Approval 10B / Quotation 10C / Job Sheet 10D / DO 8C / Delete 8B | 8/8 · 8/8 · 8/8 · 10/10 · 19/19 |
| Feasibility 10E / Inquiry 10F / Quotation edit 11B / Invoice payment 11C | 5/5 · 3/3 · 5/5 · 8/8 |
| Upstream RESTRICT 9A / Migration verification 9B | 29/29 · 36/36 |
| Audit residual 11A | E1, E4, E5, E7 **tidak lagi direproduksi**; E2a/E2b, E3, E6 tetap (di luar cakupan) |
| Build | lulus |
| Playwright smoke / print / quality | 55/55 · 5/5 · 431/431 |
| Playwright mutation | 26/26 (termasuk approval customer + PO + dokumen) |

Suite PostgreSQL dijalankan berurutan, tanpa Playwright paralel, pada salinan aplikasi dan instance sekali pakai. Ringkasan: `evidence/phase-9/11d-regression.json`.

## 11. Paritas cetak

Kelima template, `app/Support/Legacy*`, controller Finance, model, dan migration tidak berubah (`git diff` kosong). Playwright `print` 5/5 terhadap baseline terkunci 0 piksel; baseline tidak diperbarui.

## 12. Verifikasi development

Hanya `php tests/Preflight/upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data identik dengan snapshot.

Query read-only tambahan: katalog kolom/constraint (`numeric(15,2)`, kedua unique `po_number`), 0 PO customer, 0 PO Vendor, 0 nominal di atas batas. Tidak ada request tulis.

## 13. Risiko residual

- File baru dapat tertinggal bila proses PHP mati sebelum rollback (file lifecycle, 11A §4).
- Nomor **PO Vendor** (`outbound_pos_po_number_unique`) memakai pola validasi-sebelum-transaksi yang sama. Balapan nomor PO Vendor masih dapat menjadi 500 (11A P3; tidak diperbaiki, di luar E1/E7).
- Batas `max` bersifat konservatif untuk input dengan lebih dari 2 desimal antara `.99` dan `.995` (§7).
- Keunikan global nomor PO customer lintas customer tetap aturan existing (keputusan bisnis 11A P11).
- E2, E3, E6 belum diperbaiki.

## 14. Status production

Tidak diakses. Tidak ada migration, rollback, push, atau deploy.

## 15. Commit lokal

Commit "fix: controlled customer PO number conflicts and vendor PO amount capacity (CP11D)" (basis `0313d9e`). Hash dicatat di laporan akhir.
