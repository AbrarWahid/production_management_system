# Fase 9 · Checkpoint 11C — Hardening Race Bukti Pembayaran Invoice & Kuitansi (E5)

## 1. Executive summary

`CustomerInvoiceController::pay` kini mengunci baris Invoice di dalam transaksi dan memutuskan dari **baris terkunci terbaru**. Ketiga jalur Finance (kuitansi, verifikasi DP, tolak) sudah mengambil lock yang sama, sehingga upload customer dan tindakan Finance pada satu Invoice kini saling mengantre.

Invoice yang sudah `paid`, atau yang sudah memiliki kuitansi, tidak lagi dapat:
- kembali ke `pending_*`;
- mengganti bukti yang diverifikasi;
- menerima file baru.

File baru ditulis hanya setelah pemeriksaan status final. Bila database gagal, hanya file baru milik request itu yang dihapus. File bukti lama yang diganti (belum pernah diverifikasi) dihapus setelah commit, bukan sebelum database.

Bukti:
- Feature test **11/11** (controller lama 5/11).
- Harness PostgreSQL deterministik **8/8** (kode lama 2/8; urutan E5 asli direproduksi dan kini ditolak).
- Audit residual 11A: E5 tidak lagi direproduksi.
- Finance, terbilang, rounding, dan kelima template cetak identik.

Tidak ada method Finance, schema, model `Payment`, `LegacyInvoiceCalculator`/`LegacyTerbilang`, atau data yang diubah.

## 2. Root cause E5

Alur lama di `pay()`:
1. Status diperiksa (hanya `paid`) dan tahap DP ditentukan dari **model route-binding**.
2. Bukti lama **dihapus dari disk lebih dulu**.
3. File baru disimpan.
4. `$invoice->update()` dijalankan tanpa transaksi dan tanpa lock.

Dua tab customer yang terikat saat `unpaid`, dengan Finance menerbitkan kuitansi di antaranya, menghasilkan:
- Tab yang selesai terakhir menulis `status = pending_verification`. Kolom ini *dirty* terhadap snapshot basi `unpaid`, sehingga tertulis di atas `paid` walau kuitansi ada.
- Path bukti diganti, dan bukti tab lain (yang diverifikasi Finance) menjadi file tak dirujuk.

Pada kode lama, harness 11C juga membuktikan dua akibat lain:
- **Finance lebih dahulu (B):** upload yang menunggu row lock saat `UPDATE` tetap menimpa path bukti pada Invoice `paid`, dan file bukti terverifikasi sudah terhapus dari disk.
- **Kegagalan database (E1):** bukti lama sudah terhapus padahal DB tetap merujuknya, dan file baru menjadi yatim.

## 3. State machine pembayaran (implementasi aktual)

Kolom: `invoices.status` (string, default `unpaid`), `payment_method_preference`, `dp_proof_path`, `payment_proof_path`; file di disk `public`, folder `payment_proofs/`. Kuitansi: `receipts` (satu per invoice, unique 5B).

`Payment`/`payments` adalah model kosong tanpa penulis di controller mana pun dan tidak disentuh.

| Dari | Aksi | Ke | Jalur |
|---|---|---|---|
| `unpaid`, `dp_payment_failed` (DP > 0) | customer unggah bukti DP (atau COD) | `pending_dp_verification` (`dp_proof_path`) | `CustomerInvoiceController::pay` |
| `pending_dp_verification` | Finance verifikasi DP | `dp_paid` | `FinanceReceiptController::approveDp` |
| `pending_dp_verification` | Finance tolak | `dp_payment_failed`, `dp_proof_path = null` (file tetap di disk) | `reject` |
| status non-final lain (UI: `unpaid` tanpa DP, `dp_paid`, `payment_failed`) | customer unggah bukti pelunasan (atau COD) | `pending_verification` (`payment_proof_path`) | `pay` |
| `pending_verification` | Finance terbitkan kuitansi (nominal = Grand Total, terbilang server) | `paid` + kuitansi | `store` |
| `pending_verification` | Finance tolak | `payment_failed`, `payment_proof_path = null` (file tetap) | `reject` |
| `paid` | — | final | — |

