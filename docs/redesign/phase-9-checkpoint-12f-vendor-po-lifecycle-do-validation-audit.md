# Fase 9 · Checkpoint 12F — Audit Lifecycle PO Vendor & Validasi Delivery Order (DESIGN-ONLY)

Audit dan desain saja. Tidak ada controller, model, route, frontend, validation rule, migration, schema, data, Finance, atau template yang diubah.

Tambahan checkpoint ini:
- harness karakterisasi `tests/Concurrency/pgsql/vendor-po-do-audit.php`;
- evidence `evidence/phase-9/pgsql-vendor-po-do-audit.json`;
- dokumen ini.

Eksperimen tulis hanya di PostgreSQL 18.7 sekali pakai (11 FK `RESTRICT`), lewat request HTTP sungguhan.

## 1. Executive summary

Ketiga risiko **terbukti** pada kode saat ini:

| Risiko | Bukti | Klasifikasi |
|---|---|---|
| A — PO Vendor `completed` (bahkan sudah **dibayar** Finance) masih dapat diedit nomor dan nominalnya | `PATCH /logistik/outbound-pos/{id}` → 302 sukses. Nominal dibayar 1.000 berubah menjadi 999.999 setelah `payment_status = paid`. Halaman edit tetap terbuka (GET 200) | Bertentangan dengan UI (tombol edit hanya untuk `pending`) dan status `completed` yang terminal (R3). Tidak ada aturan tertulis yang melarang edit field. **Perlu konfirmasi bisnis** |
| B — Dua edit PO yang sama saling menimpa; edit basi tetap tertulis setelah PO diselesaikan | V2: kedua request 302, satu perubahan hilang tanpa pemberitahuan. V3: edit yang terikat saat `pending` menulis nominal baru setelah PO `completed`. V4: edit menunggu row lock penyelesaian, lalu tetap menulis ke PO `completed` | Defect teknis (*lost update* / stale write) |
| C — DO tanpa kunci `forwarding_instructions` | create dan update → **500** `ErrorException: Undefined array key` | Defect teknis (request non-UI; UI selalu mengirim kunci). Field secara bisnis **opsional** |

**Usulan:**
- **Teknis, tanpa keputusan bisnis:** lock + baca ulang di update PO Vendor (B), dan akses aman `?? null` untuk DO (C).
- **Perlu persetujuan:** imutabilitas PO `completed`/`paid` (A), serta jalur koreksi administratif bila dibutuhkan.

## 2. Matriks lifecycle PO Vendor

Status: `outbound_pos.status` `pending | completed`. `payment_status` (enum DB) `unpaid | paid`. Vendor tidak dapat diubah lewat endpoint mana pun.

| Status PO (pembayaran) | Operasi | Saat ini (kode) | Terdokumentasi / UI | Risiko | Keputusan bisnis? |
|---|---|---|---|---|---|
| — | buat (`store`) | lock Job Sheet; wajib `outhouse`, belum ada PO, Job Sheet tidak `completed`; Job Sheet → `in_progress` (12E: konflik nomor → validasi) | R3: sama | — | tidak |
| `pending` (`unpaid`) | edit nomor/nominal (`update`) | diizinkan; **tanpa transaksi, lock, atau baca ulang** | UI: tombol edit hanya untuk `pending` | lost update antar-edit; edit basi setelah penyelesaian | tidak (teknis) |
| `pending` | selesaikan (`updateStatus`) | lock Job Sheet → PO; hanya `pending → completed`; Job Sheet `in_progress → completed` | R3: `completed` terminal | — | tidak |
| `completed` (`unpaid`) | edit nomor/nominal | **diizinkan** (endpoint dan halaman edit terbuka) | UI tidak menawarkan; R3 menyatakan status terminal | nominal tagihan vendor berubah setelah barang diterima; nominal yang dilihat Finance saat membayar berbeda | **ya** |
| `completed` | bayar (`FinanceVendorPaymentController::pay`) | hanya bila `completed`; tanpa lock (idempoten: set `paid`) | — | — | tidak |
| `completed` (`paid`) | edit nomor/nominal | **diizinkan** | UI tidak menawarkan | nominal pembayaran historis berubah (evidence: 1.000 → 999.999 setelah dibayar); referensi nomor PO berubah | **ya** |
| semua | hapus | tidak ada endpoint hapus PO Vendor; FK `RESTRICT` dari Job Sheet / vendor | — | — | — |

**Referensi hilir:**
- Finance Vendor Payments menampilkan `amount` dan `po_number` secara langsung.
- Tidak ada template cetak resmi untuk PO Vendor (bukan bagian lima template).
- Dashboard Logistik menghitung Job Sheet outhouse tanpa PO.

