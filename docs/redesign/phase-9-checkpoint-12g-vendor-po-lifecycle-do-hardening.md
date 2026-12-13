# Fase 9 · Checkpoint 12G — Integritas Lifecycle PO Vendor & Field Opsional Delivery Order

## 1. Executive summary

`LogistikOutboundPoController::update` kini memutuskan dari **baris yang dikunci di dalam transaksi**, dengan urutan lock yang sama seperti `store` dan `updateStatus`: Job Sheet, lalu PO Vendor. PO Vendor hanya dapat diedit bila status terbarunya `pending` **dan** belum dibayar. Selain itu, edit ditolak dengan pesan "Purchase Order Vendor yang sudah diproses tidak dapat diubah." Bila PO hilang, responsnya terkontrol.

`LogistikDeliveryOrderController::store` dan `update` membaca `forwarding_instructions` dengan `?? null`, sehingga kunci yang tidak dikirim disimpan `NULL` dan tidak lagi menghasilkan HTTP 500.

Bukti:
- Harness PostgreSQL **9/9** (kode lama 2/9).
- Feature test **8/8** (kode lama 3/8).
- Regresi lengkap lulus.

Tidak ada perubahan schema, migration, Finance, UI, template, atau status lifecycle.

## 2. Keputusan bisnis yang disetujui (diterapkan)

1. **A:** edit lewat endpoint biasa hanya bila status terbaru `pending`. `completed`/status lain/`payment_status = paid` ditolak; status dan pembayaran tidak pernah diubah otomatis.
2. **B:** transaksi + row lock (Job Sheet → PO Vendor). Last-write-wins terserialisasi diizinkan; tanpa version token.
3. **C:** koreksi administratif **tidak** diimplementasikan (backlog §15).
4. **D:** `forwarding_instructions` opsional. Tidak dikirim, `null`, atau kosong menjadi `NULL`; string valid disimpan; tipe salah menjadi error validasi existing.

## 3. Root cause (12F)

- **Edit PO:** `update()` memakai model route-binding dan `$outboundPo->update()` langsung, tanpa transaksi, lock, baca ulang, atau guard status.
- **DO:** `$validated['forwarding_instructions']` diakses langsung untuk field `nullable`, padahal `validated()` hanya memuat kunci yang dikirim.

## 4. Implementasi locking

```
validasi (aturan lama: po_number unique/max, amount numeric|min:0|max:9999999999999.99)
ManualNumberConflict::guard(                       ← 12E, membungkus transaksi
  DB::transaction:
    job_sheets(PO.job_sheet_id)  FOR UPDATE
    outbound_pos(PO)             FOR UPDATE        ← baca ulang; keputusan dari baris ini
    tidak ada                         → "Purchase Order Vendor sudah tidak tersedia."
    status ≠ pending / payment = paid → "Purchase Order Vendor yang sudah diproses tidak dapat diubah."
    update po_number, amount
)
```

- `job_sheet_id` PO Vendor tidak pernah diubah oleh endpoint mana pun, dan Job Sheet ber-PO tidak dapat dihapus (RESTRICT + guard 8B). Karena itu Job Sheet aman dikunci lewat referensi dari model binding.
- `edit()` (GET) tidak diubah, karena perubahan UI di luar cakupan. Halaman edit PO non-pending masih dapat dibuka lewat URL, tetapi penyimpanannya ditolak.
- Otorisasi tetap `role:staff_logistik` (rute). Finance dan peran lain tetap 403.

## 5. Urutan lock

| Endpoint | Urutan |
|---|---|
| `store` | Job Sheet → (insert PO Vendor) |
| `updateStatus` (completion) | Job Sheet → PO Vendor |
| **`update` (12G)** | **Job Sheet → PO Vendor** |
| Finance `pay` | tanpa lock (hanya PO `completed`; idempoten) |

Tidak ada urutan terbalik, jadi tidak ada risiko deadlock baru (harness tanpa `40P01`).

