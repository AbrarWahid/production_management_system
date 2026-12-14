# Fase 9 · Checkpoint 11F — Konkurensi Nomor Quotation DPB (E3)

## 1. Executive summary

Dua Quotation DPB untuk Inquiry **berbeda** kini dapat dibuat bersamaan: keduanya berhasil dengan nomor berbeda, tanpa HTTP 500. Format `Qyy.####`, aturan urutan, perilaku setelah penghapusan, dan lock Inquiry 10C (satu Quotation per Inquiry) tidak berubah. Produk, total, validasi, dan workflow approval juga tidak berubah.

Mekanisme yang dipakai mengikuti pola 11E: unique index `quotations_quotation_number_unique` yang sudah ada menjadi arbiter. Pemilihan nomor dan insert dijalankan di savepoint; insert yang kalah dibatalkan, lalu nomor dibaca ulang dan dicoba lagi (maksimal 5 percobaan). Tidak ada migration, advisory lock, perubahan isolation level, atau perubahan format.

Bukti:
- Feature test **9/9** (kode lama 7/9).
- Harness PostgreSQL **7/7** (kode lama 4/7, mereproduksi E3 11A).
- Audit residual 11A: E3 tidak lagi direproduksi.

## 2. Root cause E3

`DpbQuotationController::store` memakai nomor yang dikirim form. Nomor itu dibuat halaman `create()` lewat `generateQuotationNumber()` tanpa lock, dari "Quotation terakhir (id terbesar) per prefix tahun + 1". Bila nomor itu sudah ada, generator dipanggil lagi dengan `lockForUpdate`.

Dua masalahnya:
- **Pemeriksaan tidak melihat yang belum commit.** Pemeriksaan "sudah ada" tidak melihat insert pesaing yang belum commit, sehingga tidak mengunci apa pun.
- **Lock 10C hanya per Inquiry.** Dua DPB yang membuka form untuk Inquiry berbeda sebelum salah satunya menyimpan membawa nomor yang sama, dan request mereka tidak saling mengantre.

Insert kedua menunggu entri unik insert pertama, lalu gagal `23505` → HTTP 500.

## 3. Inventaris generator & caller

| Komponen | Peran |
|---|---|
| `DpbQuotationController::generateQuotationNumber(bool $lock)` (private) | `Qyy.` + (nomor terakhir by id + 1), 4 digit; reset per tahun dua digit (`date('y')`); tanpa model event |
| `create()` | menghitung nomor tanpa lock untuk form (readonly saat create) |
| `store()` | memakai nomor form; bila sudah terpakai → generator dengan lock |
| `update()` (edit, 11B) | nomor dapat diedit dengan validasi `unique` sebelum transaksi; **di luar cakupan** |
| Model `Quotation` | tanpa hook penomoran |

Constraint: `UNIQUE (quotation_number)` global (katalog development, read-only). Isolation PostgreSQL development: `read committed`, dan aplikasi tidak mengubahnya.

## 4. Desain alokasi nomor

`store()` kini membungkus **pemilihan nomor + insert** dalam `createWithFreshNumber()`:

1. Setiap percobaan dijalankan dalam `DB::transaction`. Karena berada di dalam transaksi `store` yang memegang lock Inquiry, ini menjadi **savepoint**.
2. Di dalamnya, `availableQuotationNumber()` memakai nomor form, kecuali sudah terpakai; dalam hal itu dipakai generator yang sama (aturan lama, tidak diubah). Setelah itu Quotation di-insert.
3. Bila insert gagal **hanya** karena `quotations_quotation_number_unique`, savepoint di-rollback dan percobaan berikutnya mengulangi langkah 2. Deteksinya: PostgreSQL `23505` dengan nama constraint itu di pesan, atau SQLite `23000` `UNIQUE constraint failed: quotations.quotation_number`. Pada percobaan ulang, nomor form kini terhitung terpakai, sehingga generator membaca nomor terbaru.
4. Error lain, termasuk `23505` constraint lain dan `22003` (ditangani `guardTotalOverflow` seperti sebelumnya), dilempar tanpa retry. Setelah 5 percobaan, `23505` asli dilempar.

**Side effect:** satu-satunya efek di dalam percobaan adalah insert Quotation, yang ikut di-rollback per savepoint. Pemeriksaan lock Inquiry dan "sudah ada Quotation" berjalan **sekali**, sebelum loop. Jalur ini tidak menyimpan file dan tidak mengirim notifikasi, jadi tidak ada efek eksternal yang bisa terulang.