## 3. Reproduksi edit PO completed (V1)

Alur yang sah:
1. `store` membuat VPO-12F-1 dengan nominal 1.000; Job Sheet → `in_progress`.
2. `updateStatus` → `completed`; Job Sheet → `completed`.
3. Finance `pay` → `payment_status = paid`.

Hasil sesudahnya:
- `GET …/edit` → **200**.
- `PATCH` (nomor `VPO-12F-1-UBAH`, nominal `999999`) → **302 "Outbound PO berhasil diperbarui."**
- Database: nomor dan nominal berubah, `status = completed`, `payment_status = paid`, vendor tetap. Job Sheet tetap `completed`.

`update()` hanya menerima `po_number` dan `amount`, sehingga vendor dan field lain tidak dapat diubah. UI daftar hanya menampilkan tombol edit untuk `pending`, tetapi URL edit dan endpoint tidak menolak.

## 4. Reproduksi update bersamaan

| Skenario | Interleaving | Lock wait | Hasil |
|---|---|---|---|
| V2 — dua edit PO yang sama | edit 1 dijeda setelah route binding; edit 2 (B: 2.222) selesai; edit 1 (A: 1.111) melanjutkan | **tidak ada** (edit tanpa transaksi/lock) | keduanya 302; akhir = A. Perubahan B **hilang tanpa pemberitahuan** |
| V3 — edit basi vs penyelesaian | edit terikat saat `pending` dijeda; `updateStatus` menyelesaikan PO; edit melanjutkan | tidak ada | PO `completed` dengan nominal baru 3.333 |
| V4 — penyelesaian memegang lock dulu | `updateStatus` dijeda setelah `outbound_pos … for update`; edit menyusul | **ya**: `update "outbound_pos" …` menunggu row lock penyelesaian (edge `pg_blocking_pids`) | setelah penyelesaian commit, UPDATE edit tetap berjalan: PO `completed` bernominal 4.444 |

Tanpa HTTP 500 dan tanpa deadlock. Data akhir **tidak konsisten secara bisnis**: perubahan hilang, atau nominal berubah setelah `completed`. Secara teknis data tetap valid.

## 5. Matriks validasi Delivery Order

Field `delivery_orders.forwarding_instructions`: `text NULL`, ada di `$fillable`, tanpa cast. Validasi `'forwarding_instructions' => 'nullable|string'`. Form (`DeliveryOrderEditor`) berlabel **"(Opsional)"** dan selalu mengirim kunci (`''`). Kolom ini ditampilkan di cetak DO (template tidak disentuh).

| Varian (create, request langsung) | Hasil | Tersimpan |
|---|---|---|
| A — nilai valid | 302 sukses | `'Kirim pagi hari'` |
| B — string kosong | 302 sukses (dikonversi `null` oleh middleware) | `NULL` |
| C — `null` | 302 sukses | `NULL` |
| D — kunci tidak dikirim | **500** `ErrorException: Undefined array key "forwarding_instructions"` | tidak ada DO (transaksi rollback) |
| E — tipe salah (array) | 302 dengan error validasi "must be a string" | tidak ada |
| update, kunci tidak dikirim | **500** dengan error yang sama (`update()` memakai `$validated['forwarding_instructions']`) | — |

## 6. Root cause

- **A:** `update()` dan `edit()` tidak memeriksa status. Status hanya dibatasi di UI.
- **B:** `update()` memakai model route-binding dan `$outboundPo->update()` langsung, tanpa transaksi, `lockForUpdate`, atau baca ulang. Ini berbeda dari `store`/`updateStatus`, yang mengunci Job Sheet lalu PO.
- **C:** `$validated[...]` diakses langsung untuk field `nullable`. `validated()` hanya memuat kunci yang dikirim.

## 7. Aturan bisnis existing

- **R3 (Checkpoint 3B):** PO Vendor `pending → completed` saja; `completed` terminal; urutan lock Job Sheet → PO Vendor.
- **UI:** edit hanya untuk `pending`. Finance membayar hanya PO `completed`.
- **11D/12E:** nominal ≤ `numeric(15,2)`; konflik nomor menjadi error validasi.
- **Tidak ada aturan tertulis** apakah nomor/nominal PO `completed` atau `paid` boleh dikoreksi, atau siapa yang boleh mengoreksi.
- `forwarding_instructions` opsional (label UI, kolom `NULL`, validasi `nullable`).

## 8. Usulan perbaikan minimal (belum diimplementasikan)

