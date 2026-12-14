# Fase 9 · Checkpoint 12D — Konkurensi Nomor Job Sheet, Delivery Order & Invoice

## 1. Executive summary

Risiko 12A A–C **terbukti** pada PostgreSQL terisolasi lewat request HTTP sungguhan. Dua dokumen untuk parent **berbeda** yang membawa nomor pra-generate yang sama menghasilkan HTTP 500 `23505` pada request kedua, untuk ketiga generator.

Perbaikannya minimal, dengan pola 11E/11F:
- **Cara kerja:** pemilihan nomor dan insert dijalankan di savepoint, lalu dicoba ulang maksimal 5 kali.
- **Yang diretry:** **hanya** pelanggaran constraint nomor dokumen yang spesifik.
- **Lokasi:** helper kecil `App\Support\DocumentNumberRetry` dipakai oleh `DpbJobSheetController::store`, `LogistikDeliveryOrderController::store`, dan `FinanceInvoiceController::store`.

Bukti:
- Harness **13/13** (kode lama 7/13).
- Feature test **7/7** (kode lama 1/7).
- Paritas Finance, terbilang, rounding, dan cetak identik.

Tidak ada migration, perubahan format nomor, nomor historis, nilai Finance, template, UI, atau workflow.

## 2. Audit ketiga generator

| | Job Sheet | Delivery Order | Invoice |
|---|---|---|---|
| Endpoint | `DpbJobSheetController::store` (`POST /dpb/job-sheets/{po}`) | `LogistikDeliveryOrderController::store` (`POST /logistik/delivery-orders/{job_sheet}`) | `FinanceInvoiceController::store` (`POST /finance/invoices/{job_sheet}`) |
| Kolom / model | `job_sheets.job_sheet_number` / `JobSheet` | `delivery_orders.do_number` / `DeliveryOrder` | `invoices.invoice_number` / `Invoice` |
| Format | `{P\|T\|C}O{yy}.0.####`, per prefix kategori + tahun | `DO{yy}.####`, per tahun | `Inv-{yy}.{mm}.####`, per bulan |
| Sumber nomor | dikirim form (hasil `create()` tanpa lock); bila sudah terpakai, generator `orderBy(id desc)->lockForUpdate()->first()` + 1 | sama | sama |
| Lock existing | PO `FOR UPDATE` (10D) | Job Sheet `FOR UPDATE` (8C) | Job Sheet `FOR UPDATE` (5B/8E) |
| Transaksi | satu transaksi (lock → cek → insert) | satu transaksi (lock → status/DO → validasi → insert) | satu transaksi (lock → prasyarat → kalkulasi legacy → update alamat customer → insert) |
| Side effect sebelum insert | tidak ada | tidak ada | update `users.address` (di transaksi yang sama, sekali) |
| File | tidak ada | tidak ada | tidak ada |
| Setelah insert | redirect | redirect | redirect |

**Root cause:** lock parent hanya menyerialkan dokumen untuk parent yang **sama**. Pemeriksaan "nomor sudah terpakai" tidak melihat insert pesaing yang belum commit. Insert kedua menunggu entri unik insert pertama, lalu gagal `23505` setelah pemenang commit. Hal ini terjadi karena nomor pra-generate dibaca dari baris terakhir **tanpa** lock, pola yang sama dengan E3.

## 3. Constraint PostgreSQL aktual

Dibaca dari katalog development dan migration (read-only): `job_sheets_job_sheet_number_unique UNIQUE (job_sheet_number)`, `delivery_orders_do_number_unique UNIQUE (do_number)`, `invoices_invoice_number_unique UNIQUE (invoice_number)`. Ketiganya ada, sehingga tidak ada blocker dan tidak perlu migration.

Constraint lain pada tabel yang sama **tidak** diretry. Termasuk di dalamnya `invoices_job_sheet_id_unique` (5B), yang secara eksplisit diuji tidak diretry.

## 4. Reproduksi kode lama — `tests/Concurrency/pgsql/document-number-race.php`

Lingkungan uji:
- Request HTTP sungguhan, masing-masing di proses dan koneksi terpisah.
- PostgreSQL 18.7 privat dengan 11 FK `RESTRICT`.
- Request pertama dijeda **setelah insert** (memegang entri unik). Request kedua dibuktikan menunggu (`transactionid` pada `insert into "<tabel>"`, edge `pg_stat_activity` + `pg_blocking_pids`).
- Satu customer per rantai, agar update alamat customer pada Invoice tidak menyerialkan kedua request lebih dulu dan menyamarkan race.