**Guard pembayaran tanpa lock tambahan:** `pay` hanya berlaku untuk PO `completed`, sedangkan edit mensyaratkan `pending` pada baris terkunci. Sebuah PO hanya bisa `paid` setelah `completed`, sehingga tidak perlu lock lintas controller. Pemeriksaan `payment_status = paid` tetap ada sebagai pertahanan terhadap data tidak selaras (diuji: `pending` + `paid` ditolak).

## 6. Imutabilitas completed/paid

- PO `completed` ditolak.
- PO `completed` + `paid` hasil workflow sah (store → completion → Finance pay) ditolak.
- Nomor, nominal, status, `payment_status`, dan vendor identik sebelum/sesudah request.
- Completion yang terjadi setelah route binding juga membuat edit ditolak, karena keputusan diambil dari baris terkunci.

## 7. Perilaku edit bersamaan

- **Dua edit `pending`:** edit kedua **menunggu** lock Job Sheet, lalu menulis setelah edit pertama commit. Hasil akhirnya = edit kedua (last-write-wins **terserialisasi**). Kehilangan perubahan secara diam-diam antar dua edit sah **tidak** dicegah; itu sesuai kebijakan B tanpa version token.
- **Edit vs completion:** keduanya terserialisasi. Completion yang lebih dulu membuat edit ditolak. Edit yang lebih dulu diselesaikan dengan nilai hasil edit. Tidak ada edit yang mendarat setelah completion.

## 8. Kompatibilitas ManualNumberConflict

`ManualNumberConflict::guard` (12E) membungkus seluruh transaksi:
- Konflik `outbound_pos_po_number_unique` setelah validasi tetap menjadi error validasi `po_number`, dengan input tetap dan tanpa perubahan parsial (transaksi rollback).
- Error lain tidak disamarkan.
- Closure biasa dipakai, agar `$result` tertangkap by reference.
- Diuji di feature test 12G dan harness `manual-number-race` 7/7.

## 9. Field opsional Delivery Order

`'forwarding_instructions' => $validated['forwarding_instructions'] ?? null` di `store` dan `update`. Aturan `nullable|string`, nomor DO, `DocumentNumberRetry` (12D), status Job Sheet, otorisasi, dan template cetak tidak berubah. Frontend tidak berubah karena UI selalu mengirim kunci ini.

## 10. Feature tests — `tests/Feature/VendorPoLifecycleDoOptionalFieldTest.php`

**8/8, 71 asersi.**

| Test | Isi |
|---|---|
| edit pending | sukses; status `pending`, `unpaid`; nilai tersimpan |
| completed / completed+paid / pending+paid | ditolak; baris identik |
| completion (+ paid) setelah route binding | ditolak; nilai completed utuh |
| PO hilang setelah binding | "Purchase Order Vendor sudah tidak tersedia."; PO lain identik |
| otorisasi, validasi, overflow, nomor duplikat | Ketua Logistik/Finance/customer 403; batas `numeric(15,2)`; error validasi existing; tanpa perubahan |
| nomor diambil setelah validasi | error validasi 12E; input tetap; baris identik |
| DO create (valid/kosong/null/tidak dikirim/tipe salah) | `'Kirim pagi hari'` / NULL / NULL / NULL / error validasi tanpa DO |
| DO update (sama) | sama; nomor DO tetap |

**Kode lama 3/8.** Guard status, binding basi, PO hilang (sukses palsu), dan DO create/update tanpa kunci (500) gagal.

## 11. Bukti konkurensi PostgreSQL — `tests/Concurrency/pgsql/vendor-po-lifecycle-race.php`

Lingkungan uji: request HTTP sungguhan di proses dan koneksi terpisah, PostgreSQL 18.7 privat dengan 11 FK `RESTRICT`. Lock wait dibuktikan via `pg_stat_activity` + `pg_blocking_pids`. Harness kode lama dijalankan pada salinan aplikasi dengan `vendor` sendiri, bukan symlink.