**B — teknis, tanpa keputusan bisnis:**
- `update()` dibungkus transaksi dengan urutan lock yang sama seperti `store`/`updateStatus`: `job_sheets(JS) FOR UPDATE` → `outbound_pos(PO) FOR UPDATE`, lalu keputusan dari baris terkunci.
- Bila PO hilang: pesan terkontrol.
- `ManualNumberConflict` (12E) tetap membungkus.
- **Hasil yang diharapkan:** edit kedua menunggu lalu menulis di atas hasil edit pertama. Ini tetap *last write wins*, tetapi terserialisasi. Mencegah kehilangan edit secara diam-diam memerlukan token versi (`updated_at` dari form), yang merupakan perubahan UI dan kontrak, sehingga **opsional dan perlu persetujuan**.

**A — perlu keputusan bisnis:**
- Opsi 1 (direkomendasikan, sesuai UI dan R3): di dalam lock, tolak edit bila `status !== 'pending'`. `edit()` mengarahkan kembali dengan pesan yang sama.
- Opsi 2: izinkan koreksi `completed`/`unpaid`, tolak bila `paid`.
- Opsi 3: jalur koreksi administratif terpisah (peran, audit trail). Ini workflow baru.

Pesan dan perilaku `edit()` mengikuti keputusan. Dengan opsi 1, V3/V4 menjadi "ditolak karena sudah selesai".

**C — teknis:**
- `'forwarding_instructions' => $validated['forwarding_instructions'] ?? null` pada `store` dan `update`. Perilaku UI identik; kunci yang hilang diperlakukan sama seperti kosong/null.
- **Tidak** menjadikan field wajib, karena field ini opsional secara bisnis.
- Alternatif setara: aturan `present|nullable|string`, tetapi kunci yang hilang lalu menjadi error validasi, bukan disimpan `NULL`. Pilih `?? null` agar konsisten dengan B/C (kosong ≡ tidak dikirim).
- Tanpa perubahan frontend.

**Lock order:** usulan B memakai urutan existing (Job Sheet → PO Vendor), sama dengan `store`/`updateStatus`. Finance `pay` tidak mengunci; bila keputusan A memilih opsi 2, `pay` juga perlu lock PO, dan itu menyentuh Finance sehingga harus disetujui terpisah.

## 9. Keputusan yang memerlukan persetujuan

1. Apakah PO Vendor `completed` boleh diedit (nomor/nominal)? Apakah PO yang sudah `paid` boleh diedit? (opsi 1/2/3)
2. Bila koreksi diperlukan: siapa yang berwenang, dan apakah perlu audit trail? (workflow baru)
3. Perlukah deteksi edit bersamaan (token versi + pesan "data telah diubah pengguna lain"), atau cukup serialisasi?
4. Konfirmasi bahwa `forwarding_instructions` tetap opsional dan kunci yang hilang disimpan `NULL`.

## 10. Rencana regresi untuk implementasi berikutnya

- **Feature test baru:** PO Vendor update (normal, `completed`, `paid`, hilang, otorisasi, validasi nominal dan nomor 11D/12E), serta DO create/update (varian A–E).
- **Harness PostgreSQL:** V2/V3/V4 versi baru, dengan lock wait pada `job_sheets`/`outbound_pos` dan hasil sesuai keputusan A. `manual-number-race` (12E), `document-number-race` (12D), `do-race` (8C).
- **Suite lain:** Vendor/upstream RESTRICT (8B, 9A, 9B), `LogistikTransitionTest`, `PoConflictVendorOverflowTest`, `ManualNumberConflictTest`, `DocumentNumberAllocationTest`, Laravel penuh.
- **Playwright:** smoke, print 5/5, quality/axe, mutation. Visual hanya bila `edit()`/UI berubah.

Test yang ada tidak diubah pada checkpoint ini.

## 11. Verifikasi development

- `upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data identik.
- `feasibility-integrity-readonly.sql`: 10/10 = 0.
- Development memiliki 0 PO Vendor dan 0 DO, sehingga tidak ada data historis yang terdampak di development. Tidak ada request tulis.

## 12. Risiko residual

- Sampai diperbaiki: lost update PO Vendor, edit nominal setelah dibayar, dan 500 pada DO tanpa kunci field (hanya request non-UI).
- **Data historis production:** PO Vendor yang nominalnya sudah berubah setelah dibayar tidak dapat dideteksi, karena tidak ada audit trail. Preflight 12B hanya menghitung nilai di atas kapasitas.
- `FinanceVendorPaymentController::pay` tanpa lock (idempoten; tidak dinilai sebagai defect di sini).

## 13. Status production

Tidak diakses. Status tetap **NO-GO** (12A/12B).

## 14. Commit lokal

Commit "docs: 12F vendor PO lifecycle and delivery order validation audit" (basis `c330646`).