| Generator | A — dua parent, nomor sama | C — request pertama rollback saat commit | D — 23505 constraint lain | E — konflik nomor terus-menerus |
|---|---|---|---|---|
| Job Sheet (lama) | **500 `23505` job_sheets_job_sheet_number_unique**; 1 dokumen | konsisten | tidak diretry | 1 percobaan |
| Delivery Order (lama) | **500 `23505` delivery_orders_do_number_unique**; 1 dokumen | konsisten | tidak diretry | 1 percobaan |
| Invoice (lama) | **500 `23505` invoices_invoice_number_unique**; 1 dokumen | konsisten | tidak diretry (`invoices_job_sheet_id_unique`) | 1 percobaan |

**Kode lama 7/13**: A dan E gagal untuk ketiganya.

Pada semua kasus tidak ada dokumen parsial, parent yang berubah, nomor ganda, atau dokumen yatim. Kegagalan kode lama berupa HTTP 500 dan dokumen yang tidak terbit.

## 5. Desain retry

```
transaksi existing (lock parent → validasi/prasyarat → [Invoice: kalkulasi legacy, update alamat])  ← sekali
  DocumentNumberRetry::run(fn () => insert dengan nomor = form, kecuali sudah terpakai → generator(lock))
    savepoint per percobaan; maksimal 5
    retry hanya bila 23505 dengan nama constraint nomor (PG) / 23000 "UNIQUE constraint failed: <tabel>.<kolom>" (SQLite)
```

- **Kenapa retry melihat nomor terbaru:** pada READ COMMITTED setiap statement baru melihat commit pesaing. Percobaan ulang menganggap nomor form terpakai, lalu generator membaca nomor terakhir yang baru.
- **Tidak ada efek samping yang diulang:** lock parent, cek "sudah ada", validasi, kalkulasi Invoice, dan update alamat **tidak diulang**. Satu-satunya efek di dalam percobaan adalah insert, yang ikut di-rollback per savepoint.
- **Error lain tetap dilempar apa adanya.**
- Tanpa advisory lock, migration, atau perubahan isolasi.

## 6. Perubahan per generator

- **Job Sheet:** urutan lock PO → cek "sudah ada" → guard feasibility 11H → savepoint (nomor + insert). Satu Job Sheet per PO tetap dijaga lock PO yang dipegang sepanjang transaksi, sehingga retry tidak dapat membuat Job Sheet kedua. `execution_type` tetap `inhouse`/`outhouse`, status awal `pending`.
- **Delivery Order:** urutan lock Job Sheet → status `completed` → belum ada DO → validasi → savepoint. Status Job Sheet tidak diubah.
- **Invoice:** kalkulasi `LegacyInvoiceCalculator`, terbilang, DP, Diskon, DPP, PPN, Ongkir, dan rounding **tidak disentuh** dan dijalankan sekali. Hanya pemilihan nomor dan insert yang masuk savepoint.

`app/Support/DocumentNumberRetry.php` adalah file baru. Selain itu hanya tiga controller di atas yang berubah, masing-masing ±8 baris.

## 7. Feature tests — `tests/Feature/DocumentNumberAllocationTest.php`

**7/7, 50 asersi**, dipisah per generator.

| Generator | Test |
|---|---|
| Job Sheet | normal; nomor basi → nomor berikut; konflik 2× → percobaan ke-3 berhasil; satu Job Sheet per PO; format; retry habis (5) tanpa dokumen; `job_sheets.po_id` tidak diretry; PO hilang setelah binding → pesan existing; validasi; Ketua DPB 403 |
| Delivery Order | normal / basi / retry / format; status Job Sheet tetap `completed`; habis; `delivery_orders.job_sheet_id` tidak diretry; Job Sheet hilang → pesan existing; validasi; Ketua Logistik 403 |
| Invoice | normal / basi / retry / format; nilai Finance (SubTotal, DPP, PPN, GrandTotal, amount, status `unpaid`) identik dengan `LegacyInvoiceCalculator` (DP 100.000, ongkir 25.000); habis tanpa Invoice **dan** update alamat customer ikut rollback; `invoices.job_sheet_id` (5B) tidak diretry; Job Sheet hilang → 404 (existing `firstOrFail`); validasi; Ketua Finance 403 |
| Semua | nomor dokumen historis tidak ditulis ulang |

**Kode lama: 1/7.** Konflik muncul sebagai 500, dan percobaan selalu 1.

## 8. Bukti konkurensi PostgreSQL