Otorisasi:
- `pay`: `role:customer`, dan Invoice harus milik customer melalui Job Sheet → PO → Quotation → Inquiry.
- Finance: `role:staff_finance`; ketua Finance hanya membaca.

Validasi `pay` tidak berubah:
- metode dari `terms_of_payment` Inquiry;
- bukti wajib untuk Transfer, `jpg/jpeg/png/pdf` maksimal 10 MiB.

Pesan dan redirect (`back()`) tidak berubah.

## 4. Desain lock Invoice

Di dalam `DB::transaction` pada `pay()`:

1. `Invoice::whereKey(id)->lockForUpdate()->firstOrFail()`. Invoice tidak dapat dihapus lewat aplikasi (RESTRICT kuitansi), sehingga hilangnya baris berarti 404, konsisten dengan `firstOrFail` di metode Finance.
2. Kepemilikan dikonfirmasi pada baris terkunci (`job_sheet_id` sama dengan yang diverifikasi), selain itu 403.
3. **Status final** = `status = 'paid'` **atau** kuitansi ada. Pesannya:
   - `paid` → pesan yang sudah ada, `Tagihan ini sudah lunas.`;
   - kuitansi ada tetapi status belum `paid` (keadaan tidak selaras) → `Pembayaran sudah diverifikasi dan tidak dapat diubah.`
4. Tahap DP/pelunasan dan kolom bukti ditentukan dari baris terkunci, dengan aturan yang sama seperti sebelumnya.
5. File baru disimpan, lalu `update` pada baris terkunci. Lock dipegang sampai commit.

Pre-check lama (`paid` pada model binding, sebelum validasi) dipertahankan, sehingga urutan respons untuk keadaan segar tidak berubah.

## 5. Interaksi dengan verifikasi Finance

`FinanceReceiptController::store`, `approveDp`, dan `reject` sudah memakai `Invoice::whereKey()->lockForUpdate()->firstOrFail()` dan memeriksa kuitansi/status pada baris terkunci. Karena itu **tidak ada method Finance yang diubah**.

Urutan lock seluruh jalur pembayaran kini sama, yaitu satu baris `invoices(I) FOR UPDATE` sebagai langkah pertama; kuitansi di-insert di bawah lock itu. Tidak ada inversi atau siklus deadlock.

Upload setelah DP diverifikasi diperlakukan sebagai pelunasan sesuai status terkunci (aturan existing). Persetujuan DP dan bukti DP tidak lagi tertimpa (feature test H).

## 6. Integritas kuitansi

- Kuitansi tidak pernah dibuat ulang atau diubah oleh jalur customer.
- Setelah kuitansi terbit, `payment_proof_path` dan `dp_proof_path` tidak dapat berubah dan file-nya tidak dihapus. Bukti yang dirujuk saat kuitansi terbit tetap menjadi referensi.
- **Keadaan tidak selaras** (kuitansi ada, status bukan `paid`, seperti hasil E5 lama) diperlakukan final. Data tidak diperbaiki otomatis.
- Query read-only development: 0 invoice, 0 kuitansi, 0 kuitansi dengan status bukan `paid`, 0 `paid` tanpa kuitansi, 0 `payments`. Tidak ada inkonsistensi di development; produksi tidak diperiksa.

## 7. Keamanan upload file

| Kondisi | Kode lama | 11C |
|---|---|---|
| Ditolak karena status final | file lama terhapus, file baru tersimpan, path diganti | tidak ada file ditulis, tidak ada yang dihapus, tidak ada perubahan DB |
| Error database setelah file baru ditulis | bukti lama sudah terhapus (DB merujuk file hilang); file baru yatim | transaksi rollback; **hanya** file baru request ini dihapus; bukti lama utuh |
| Penggantian bukti yang sah (status non-final) | hapus lama sebelum DB | hapus lama **setelah commit**, path dari baris terkunci (bukti milik Invoice ini, belum diverifikasi) |
| COD | hapus lama sebelum DB | sama, setelah commit |

Batas yang tersisa:
- Bila proses PHP mati di antara penyimpanan file dan commit, file baru dapat tertinggal (tidak ada staging/sweeper; lihat 11A §4).
- `reject` Finance tetap tidak menghapus file yang ditolak (perilaku existing).

Penanganan lintas endpoint tidak diperlukan.