**Opsi lain:** advisory lock per prefix, sequence, atau tabel counter memerlukan persetujuan atau migration dan tidak diterapkan.

## 5. Perilaku PostgreSQL & SQLite

- **PostgreSQL:** insert kedua dengan nomor sama **menunggu** transaksi pertama (edge `transactionid` pada insert), lalu gagal setelah pemenang commit. Setiap percobaan yang gagal berarti satu Quotation lain sudah commit.
- **SQLite (PHPUnit/E2E):** savepoint didukung dan kode unik `23000` dikenali. Konflik nyata tidak terjadi karena satu koneksi; retry diuji dengan pelanggaran unik yang disimulasikan pada event `creating`.

## 6. Isolation level & savepoint

READ COMMITTED: setiap statement mendapat snapshot baru, sehingga query "nomor sudah terpakai?" dan pembacaan nomor terakhir pada percobaan ulang **melihat** commit pesaing. Retry tidak memakai snapshot lama.

Rollback ke savepoint membatalkan insert yang gagal beserta lock yang diambil di dalam percobaan itu. Lock Inquiry dari transaksi luar tetap dipegang.

## 7. Lock Inquiry 10C tetap utuh

Urutan dalam transaksi `store`:

1. `inquiries(I) FOR UPDATE`.
2. Cek Inquiry hilang → `Inquiry sudah tidak tersedia.`
3. Cek Quotation sudah ada → `Quotation untuk Inquiry ini sudah dibuat.`
4. Savepoint: pilih nomor (`quotations(nomor) FOR UPDATE`, generator) → insert, dengan retry bila kalah.

Dua request untuk Inquiry yang sama tetap mengantre di langkah 1 dan menghasilkan tepat satu Quotation. Harness C membuktikannya: request kedua menunggu lock Inquiry dan tidak pernah mencapai pemilihan nomor. Tidak ada siklus lock baru; harness tanpa `40P01`.

## 8. Feature tests — `tests/Feature/QuotationNumberAllocationTest.php`

**9/9, 135 asersi** (SQLite in-memory).

| Test | Isi |
|---|---|
| A, B, D, G | Dua Inquiry → `Qyy.0001`, `Qyy.0002`; format `Q\d{2}.\d{4}`; total desimal identik (9.999,99 dan 12.506,50); status `pending_customer_approval` |
| B | Nomor pra-generate yang basi (kedua form dibuka sebelum simpan) → nomor berikutnya, seperti sebelumnya |
| J, O | Nomor hilang ke pesaing dua kali → percobaan ke-3 berhasil; tepat satu Quotation; Inquiry identik; tanpa PO/VQ tambahan |
| M, N | Retry habis (5) → `QueryException` terlihat; tanpa Quotation parsial |
| K | Pelanggaran unik lain (`inquiries.document_number`) tidak dicoba ulang (1 percobaan) dan terlihat |
| L | Error lain (`NOT NULL`) tidak dicoba ulang dan terlihat |
| C, I | Inquiry yang sama → satu Quotation, pesan existing; Inquiry dihapus setelah binding → `Inquiry sudah tidak tersedia.` |
| E | Hapus Quotation terakhir → nomornya muncul lagi di form; hapus yang lain mengikuti "terakhir by id + 1", seperti sebelumnya |
| F, H | Verifikasi produk (total baris ≠ qty × harga), validasi nomor & produk, ketua DPB/Finance/customer → 403 |

**Kode lama: 7/9.** Test retry (J) dan batas percobaan (M) gagal karena kode lama tidak punya retry.

## 9. Konkurensi PostgreSQL deterministik — `tests/Concurrency/pgsql/quotation-number-race.php`

Lingkungan uji:
- Request HTTP sungguhan, masing-masing di proses dan koneksi terpisah (`residual-audit-worker.php`).
- `production_management_test` PostgreSQL 18.7 privat dengan FK identik development (11 `RESTRICT` setelah 7C/8E/9B, dari schema test tanpa migrator).
- Lock wait dibuktikan dengan edge `pg_stat_activity` + `pg_blocking_pids`, tanpa `sleep`.
- Jumlah percobaan dihitung dari pemeriksaan nomor yang memulai setiap percobaan.

