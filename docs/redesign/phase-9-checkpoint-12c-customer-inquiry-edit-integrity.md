# Fase 9 · Checkpoint 12C — Integritas Edit Inquiry Customer & Lampiran

## 1. Executive summary

`InquiryController::update` kini memutuskan dari **baris Inquiry yang dikunci di dalam transaksi**, yaitu lock yang sama yang diambil lebih dulu oleh feasibility DPB (10E/11H), pembuatan Quotation (10C), dan hapus R2.

Lampiran baru disimpan hanya setelah pemeriksaan status. Bila transaksi gagal, hanya file baru milik request itu yang dihapus. Lampiran lama dihapus **setelah commit**; sebelumnya dihapus sebelum database ditulis.

**Aturan bisnis tidak berubah.** Edit hanya diperbolehkan saat feasibility `pending`, seperti di `edit()`/`update()` sebelumnya, sehingga tidak perlu STOP untuk keputusan bisnis. Edit setelah Quotation sudah ditolak oleh aturan itu, karena Quotation mensyaratkan feasibility diputuskan (11H).

Bukti:
- Harness PostgreSQL **7/7** (kode lama 3/7).
- Feature test **7/7** (kode lama 4/7).
- Seluruh regresi lulus.

Tidak ada perubahan schema, migration, route, UI, Finance, atau template cetak.

## 2. Root cause

Alur `update()` lama:
1. Pemilik dan status `pending` dicek pada model route-binding.
2. Validasi.
3. **Hapus lampiran lama dari disk.**
4. Simpan lampiran baru.
5. `$inquiry->update()` tanpa transaksi dan tanpa lock.

Akibatnya:
- **(a) Edit menimpa isi yang sudah dinilai DPB.** Request yang terikat saat `pending` tetap menulis `request_type`/detail/lampiran setelah DPB memutuskan feasibility. Ini dapat terjadi karena edit dimulai sebelum keputusan, atau karena UPDATE menunggu row lock DPB lalu menulis setelahnya.
- **(b) Kegagalan database merusak referensi file.** Database tetap merujuk lampiran lama yang sudah terhapus, dan lampiran baru tertinggal.
- **(c) Dua edit tidak terserialisasi.** Edit kedua memakai path basi.

Public RFQ tidak memiliki endpoint edit, dan tidak ada endpoint edit Inquiry lain.

## 3. Reproduksi kode lama — `tests/Concurrency/pgsql/inquiry-edit-race.php`

Lingkungan uji: request HTTP sungguhan di proses dan koneksi terpisah, PostgreSQL 18.7 privat dengan 11 FK `RESTRICT`, lampiran di direktori sekali pakai. Lock wait dibuktikan via `pg_stat_activity` + `pg_blocking_pids`.

| Skenario | Kode lama (3/7) | Kode baru (7/7) |
|---|---|---|
| A — trigger `23514` pada UPDATE setelah file baru disimpan | 500; DB merujuk `lama.pdf` yang **sudah terhapus**; file baru tertinggal | 500 dengan SQLSTATE asli; Inquiry dan `lama.pdf` utuh; file baru dihapus |
| B1 — edit customer memegang lock dulu | (tanpa lock; urutan kebetulan konsisten) | DPB **menunggu** lock Inquiry, lalu memutuskan atas isi yang sudah diedit; lampiran lama dihapus setelah commit |
| B2 — DPB memegang lock dulu | UPDATE customer menunggu row lock DPB, lalu **menimpa** isi setelah keputusan (`request_type` → Konsultasi pada Inquiry `feasible_inhouse`) | edit **menunggu** lock, membaca keputusan, ditolak; isi dan lampiran yang dinilai DPB tetap |
| B3 — form edit basi (terikat saat pending, DPB memutuskan di antaranya) | menimpa | ditolak; isi dan lampiran tetap |
| C — Inquiry sudah ber-Quotation | ditolak (aturan lama) | ditolak |
| E — dua edit pada Inquiry yang sama, masing-masing dengan lampiran baru | edit kedua tidak menunggu; tidak terserialisasi | edit kedua **menunggu**, melihat lampiran edit pertama, menggantinya; tepat 1 file yang dirujuk |
| Z | — | tanpa `40P01`; trigger uji terhapus |

Evidence: `pgsql-inquiry-edit-race.json`, `pgsql-inquiry-edit-race-old-code.json`.

**Catatan validitas, dua kesalahan harness diperbaiki selama checkpoint:**
1. Harness awalnya mencocokkan nama file seed dengan ID Inquiry. Pada run regresi (sequence ID sudah maju) ini memberi 3/7 palsu untuk kode baru. Diperbaiki dengan memetakan ID ke path asli.
2. Satu run ulang "kode lama" sempat memakai `vendor` symlink yang memuat controller baru, sehingga hasilnya 7/7 palsu. Dijalankan ulang dengan salinan `vendor` sendiri dan sequence ID yang sudah maju: lama 3/7, baru 7/7.

## 4. Desain locking

```
validasi request (aturan lama)            ← tanpa lock, tanpa file
DB::transaction:
  inquiries(I) FOR UPDATE                 ← lock yang sama dengan feasibility DPB, Quotation store, R2
  tidak ada              → "Inquiry sudah tidak tersedia."
  bukan pemilik          → 403
  feasibility ≠ pending  → "Inquiry yang sudah diproses tidak dapat diubah."  (pesan lama)
  simpan lampiran baru (bila ada)  →  update baris terkunci
commit → hapus lampiran yang diganti
```