| Generator | A | C | D | E |
|---|---|---|---|---|
| Job Sheet | menunggu entri unik; retry; `PO26.0.0001`, `PO26.0.0002` | pertama 500 `23514` saat commit; kedua menyimpan `0001`, 1 percobaan | 500 `cp12d_other_unique`, 1 percobaan | 5 percobaan → 500, 0 dokumen |
| Delivery Order | `DO26.0001`, `DO26.0002` | idem | idem | idem |
| Invoice | `Inv-26.12.0001`, `0002`; GrandTotal keduanya 1.110.000 = kalkulator | idem | `invoices_job_sheet_id_unique` tidak diretry | idem |
| Z | tanpa `40P01`, tanpa parent berdokumen ganda, trigger uji terhapus | | | |

**Kode baru 13/13** (`pgsql-document-number-race.json`); **kode lama 7/13** (`…-old-code.json`).

**Perubahan pada worker harness bersama** (`residual-audit-worker.php`): kini juga mencatat exception non-`QueryException`, misalnya `PDOException` dari COMMIT pada skenario C.

**Temuan sampingan, tidak diubah:** `store` DO menghasilkan 500 bila kunci `forwarding_instructions` tidak dikirim sama sekali. UI selalu mengirimnya; harness kini mengirim string kosong seperti UI.

## 9. Paritas Finance

- Kalkulasi Invoice tidak berubah (diff hanya pada blok nomor/insert).
- Feature test membandingkan nilai tersimpan dengan `LegacyInvoiceCalculator`.
- `rounding-parity.php`: evidence byte-identik.
- Matriks terbilang (`terbilang-matrix.mjs`): byte-identik dengan fixture.
- `precision-persistence` 48/48.
- `LegacyInvoiceCalculator`, `LegacyTerbilang`, dan `DecimalColumnParam` tidak berubah.

## 10. Paritas cetak

Lima template cetak dan seluruh `resources/` tidak berubah (`git diff` kosong). Playwright print **5/5** terhadap baseline 0 piksel.

## 11. Regression

| Suite | Hasil |
|---|---|
| Laravel penuh | 509/509, 4.203 asersi |
| PG concurrency (Finance) / precision / integration | 21/21 · 48/48 · 16/16 |
| Job Sheet 10D / DO 8C / Delete 8B / Approval 10B / Quotation 10C | 8/8 · 10/10 · 19/19 · 8/8 · 8/8 |
| RFQ 11E / Quotation number 11F / Quotation edit 11B / Feasibility 11H / 10E | 9/9 · 7/7 · 5/5 · 6/6 · 5/5 |
| Invoice payment 11C / PO conflict 11D / Inquiry 10F / Inquiry edit 12C | 8/8 · 6/6 · 3/3 · 7/7 |
| Upstream RESTRICT 9A / Migration 9B | 29/29 · 36/36 |
| Audit residual 11A | E1–E7 tidak direproduksi |
| Playwright smoke / print / quality / mutation | 57/57 · 5/5 · 448/448 · 26/26 |
| Build | aset tidak berubah (tanpa perubahan frontend) |
| Visual | tidak dijalankan: tanpa perubahan UI |

Ringkasan ada di `evidence/phase-9/12d-regression.json`. Unique Invoice/Kuitansi tercakup oleh Laravel (InvoicePaymentFlow/Security, 5B) dan skenario D Invoice.

## 12. Verifikasi development

`upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data identik. Tidak ada request tulis ke development.

## 13. Risiko residual

- Retry terbatas 5 percobaan. Kontensi ekstrem (lebih dari 5 dokumen sejenis commit di sela satu request) tetap berakhir 500, tanpa data parsial.
- Nomor tersimpan dapat berbeda dari nomor di form bila nomor itu sudah diambil. Ini perilaku existing; flash tidak menyebut nomor.
- Nomor PO Vendor dan edit nomor Quotation (12E) belum ditangani.
- Pemakaian ulang nomor terakhir setelah penghapusan tetap seperti sebelumnya (keputusan bisnis 12A #2).
- DO tanpa kunci `forwarding_instructions` → 500 (request non-UI; di luar cakupan).
- Unique constraint relasi 1:1 belum ada (12G).

## 14. Status production

Tidak diakses. Tidak ada migration, push, atau deploy. Status tetap **NO-GO** (12A/12B).

## 15. Commit lokal

Commit "fix: retry job sheet, delivery order and invoice numbers lost to concurrent documents (CP12D)" (basis `2a2abe4`).