| Skenario | Bukti tunggu | Hasil |
|---|---|---|
| A — 2 Inquiry, Quotation tahun ini sudah ada, nomor form sama (`0002`) | insert kedua menunggu entri unik insert pertama | keduanya 302; `0002`, `0003`; request kedua 2 percobaan; total `9999.99` |
| B (= E3 11A) — Quotation pertama periode ini, nomor form `0001` | sama | keduanya 302; `0001`, `0002` |
| C — Inquiry yang sama | request kedua menunggu lock Inquiry (10C) | pertama 302 sukses; kedua 302 `Quotation untuk Inquiry ini sudah dibuat.`; tepat 1 Quotation; 0 percobaan nomor |
| E — trigger `23505` nomor Quotation terus-menerus | — | 5 percobaan lalu 500 `23505`; tanpa Quotation |
| F1 — trigger `23514` | — | 1 percobaan; 500 SQLSTATE asli; tanpa Quotation |
| F2 — trigger `23505` constraint lain | — | 1 percobaan; 500 `23505`; tanpa Quotation |
| Z | tanpa `40P01`, tanpa Inquiry ber-Quotation ganda, trigger uji terhapus | |

**Kode baru 7/7** (`pgsql-quotation-number-race.json`).

**Kode lama 4/7** (`pgsql-quotation-number-race-old-code.json`):
- A dan B: 500 `23505`.
- E: 1 percobaan, tanpa retry.
- C, F1, F2, Z lulus karena perilaku itu tidak berubah.

## 10. Regression

| Suite | Hasil |
|---|---|
| Feature test baru | 9/9 |
| Laravel penuh | 485/485, 3.967 asersi, tanpa deprecation |
| PostgreSQL concurrency / precision / integration | 21/21 · 48/48 · 16/16 |
| Quotation creation 10C / Approval 10B / Job Sheet 10D / DO 8C / Delete 8B | 8/8 · 8/8 · 8/8 · 10/10 · 19/19 |
| Quotation edit 11B / Invoice payment 11C / PO conflict 11D / RFQ 11E | 5/5 · 8/8 · 6/6 · 9/9 |
| Inquiry 10F / Feasibility 10E | 3/3 · 5/5 |
| Upstream RESTRICT 9A / Migration verification 9B | 29/29 · 36/36 |
| Audit residual 11A | E1, E2a, E2b, **E3**, E4, E5, E7 tidak lagi direproduksi; hanya E6 tetap |
| Build | lulus |
| Playwright smoke / print / quality | 55/55 · 5/5 · 431/431 |
| Playwright mutation | 26/26 (buat Quotation DPB, approval & penolakan customer) |

Suite PostgreSQL dijalankan berurutan pada salinan aplikasi dan instance sekali pakai. Template cetak, `app/Support/Legacy*`, model, controller Finance, dan migration tidak berubah (`git diff` kosong). Print 5/5 terhadap baseline 0 piksel. Ringkasan: `evidence/phase-9/11f-regression.json`.

Catatan: run Laravel pertama memunculkan satu *deprecation* PHP 8.5 di test baru (parameter nullable implisit). Tanda tangannya diperbaiki dan suite penuh dijalankan ulang: 485/485 tanpa deprecation. Playwright dijalankan sebelum perbaikan test itu (tidak memengaruhi aplikasi).

## 11. Verifikasi development

Hanya `php tests/Preflight/upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data identik dengan snapshot.

Query read-only: `default_transaction_isolation = read committed`, `UNIQUE (quotation_number)` ada, 0 Quotation. Tidak ada request tulis.

## 12. Risiko residual

- Retry terbatas 5. Bila lebih dari 5 Quotation lain commit di sela satu request, request itu gagal `23505` → 500 (terlihat, tanpa data parsial).
- Nomor akhir dapat berbeda dari nomor yang ditampilkan form bila nomor itu sudah diambil. Ini perilaku existing; flash sukses tidak menyebut nomor, dan nomor terlihat di daftar.
- Edit nomor Quotation (11B, validasi `unique` sebelum transaksi) masih dapat bentrok → 500 (11A P3; di luar cakupan).
- Generator Job Sheet, DO, dan Invoice memakai pola serupa dan belum diperbaiki (11A P2).
- Pemakaian ulang nomor Quotation terakhir setelah penghapusan tetap seperti sebelumnya (11A P7).

## 13. Status E6

**Belum diperbaiki.** Feasibility masih dapat diubah setelah Quotation/PO, sehingga Job Sheet dapat terbit dengan `execution_type` di luar `inhouse`/`outhouse` (audit residual masih mereproduksinya). Memerlukan keputusan bisnis (11A §5, opsi B/C/D).

## 14. Status production

Tidak diakses. Tidak ada migration, rollback, push, atau deploy.

## 15. Commit lokal

Commit "fix(dpb): retry quotation numbers lost to concurrent inquiries (CP11F)" (basis `6b00f0d`). Hash dicatat di laporan akhir.