## 8. Feature tests — `tests/Feature/InvoicePaymentEvidenceRaceTest.php`

**11/11, 61 asersi** (SQLite in-memory, `Storage::fake`). Penolakan dibandingkan dengan snapshot baris Invoice, seluruh kuitansi, jumlah `payments`, dan **seluruh file di disk**.

| Test | Isi |
|---|---|
| A | Upload pelunasan & DP valid: status, path, file |
| B + C + O | Alur DP: verifikasi DP → upload pelunasan → kuitansi. Nominal (sub total, DP, DPP, PPN, Grand Total, amount) identik dengan `LegacyInvoiceCalculator`; kuitansi = Grand Total; terbilang = `LegacyTerbilang`; kedua bukti tetap |
| D + L + M | Upload (Transfer & COD) ke Invoice `paid` → `Tagihan ini sudah lunas.`; snapshot identik |
| E + L + M | Kuitansi ada, status belum `paid` → final, pesan baru; tidak diperbaiki otomatis |
| F + I | Kuitansi terbit setelah route binding → ditolak pada baris terkunci; bukti terverifikasi tetap, tanpa file baru |
| I (E5) | Dua tab + kuitansi di antaranya → tab basi ditolak; bukti tab B tetap satu-satunya file |
| G | Upload kedua melihat bukti pertama, menggantinya; satu file, tanpa yatim |
| H | DP disetujui setelah binding → upload jadi pelunasan; `dp_paid` tidak terbalik, bukti DP tetap |
| J | Customer lain, staff/ketua Finance, DPB, Logistik → 403; tamu → login |
| K | Validasi bukti (wajib, tipe, 10 MiB), COD tanpa file, nominal kuitansi ≠ Grand Total ditolak |
| N | Error database lain (`NOT NULL`, SQLSTATE `23000`) dilempar; baris identik; hanya file baru dihapus, bukti lama tetap |

**Controller lama: 5/11.** Gagal pada E, F, I, G (file yatim), H (status kembali `pending_dp_verification`), dan N (bukti lama terhapus, file baru tertinggal).

## 9. Konkurensi PostgreSQL deterministik — `tests/Concurrency/pgsql/invoice-payment-race.php`

Lingkungan uji:
- Request HTTP sungguhan, masing-masing di proses dan koneksi terpisah (`residual-audit-worker.php`).
- `production_management_test` pada PostgreSQL 18.7 privat dengan FK identik development (11 `RESTRICT` setelah 7C/8E/9B, dari schema test tanpa migrator).
- Upload ke direktori sekali pakai.
- Request pertama dijeda dengan advisory gate; lock wait dibuktikan dengan edge `pg_stat_activity` + `pg_blocking_pids` pada query `select … "invoices"."id" = $1 limit 1 for update` (`transactionid`). Tanpa `sleep`.

| Skenario | Lock wait | HTTP / flash | Akhir |
|---|---|---|---|
| A — upload dulu, lalu kuitansi | kuitansi menunggu upload | 302 upload sukses; 302 kuitansi terbit | `paid`, 1 kuitansi, bukti = file upload, 1 file |
| A2 — upload DP dulu, lalu verifikasi DP | verifikasi menunggu | 302; 302 DP diverifikasi | `dp_paid`, bukti DP = file upload |
| B — kuitansi dulu, lalu upload | upload menunggu kuitansi | kuitansi 302 sukses; upload 302 `Tagihan ini sudah lunas.` | `paid`, 1 kuitansi, bukti terverifikasi tetap, **tanpa file baru**, nominal identik |
| C — dua upload | upload kedua menunggu | keduanya 302 sukses | `pending_verification`; upload kedua melihat & mengganti bukti pertama; tepat 1 file |
| D — urutan E5 11A (tab A dijeda, tab B commit, kuitansi terbit, tab A terakhir) | — | tab A 302 `Tagihan ini sudah lunas.` | `paid`, 1 kuitansi, bukti tab B dirujuk, 1 file |
| E1 — trigger gagal pada `UPDATE invoices` | — | 500, SQLSTATE `23514` terlihat | Invoice identik; file baru dihapus; bukti lama tetap |
| E2 — trigger gagal pada `INSERT receipts` | — | 500, `23514` | tanpa kuitansi parsial; Invoice, bukti, nominal identik |
| Z | tanpa `40P01`, tanpa `Payment` baru, trigger uji terhapus | | |