| Skenario | Kode lama | Kode baru |
|---|---|---|
| V1 edit pending | sukses | sukses |
| V2 dua edit PO sama | tanpa tunggu; tidak terserialisasi | edit kedua **menunggu** (`select * from "job_sheets" … for update`); keduanya sukses; akhir = edit kedua |
| V3 edit dulu vs completion | completion tidak menunggu; edit basi menulis | completion **menunggu**, lalu menyelesaikan nilai hasil edit |
| V4 completion dulu vs edit | edit menunggu row lock, lalu **menulis ke PO completed** | edit **menunggu** lock Job Sheet, membaca `completed`, **ditolak**; nilai utuh |
| V5 edit PO completed | sukses (nominal 999.999) | ditolak, nilai utuh |
| V6 edit PO completed + dibayar | sukses (nominal berubah setelah dibayar) | ditolak, nilai utuh |
| V7 PO hilang setelah binding | **302 sukses palsu** (0 baris) | 302 "sudah tidak tersedia"; PO lain identik |
| D — DO (create + update) | tidak dikirim → **500** | semua varian tanpa 500; tipe salah → error validasi |
| Z | — | tanpa `40P01` |

**Kode lama 2/9, kode baru 9/9.** Evidence: `pgsql-vendor-po-lifecycle-race.json`, `…-old-code.json`.

## 12. Hasil regresi

| Suite | Hasil |
|---|---|
| Feature test baru | 8/8 |
| Laravel penuh | 523/523, 4.308 asersi |
| PG concurrency (Finance) / precision / integration | 21/21 · 48/48 · 16/16 |
| Vendor/upstream RESTRICT (8B, 9A, 9B) | 19/19 · 29/29 · 36/36 |
| ManualNumberConflict 12E / amount 11D (PO conflict) / DO race 8C / DocumentNumberRetry 12D | 7/7 · 6/6 · 10/10 · 13/13 |
| Lainnya (10B, 10C, 10D, 10E, 10F, 11B, 11C, 11E, 11F, 11H, 12C) | semua lulus |
| Audit residual 11A | E1–E7 tidak direproduksi |
| Build produksi | lulus (tanpa perubahan frontend) |
| Playwright smoke / print / quality / mutation | 57/57 · 5/5 · 448/448 · 26/26 |
| Visual | tidak dijalankan: tidak ada perubahan UI |

Ringkasan ada di `evidence/phase-9/12g-regression.json`.

## 13. Verifikasi development

- `upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data identik.
- `feasibility-integrity-readonly.sql`: 10/10 = 0.
- Tidak ada request tulis ke development.

## 14. Risiko residual

- Last-write-wins antar dua edit `pending` yang sah tetap terjadi (terserialisasi), sesuai keputusan B.
- Halaman `edit` (GET) PO non-pending masih dapat dibuka lewat URL langsung, tetapi simpan ditolak. UI daftar tetap hanya menawarkan edit untuk `pending`.
- `FinanceVendorPaymentController::pay` tetap tanpa lock (idempoten).
- Data production yang nominalnya sudah berubah setelah dibayar sebelum 12G tidak terdeteksi (tidak ada audit trail).
- Unique relasi 1:1 belum ada.

## 15. Backlog koreksi administratif

Fase terpisah untuk mengoreksi PO Vendor `completed`/`paid` mencakup:
- otorisasi admin khusus;
- alasan koreksi;
- audit trail dengan identitas pelaksana, nilai sebelum/sesudah, dan waktu;
- pemeriksaan dampak Finance (pembayaran yang sudah terjadi).

Kemungkinan perlu tabel audit, yang berarti migration dan keputusan terpisah.

## 16. Status production

Tidak diakses. Tidak ada migration, push, atau deploy. Status tetap **NO-GO** (12A/12B).

## 17. Commit lokal

Commit "fix(logistik): lock vendor PO edits and allow them only while pending; null-safe DO instructions (CP12G)" (basis `6dd5b5f`).