- Pre-check lama pada model binding dipertahankan sebagai respons cepat.
- Keputusan akhir **selalu** diambil dari baris terkunci.
- Hanya satu lock (baris Inquiry), diambil pertama, sehingga tidak ada urutan lock baru dan tidak ada risiko siklus.

## 5. Desain lifecycle file

| Kondisi | Hasil |
|---|---|
| Validasi gagal | tidak ada file disimpan |
| Inquiry hilang / bukan pending / bukan pemilik | tidak ada file disimpan; tidak ada perubahan |
| Error database (atau exception lain) setelah file baru disimpan | rollback; **hanya** file baru request ini dihapus (path dari `store()` request ini); lampiran lama tetap dirujuk dan ada |
| Sukses tanpa lampiran baru | lampiran lama tetap |
| Sukses dengan lampiran baru | lampiran lama (path dari **baris terkunci**, milik Inquiry ini) dihapus setelah commit |

Path yang dihapus tidak pernah berasal dari request. Tidak ada background job atau service storage baru.

**Residual:** bila proses PHP mati di antara `store()` dan commit, file baru dapat tertinggal. Bila mati di antara commit dan penghapusan, lampiran lama menjadi tak dirujuk.

## 6. Feature tests — `tests/Feature/InquiryEditIntegrityTest.php`

**7/7, 35 asersi** (SQLite, `Storage::fake`). Setiap kasus memeriksa baris Inquiry dan seluruh file di disk, termasuk file historis milik customer lain.

| Test | Isi |
|---|---|
| A, C | edit valid dengan lampiran baru: isi berubah, lampiran lama dihapus setelah commit, file lain tetap |
| B, G | edit tanpa lampiran baru: lampiran lama tetap |
| D, E, F, N | error database lain (`NOT NULL`, `23000`) terlihat; baris dan file identik; lampiran lama ada; file baru dihapus |
| H | Inquiry dihapus setelah route binding: `Inquiry sudah tidak tersedia.`, tanpa file baru |
| I, J | customer lain / DPB → 403; validasi gagal tanpa perubahan |
| K, L, M, O | DPB memutuskan setelah binding (form basi), sudah diputuskan (outhouse/rejected), ber-Quotation: ditolak tanpa perubahan; file historis tetap |
| — | dua edit berturut-turut: tidak ada file yatim |

**Kode lama: 4/7.** D/E/F (file lama terhapus, file baru tertinggal), H (sukses palsu), dan K (form basi menimpa) gagal.

## 7. Konkurensi PostgreSQL

Lihat §3. Skenario A–E spesifikasi checkpoint terpetakan sebagai berikut:

| Spesifikasi | Skenario harness |
|---|---|
| A (customer dulu) | B1 |
| B (DPB dulu) | B2 + B3 |
| C (Quotation vs edit) | C. Pembuatan Quotation mensyaratkan feasibility diputuskan, dan keduanya mengunci baris yang sama |
| D (kegagalan disuntikkan) | A |
| E (dua edit) | E |

## 8. Regression

| Suite | Hasil |
|---|---|
| Feature test baru | 7/7 |
| Laravel penuh | 502/502, 4.153 asersi |
| PostgreSQL concurrency / precision / integration | 21/21 · 48/48 · 16/16 |
| Inquiry 10F / RFQ 11E / Feasibility 11H / Feasibility 10E | 3/3 · 9/9 · 6/6 · 5/5 |
| Quotation creation 10C / Quotation number 11F / Quotation edit 11B / Approval 10B | 8/8 · 7/7 · 5/5 · 8/8 |
| Job Sheet 10D / DO 8C / Delete 8B / Invoice payment 11C / PO conflict 11D | 8/8 · 10/10 · 19/19 · 8/8 · 6/6 |
| Upstream RESTRICT 9A / Migration verification 9B | 29/29 · 36/36 |
| Audit residual 11A | E1–E7 tidak direproduksi |
| Playwright smoke / print / quality | 57/57 · 5/5 · 448/448 (Inquiry customer, feasibility DPB, Quotation DPB, approval customer) |
| Playwright mutation | 26/26 (termasuk edit Inquiry customer lewat UI) |
| Build | aset tidak berubah (tanpa perubahan frontend); aset yang dipakai Playwright dibangun dari kode yang sama |
| Visual | tidak dijalankan: tidak ada perubahan tampilan (`AGENTS.md` mewajibkannya hanya untuk perubahan visual) |

Ringkasan ada di `evidence/phase-9/12c-regression.json`.

## 9. Verifikasi development

`php tests/Preflight/upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data identik. `feasibility-integrity-readonly.sql`: 10/10 = 0. Tidak ada request tulis ke development.

## 10. Risiko residual

- File dapat tertinggal atau menjadi tak dirujuk bila proses PHP mati di tengah lifecycle (§5). Rekonsiliasi dijadwalkan di roadmap 12H.
- Lampiran Inquiry yang dihapus R2 tetap tidak dihapus dari disk (perilaku lama; keputusan retensi 12A §8 #7).
- Risiko 12A lain belum ditangani: nomor JS/DO/Invoice (12D), nomor manual PO Vendor dan edit nomor Quotation (12E), harness `run.php`, unique 1:1.

## 11. Status production

Tidak diakses. Tidak ada migration, rollback, push, atau deploy. Status production tetap **NO-GO** (12A/12B).

## 12. Commit lokal

Commit "fix(customer): lock the inquiry and delete replaced attachments after commit (CP12C)" (basis `6670e76`).
