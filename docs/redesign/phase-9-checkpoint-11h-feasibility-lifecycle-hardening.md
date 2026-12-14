# Fase 9 · Checkpoint 11H — Hardening Lifecycle Feasibility & Integritas Hilir (E6)

## 1. Executive summary

Feasibility Inquiry kini **terkunci begitu Quotation DPB ada**. Quotation DPB hanya dapat dibuat untuk Inquiry `feasible_inhouse`/`feasible_outhouse`. Job Sheet hanya terbit bila `execution_type` turunannya `inhouse`/`outhouse`. Halaman DPB menampilkan feasibility read-only saat terkunci.

Bukti:
- Harness PostgreSQL deterministik **6/6**; kode lama 0/6, dan mereproduksi Job Sheet `rejected`.
- Feature test baru **11/11**.
- Audit residual 11A: **E1–E7 seluruhnya tidak lagi direproduksi**.

Tidak ada migration, perubahan schema/data, Vendor Quotation, approval customer, Finance, PPC, Logistik, atau template cetak.

## 2. Root cause E6

Lihat 11G §2: `updateFeasibility` tanpa guard status/dokumen; Quotation store tanpa cek feasibility; Job Sheet menurunkan `execution_type` mekanis dari feasibility; PPC/Logistik hanya memproses `inhouse`/`outhouse`.

## 3. Aturan bisnis yang diterapkan

Sesuai sembilan keputusan checkpoint:

1. Feasibility dapat diubah selama belum ada Quotation.
2. Sesudahnya, perubahan ditolak.
3. **Jalur koreksi:** hapus Quotation pending/ditolak (8B), lalu nilai ulang. Diuji.
4. Quotation hanya untuk Inquiry `feasible_*`.
5. Job Sheet hanya bila turunannya `inhouse`/`outhouse`.
6. Tanpa sinkronisasi `execution_type`.
7. Vendor Quotation tidak diubah.
8. PO historis tidak disentuh.
9. Tanpa CHECK/migration.

## 4. Desain lock feasibility

`DpbInquiryController::updateFeasibility`, di dalam transaksi (10E):

1. `inquiries(I) FOR UPDATE`.
2. Hilang → `Inquiry sudah tidak tersedia.`
3. **`quotation()->exists()` → `Feasibility tidak dapat diubah karena Inquiry sudah memiliki Quotation.`** (redirect ke halaman Show). Langkah ini terjadi sebelum validasi dan sebelum update, vendor, atau Vendor Quotation, sehingga tidak ada efek samping.
4. Validasi, update, vendor, dan VQ seperti sebelumnya.

Quotation DPB mengunci baris Inquiry yang sama lebih dulu (10C), sehingga tidak ada Quotation yang dapat lahir di antara cek dan commit.

`show()` menambahkan prop `feasibilityLocked` (cermin guard).

## 5. Guard Quotation

`DpbQuotationController::store`, setelah lock Inquiry (10C) dan cek "sudah dibuat": bila feasibility terkunci bukan `feasible_*`, respons `Quotation hanya dapat dibuat untuk Inquiry yang dinyatakan layak (inhouse atau outhouse).`

Penolakan terjadi sebelum loop nomor 11F, sehingga tidak ada nomor yang dialokasikan. Verifikasi produk, total, retry 11F, aturan satu Quotation, dan otorisasi tetap.

## 6. Guard Job Sheet

`DpbJobSheetController::store`, setelah lock PO (10D) dan cek "sudah dibuat": bila `execution_type` turunan bukan `inhouse`/`outhouse`, respons `Job Sheet tidak dapat dibuat karena feasibility Inquiry bukan inhouse atau outhouse.`

Penolakan terjadi sebelum alokasi nomor. **Tanpa lock Inquiry tambahan:** PO berarti Quotation ada, dan feasibility sudah beku. Urutan lock tetap PO → (baca Inquiry), tanpa siklus. Guard ini juga melindungi PO historis atau hasil SQL langsung untuk Inquiry tidak feasible.

## 7. Perubahan UI

`DPB/Inquiries/Show.jsx`: bila `feasibilityLocked`, kedua kartu keputusan (normal dan khusus) tidak dirender. Sebagai gantinya tampil panel `role="status"` dengan ikon kunci (`text-signal`), judul "Keputusan kelayakan dikunci", penjelasan jalur koreksi, dan badge feasibility saat ini (informasi tidak hilang).

Token desain yang sudah ada dipakai (border/canvas/ink). Halaman lain tidak berubah. Baseline visual `dpb-inquiries-show` memakai Inquiry pending (tidak terkunci), sehingga tidak terdampak.

## 8. Hasil konkurensi — `tests/Concurrency/pgsql/feasibility-lifecycle-race.php`

Lingkungan uji: request HTTP sungguhan di proses dan koneksi terpisah, PostgreSQL 18.7 privat, 11 FK `RESTRICT`. Lock wait dibuktikan via `pg_stat_activity` + `pg_blocking_pids`.