**Kode baru 8/8** (`pgsql-invoice-payment-race.json`).

**Kode lama 2/8** (`pgsql-invoice-payment-race-old-code.json`):
- A/A2/C: upload lama tidak pernah mengunci, sehingga tidak ada antrean.
- B: path bukti pada Invoice `paid` diganti dan file terverifikasi terhapus.
- D: E5 terulang (`pending_verification` + kuitansi, 2 file).
- E1: bukti lama hilang dari disk, file baru yatim.

E2 lulus pada keduanya karena jalur kuitansi tidak berubah.

## 10. Regresi Finance & suite lain

| Suite | Hasil |
|---|---|
| Feature test baru | 11/11 |
| Laravel penuh | 458/458, 3.710 asersi |
| Subset Finance/Invoice/Receipt/Terbilang | 214/214 |
| Paritas terbilang (`node tests/Characterization/terbilang-matrix.mjs`) | output byte-identik dengan fixture ter-commit |
| Paritas rounding (`rounding-parity.php`) | lulus; evidence byte-identik dengan yang ter-commit |
| PostgreSQL concurrency / precision / integration | 21/21 · 48/48 · 16/16 |
| Approval 10B / Quotation 10C / Job Sheet 10D / DO 8C / Delete 8B | 8/8 · 8/8 · 8/8 · 10/10 · 19/19 |
| Feasibility 10E / Inquiry 10F / Quotation edit 11B | 5/5 · 3/3 · 5/5 |
| Upstream RESTRICT 9A / Migration verification 9B | 29/29 · 36/36 |
| Audit residual 11A | E4 & E5 **tidak lagi direproduksi**; E1–E3, E6, E7 tetap (di luar cakupan) |
| Build | lulus |
| Playwright smoke / print / quality | 55/55 · 5/5 · 431/431 |
| Playwright mutation | 26/26 (bayar DP customer, verifikasi & tolak DP, penerbitan kuitansi) |

Suite PostgreSQL lama dijalankan berurutan, tanpa Playwright paralel, pada salinan aplikasi dan instance sekali pakai. Ringkasan: `evidence/phase-9/11c-regression.json`.

Intermiten axe pada dialog RFQ landing (11B) tidak muncul pada run ini.

## 11. Paritas cetak

Kelima template (`Finance/Invoices/Print.jsx`, `Finance/Receipts/Print.jsx`, `Logistik/DeliveryOrders/Print.jsx`, `PPC/JobSheets/Print.jsx`, `Quotations/Print.jsx`) serta `app/Support/Legacy*` **tidak berubah** (`git diff` kosong). Playwright `print` 5/5 cocok dengan baseline terkunci 0 piksel; baseline tidak diperbarui.

## 12. Verifikasi development

Hanya `php tests/Preflight/upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data identik dengan snapshot. Ditambah query read-only §6. Tidak ada request tulis ke development.

## 13. Risiko residual

- Kuitansi tidak mencatat bukti mana yang diverifikasi. Customer masih dapat mengganti bukti selama `pending_verification` (aturan existing; UI menyembunyikan tombol saat menunggu). Bila Finance meninjau bukti lama lalu menerbitkan kuitansi setelah penggantian, kuitansi merujuk bukti terbaru. Penguncian "bukti yang ditinjau" memerlukan token di form Finance, yaitu perubahan aturan/UI Finance terpisah.
- Backend tetap menerima upload saat `pending_dp_verification`, dan memperlakukannya sebagai pelunasan (aturan existing, bukan dari 11C; UI tidak menawarkan tombol). Dicatat untuk keputusan bisnis.
- File baru dapat tertinggal bila proses mati sebelum commit. `reject` tidak menghapus file yang ditolak.
- Perlindungan berlaku untuk jalur aplikasi yang mengunci Invoice. SQL langsung tidak dibatasi.
- E1, E2, E3, E6, E7 belum diperbaiki.

## 14. Status production

Tidak diakses. Tidak ada migration, rollback, push, atau deploy.

## 15. Commit lokal

Commit "fix(customer): lock the invoice before accepting payment proof (CP11C)" (basis `5374b4f`). Hash dicatat di laporan akhir.