| Skenario | Menunggu? | Hasil |
|---|---|---|
| A — feasibility (→ rejected) dulu | Quotation menunggu lock Inquiry | Quotation ditolak (tidak feasible); 0 Quotation |
| B — Quotation dulu | feasibility menunggu lock Inquiry | Quotation dibuat; feasibility ditolak (terkunci) |
| C1 — feasibility dulu vs Job Sheet | tidak (lock berbeda) | feasibility ditolak; Job Sheet `inhouse` |
| C2 — Job Sheet dulu vs feasibility | tidak | sama |
| D — alur E6 11A (Quotation → approval → PO → ubah ke rejected → Job Sheet → PPC) | — | perubahan ditolak; Job Sheet `inhouse`, PPC memulainya (`in_progress`) |
| Z | — | tanpa `40P01`, tanpa 500, 0 Job Sheet di luar inhouse/outhouse |

**Kode baru 6/6; kode lama 0/6.** Pada kode lama, C2 dan D menghasilkan Job Sheet `rejected`, dan A/B membuat Quotation/perubahan tanpa guard. Evidence ada di `pgsql-feasibility-lifecycle-race*.json`.

## 9. Feature tests — `tests/Feature/FeasibilityLifecycleTest.php`

**11/11.**

| Test | Isi |
|---|---|
| A | Feasibility dapat diubah sebelum Quotation |
| B–G, O, Q | Tahap B/C/D/E/F/G: tiga arah perubahan ditolak, snapshot 7 tabel identik (tanpa vendor/VQ baru, VQ lama utuh) |
| Koreksi | Hapus Quotation pending lalu nilai ulang berhasil |
| H, I, J, O | Quotation untuk inhouse/outhouse berhasil; pending/rejected ditolak tanpa alokasi nomor |
| K–O | Job Sheet inhouse/outhouse berhasil; PO historis untuk rejected/pending ditolak tanpa perubahan |
| D | Reproduksi E6: Job Sheet masuk antrean PPC |
| P | Ketua DPB/PPC/customer → 403 |
| R | Retry nomor 11F tetap berfungsi |
| S | Aturan satu Job Sheet per PO (10D) |
| T | Prop UI `feasibilityLocked` false/true |

`DpbQuotationCreationRaceTest::test_d` (karakterisasi 10C "Inquiry rejected tetap diterima") **diperbarui** sesuai keputusan 4.

Fixture harness `quotation-creation-race.php` (10C) disesuaikan, karena Quotation kini butuh Inquiry feasible sedangkan R2 hanya menghapus pending/rejected:
- skenario sisi-pembuatan memakai Inquiry feasible (R2 lalu ditolak oleh guard-nya);
- skenario delete-first memakai Inquiry pending.

Harness tetap 8/8.

## 10. Regression

| Suite | Hasil |
|---|---|
| Laravel penuh | 495/495, 4.118 asersi |
| PostgreSQL concurrency / precision / integration | 21/21 · 48/48 · 16/16 |
| Feasibility 10E / Quotation 10C / Quotation number 11F / Job Sheet 10D / Quotation edit 11B / Approval 10B | 5/5 · 8/8 · 7/7 · 8/8 · 5/5 · 8/8 |
| Inquiry 10F / RFQ 11E / Invoice payment 11C / PO conflict 11D / DO 8C / Delete 8B | 3/3 · 9/9 · 8/8 · 6/6 · 10/10 · 19/19 |
| Upstream RESTRICT 9A / Migration verification 9B | 29/29 · 36/36 |
| Audit residual 11A | **E1–E7 tidak lagi direproduksi** |
| Build | lulus |
| Playwright smoke / print / quality | 55/55 · 5/5 · 431/431 (Inquiry DPB, Quotation, Job Sheet, antrean PPC & Logistik) |
| Playwright mutation | 26/26 (buat Quotation, approval/penolakan customer) |

Controller approval customer, PPC, Logistik, Finance, model, migration, route, `app/Support`, dan template cetak tidak berubah (`git diff` kosong). Ringkasan ada di `evidence/phase-9/11h-regression.json`.

## 11. Verifikasi data historis

`tests/Preflight/feasibility-integrity-readonly.sql` dijalankan read-only ke development: **10/10 pemeriksaan = 0**. Tidak ada data yang diubah. Produksi tidak diperiksa (perlu izin operator terpisah).

## 12. Verifikasi development

`upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data identik. Tidak ada request tulis ke development.

## 13. Risiko residual

- **Data produksi lama:** data tidak konsisten yang mungkin ada di produksi (Q1–Q9) tetap; Job Sheet `rejected` lama masih tidak dapat diproses (hapus via 8B bila pending). Jalankan preflight read-only sebelum deployment.
- **Penilaian ulang:** butuh menghapus Quotation pending/ditolak. Setelah approval tidak ada jalur koreksi (tidak ada workflow pembatalan, sesuai keputusan).
- **Vendor pembanding:** menambah vendor pembanding setelah Quotation kini ikut tertutup karena perubahan feasibility ditolak seluruhnya (keputusan 7: VQ tidak diubah).
- **Pertahanan aplikasi saja:** perlindungan berlaku di lapisan aplikasi; tanpa CHECK constraint (keputusan 9).
- **Halaman create:** `create()` Quotation masih dapat dibuka langsung untuk Inquiry tidak feasible, tetapi penyimpanannya ditolak.

## 14. Status production

Tidak diakses. Tidak ada migration, rollback, push, atau deploy.

## 15. Commit lokal

Commit "fix(dpb): lock feasibility once a quotation exists (CP11H)" (basis `333a698`).
