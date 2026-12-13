# Fase 9 · Checkpoint 12A — Audit Penutupan Fase 9 & Kesiapan Production (READ-ONLY)

Audit dan desain saja. Tidak ada kode aplikasi, migration, schema, data, snapshot, atau test expectation yang diubah. Production tidak diakses.

Tambahan checkpoint ini: dokumen ini dan `evidence/phase-9/12a-closure-readonly.json`, berisi output verifier, query feasibility, katalog constraint, dan setelan server development (semuanya read-only).

## 1. Executive summary

- **Fase 9 (CP1–11I):**
  - 50+ commit lokal.
  - 14 controller, 2 model (`Inquiry`, `User`), 3 helper `app/Support`, dan 4 migration berubah.
  - Frontend Fase 9 berubah sedikit: 9 file, sebagian besar penghapusan modul legacy.
  - ±100 file test dan ±120 dokumen/evidence ditambahkan.
  - Working tree bersih; tidak ada perubahan lokal yang belum di-commit.
- **E1–E7 (11A) telah ditutup** di lapisan aplikasi dengan bukti kode lama gagal / kode baru lulus pada PostgreSQL terisolasi. Audit residual 11A (run terakhir di 11H) tidak mereproduksi satu pun.
- **Development:** 32 migration, 0 pending, 11 FK `RESTRICT`, unique 5B aktif, verifier 16/16, integritas feasibility 10/10 = 0.
- **Masih terbuka:**
  - Tiga generator nomor (Job Sheet, DO, Invoice) memakai pola E3 yang **belum direproduksi**.
  - Dua jalur nomor manual (PO Vendor, edit nomor Quotation) masih dapat 500 pada konflik bersamaan.
  - **Temuan baru (code review):** edit Inquiry customer tanpa lock dan menghapus lampiran lama sebelum menulis.
  - Relasi 1:1 tanpa unique constraint.
  - Lifecycle file tanpa rekonsiliasi.
  - Harness `run.php` masih bergantung urutan start di bawah beban.
- **Production:** belum pernah diperiksa. Versi, data, duplikat/orphan, backup, dan restore tidak diketahui.

**Rekomendasi: NO-GO saat ini.** Status menjadi CONDITIONAL GO setelah paket preflight dan rehearsal production (§11, 12B) selesai dan lulus.

## 2. Inventaris checkpoint Fase 9

| Kelompok | Checkpoint (commit) | Isi | Evidence |
|---|---|---|---|
| Data/hapus | CP1 (`cd8e26d`) | blokir hapus yang menghapus riwayat (R2, R4) | feature test |
| Finance | 2A–2D (`b53c7f3`…`efb0baf`), 3 (`c63b4a6`) | hardening invoice/quotation/receipt/DP, nominal non-negatif, terbilang server, migration unique 5B, harness concurrency | Laravel, `pgsql/run.php` |
| PPC/Logistik | 3B–3C (`71f9b81`, `c6703d2`, `d607dda`) | lock + transisi resmi, completed terminal | Laravel, PG |
| Legacy/deps | 4–4B (`af2dfa2`…`af31e4d`) | hapus modul Requests, pin minimatch | build/test |
| Unique 5B | 5A–5C (`6d8d175`, `becfd88`, `d68f182`) | unique `invoices.job_sheet_id`, `receipts.invoice_id`; runbook produksi | dev migration, runbook |
| Terbilang/presisi | 6A–6E.3 (`77e65c7`…`53c46c4`) | terbilang server, A2 precision-safe storage | fixture matriks, `precision-persistence` 48/48, `rounding-parity` |
| Vendor FK | 7A–7F (`b076e63`…`bf7117e`) | RESTRICT vendor; preflight, backup/restore, apply dev | runbook 7D, rehearsal 7E |
| Race hapus/DO | 8A–8C (`65dd934`, `71015bd`, `3b4d93b`) | lock hapus Quotation/Job Sheet, DO | `delete-race` 19/19, `do-race` 10/10 |
| Finance FK | 8D–8H (`f1223ea`…`cc175dd`) | RESTRICT finance/operasional | runbook 8F, rehearsal 8G |
| Upstream FK | 9A–9E (`ab3bf1f`…`153782d`) | RESTRICT hulu; preflight, backup/restore, apply dev | verifier 16/16, 9A 29/29, 9B 36/36 |
| Race pembuatan | 10A–10F (`f5138c3`…`a46f2fc`) | approval, Quotation, Job Sheet, feasibility/VQ, Inquiry & sesi | harness per checkpoint |
| Residual | 11A (`7e733cc`) | 7 defect E1–E7 terbukti | `residual-audit.php` |
| E4 | 11B (`9438c23`) | Quotation approved immutable | 10 test, PG 5/5 (lama 2/5) |
| E5 | 11C (`ae12ede`) | bukti bayar & kuitansi | 11 test, PG 8/8 (lama 2/8) |
| E1+E7 | 11D (`7803d45`) | konflik nomor PO, overflow PO Vendor | 11 test, PG 6/6 (lama 1/6) |
| E2 | 11E (`4ad8c5c`) | nomor RFQ | 7 test, PG 9/9 (lama 2/9) |
| E3 | 11F (`ff3508b`) | nomor Quotation | 9 test, PG 7/7 (lama 4/7) |
| E6 | 11G (`191e94d`), 11H (`8b3ff1c`), 11I (`03f879d`) | desain, guard lifecycle feasibility, visual closure | 11 test, PG 6/6 (lama 0/6); visual 51/13 |

Setiap checkpoint memiliki laporan `docs/redesign/phase-9-checkpoint-*.md` dan evidence JSON. Pengecualian: checkpoint awal (CP1–4) memakai catatan di `business-risk-register.md`/laporan aksesibilitas, tanpa JSON per checkpoint.

## 3. Audit git & repository

- Branch `redesign/foundation`, **bersih**, tanpa stash. Tidak ada perubahan lokal yang tidak terkait.
- **Diff Fase 9 (`cd8e26d~1..HEAD`):**

| Area | Perubahan |
|---|---|
| Controller | 14 file (+881/−342) |
| Model | 2 file (`Inquiry`, `User`) |
| `app/Support` | 3 file baru (`DecimalColumnParam`, `LegacyInvoiceCalculator`, `LegacyTerbilang`) |
| Migration | 4 file |
| Route & seeder | tanpa perubahan |
| `resources/js` | 9 file (+76/−330) |
| Test | 102 file |
| Dokumen | 118 file |

- **Konfigurasi:** hanya `.env` development. Tidak ada `.env.production` atau konfigurasi deploy (dicatat juga di runbook 5C). Perbedaan dev/prod tidak terdokumentasi selain asumsi PostgreSQL.
- **Storage:** `storage/app/public` development saat ini berisi 1 file (11A mencatat 118 dari run E2E di repo). Sejak 11B, E2E/harness dijalankan di salinan aplikasi, kecuali 11I yang menjalankan Playwright di repo. Tidak ada file yang dihapus.

## 4. Status migration & constraint (development, read-only)

| Migration | Isi | Dev |
|---|---|---|
| `2026_12_07_…unique_document_links` (5B) | `invoices_job_sheet_id_unique`, `receipts_invoice_id_unique` | aktif |
| `2026_12_09_…restrict_vendor` (7C) | `outbound_pos.vendor_id`, `vendor_quotations.vendor_id` → RESTRICT | aktif |
| `2026_12_10_…restrict_finance_operational` (8E) | 4 FK finance/operasional → RESTRICT | aktif |
| `2026_12_11_…restrict_upstream` (9B) | 5 FK hulu → RESTRICT | aktif |

- **Hasil verifikasi:** 32 migration, terakhir 9B, 0 pending. 11/11 FK `ON DELETE RESTRICT` dan tervalidasi. Unique dokumen ada pada `document_number`, `quotation_number`, `po_number` (customer & vendor), `job_sheet_number`, `do_number`, `invoice_number`, `users.email`.
- **Tanpa unique:** relasi 1:1 `quotations.inquiry_id`, `job_sheets.po_id`, `delivery_orders.job_sheet_id`, `outbound_pos.job_sheet_id`. Saat ini hanya dijaga lock aplikasi (10C/10D/8C).
- **Rollback design:** tiap migration memiliki `down()` yang mengembalikan definisi sebelumnya, diuji di 5B/7B/8D/9B (`upstream-restrict-migration` 36/36).
- **Backup/restore:** rehearsal development per migration (7E, 8G, 9D, scratch restore). **Tidak ada rehearsal production.**
- **SQLite vs PostgreSQL:** test Laravel/E2E memakai SQLite. Perilaku FK/unique/precision PostgreSQL diverifikasi lewat harness terisolasi (FK RESTRICT, `22003`, `23505`, lock).
- **Setelan dev:** `lock_timeout = 0`, `statement_timeout = 0` (tak terbatas), `read committed`. Migration ALTER FK di production tanpa `lock_timeout` dapat menahan antrean.
- **Kebutuhan preflight production:**
  - duplikat sebelum 5B;
  - orphan sebelum validasi FK (7C/8E/9B memakai `NOT VALID` + `VALIDATE`; lihat runbook masing-masing);
  - integritas feasibility;
  - versi PostgreSQL;
  - ukuran tabel dan lock.

## 5. Bukti penutupan E1–E7

| Defect | Perbaikan | Bukti kode lama → baru | Residual 11A terakhir |
|---|---|---|---|
| E1 nomor PO customer bentrok + file yatim | map `23505` po_number → validasi, cleanup file (11D) | PG 1/6 → 6/6; test 6/11 → 11/11 | tidak direproduksi |
| E2 nomor RFQ lintas customer | retry savepoint terbatas (11E) | 2/9 → 9/9; 3/7 → 7/7 | tidak |
| E3 nomor Quotation lintas Inquiry | retry savepoint terbatas (11F) | 4/7 → 7/7; 7/9 → 9/9 | tidak |
| E4 edit Quotation basi setelah approval | baris terkunci (11B) | 2/5 → 5/5 | tidak |
| E5 bukti bayar menimpa invoice lunas | lock Invoice + status final (11C) | 2/8 → 8/8; 5/11 → 11/11 | tidak |
| E6 feasibility setelah dokumen hilir | freeze + guard Quotation/Job Sheet (11H) + UI (11I) | 0/6 → 6/6 | tidak |
| E7 overflow nominal PO Vendor | `max:9999999999999.99` (11D) | 22003 → validasi | tidak |

Batasan penutupan:
- Retry E2/E3 terbatas 5 percobaan.
- Tidak ada perlindungan di tingkat database untuk E6.
- Data production lama dapat tetap tidak konsisten.

## 6. Matriks risiko konkurensi residual

| ID | Area | Mekanisme saat ini | Risiko | Status bukti | Perlu |
|---|---|---|---|---|---|
| A | Nomor Job Sheet (`{P/T/C}O{yy}.0.####`) | nomor form; bila sudah ada → generator dengan lock baris terakhir; lock PO (10D) hanya per PO | dua PO berbeda dengan nomor form sama → `23505` → 500; Job Sheet tak terbentuk (DPB harus mengulang); antrean PPC tidak rusak | **indikasi code review** (pola identik E3 yang terbukti) | reproduksi PG, lalu perbaikan pola 11F |
| B | Nomor DO (`DO{yy}.####`) | sama; lock Job Sheet (8C) per Job Sheet | dua Job Sheet berbeda → 500; Logistik mengulang | indikasi | reproduksi |
| C | Nomor Invoice (`Inv-{yy}.{mm}.####`, reset bulanan) | sama; lock Job Sheet per Job Sheet | dua Invoice berbeda → 500; nomor muncul di cetak Invoice (template tidak berubah, hanya nilai) | indikasi; dampak Finance | reproduksi; tanpa ubah format |
| D | Nomor PO Vendor (manual) | `unique` validasi sebelum transaksi; tanpa file | nomor sama bersamaan → `23505` → 500, tanpa data parsial | indikasi (11A P3) | pola 11D (map ke validasi) |
| E | Edit nomor Quotation | `unique` sebelum transaksi; baris terkunci (11B) | konflik bersamaan → 500; Quotation approved tetap ditolak sebelum update (11B) | indikasi | pola 11D |
| F | **Edit Inquiry customer** (`InquiryController::update`) | status `pending` dicek pada model route-binding; tanpa transaksi/lock; lampiran lama dihapus **sebelum** update | (1) edit basi dapat menimpa `request_type`/detail setelah DPB memutuskan feasibility (pola E4); (2) update gagal → DB merujuk file yang sudah dihapus | **temuan baru, indikasi code review** | reproduksi PG; keputusan: edit hanya saat `pending` pada baris terkunci |
| G | Harness `run.php` (10E) | asumsi urutan start worker | gagal di bawah beban CPU (11A: 6/10, 4/10); data akhir tetap benar | terbukti (harness, bukan aplikasi) | perbaikan harness (gate deterministik) |
| H | Relasi 1:1 tanpa unique | lock aplikasi | jalur tulis baru/SQL langsung dapat menduplikasi | desain | migration + keputusan bisnis |

Tidak satu pun dinyatakan aman hanya karena suite lain lulus. Suite biasa tidak menjalankan interleaving tersebut.

## 7. Matriks risiko lifecycle file

| Jalur | Kapan disimpan | Gagal validasi | Gagal transaksi | Proses mati | File lama |
|---|---|---|---|---|---|
| Inquiry customer (store) | di dalam transaksi, setelah lock customer | belum disimpan | file baru dihapus (11E) | file baru dapat tertinggal | — |
| Inquiry customer (update) | **sebelum** update, tanpa transaksi | belum disimpan | file lama **sudah terhapus**, file baru tertinggal | idem | dihapus lebih dulu (risiko F) |
| Public RFQ | sebelum transaksi (setelah akun/login) | belum disimpan | file baru dihapus (11E); akun tetap | tertinggal | — |
| Customer PO (approval) | di dalam transaksi | belum disimpan | file baru dihapus (11D) | tertinggal | — |
| Bukti bayar | di dalam transaksi, setelah cek final | belum disimpan | file baru dihapus (11C) | tertinggal | bukti lama yang diganti dihapus setelah commit; proses mati di antaranya → bukti lama tak dirujuk |
| Tolak bukti (Finance) | — | — | — | — | path di-null, file dipertahankan (by design) |
| Hapus Inquiry (R2) / hapus akun | — | — | — | — | lampiran tidak dihapus → tak dirujuk |
| PO Vendor | tanpa file | | | | |

- **Storage bersama:** E2E yang dijalankan di repo memakai `storage/app/public` yang sama dengan development (11A: 118 file tak dirujuk).
- **Kebutuhan:** laporan rekonsiliasi read-only (file ↔ path DB), lalu keputusan retensi. Tidak ada cleanup otomatis.

## 8. Backlog keputusan bisnis

1. Nomor PO customer unik **global** atau per customer (saat ini global).
2. Pemakaian ulang nomor dokumen terakhir setelah penghapusan (RFQ, Quotation, Job Sheet, DO, Invoice): dipertahankan atau dilarang?
3. Jalur koreksi feasibility/Quotation **setelah approval** (saat ini tidak ada; tanpa workflow pembatalan).
4. Vendor Quotation pembanding setelah Quotation dibuat (kini ikut terkunci).
5. Konfirmasi kardinalitas 1:1 (Inquiry→Quotation, PO→Job Sheet, Job Sheet→DO / PO Vendor) sebelum unique constraint.
6. Admin correction workflow untuk dokumen terkunci (Job Sheet completed, Invoice lunas).
7. Retensi file: bukti yang ditolak, lampiran Inquiry yang dihapus, file tak dirujuk.
8. Edit Inquiry customer: apakah harus ditolak bila DPB sudah memutuskan, saat request berlangsung (risiko F)?
9. Akun yang dibuat public RFQ ketika pembuatan Inquiry gagal.
10. Finance: rounding/terbilang tetap legacy (6C/6E disetujui); format nomor Invoice dan lima template cetak tidak boleh berubah. Tidak ada keputusan baru selain konfirmasi.

## 9. Matriks cakupan test

| Area | Risiko | Test tersedia | Terakhir dijalankan | Bukti | Gap | Prioritas |
|---|---|---|---|---|---|---|
| Laravel (SQLite) | regresi logika, otorisasi, validasi | 495 test | 11I | 495/495 | tidak menguji lock/konkurensi PG | — |
| PG concurrency inti | race Finance/DO/PPC | `run.php` 21 | 11H | 21/21 | rapuh di bawah beban (G) | sedang |
| PG race per checkpoint | 8B–11H | `delete-race`, `do-race`, `approval-race`, `quotation-creation-race`, `job-sheet-creation-race`, `feasibility-race`, `customer-inquiry-race`, `quotation-edit-race`, `invoice-payment-race`, `po-number-race`, `rfq-number-race`, `quotation-number-race`, `feasibility-lifecycle-race` | 11H | semua lulus | nomor JS/DO/Invoice, PO Vendor, edit Quotation, edit Inquiry tidak dicakup | **tinggi** |
| PG precision | `22003`, presisi A2 | `precision-persistence` 48, `rounding-parity` | 11H / 11C | lulus / identik | — | — |
| PG integration | FK/unique/transaksi | `tests/PgsqlIntegration` 16 | 11H | 16/16 | — | — |
| FK RESTRICT | hapus induk | 9A 29, 9B 36, verifier dev 16 | 11H / 12A | lulus | belum di production | tinggi (prod) |
| Audit residual | E1–E7 | `residual-audit.php` | 11H | 0/7 direproduksi | — | — |
| Playwright smoke | halaman render | 57 | 11I | 57/57 | — | — |
| Visual | tampilan | desktop 51, mobile 13 (+38 skip by design) | 11I | lulus | mobile hanya halaman representatif | rendah |
| Quality/axe | WCAG 2.2 AA, keyboard, responsif | 448 | 11I | 448/448 | intermiten kontras dialog RFQ publik pernah muncul (11B), tidak terulang sejak 11C | rendah |
| Print | 5 template 0 px | 5 | 11I | 5/5 | — | — |
| Mutation | alur tulis E2E | 26 | 11I | 26/26 | — | — |
| Build | Vite | — | 11I | lulus | — | — |
| Terbilang | paritas legacy | `terbilang-matrix.mjs` + Laravel | 11C | identik | — | — |

Untuk risiko A–F, tidak adanya kegagalan di suite biasa **bukan** bukti aman.

## 10. Verifikasi development

- `tests/Preflight/upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data sesuai snapshot.
- `tests/Preflight/feasibility-integrity-readonly.sql`: **10/10 = 0**.
- Server development: PostgreSQL 18.7, `lock_timeout = 0`, `statement_timeout = 0`, `read committed`.
- Data development praktis kosong: 0 Inquiry/Quotation/PO/Job Sheet/Invoice, 11 user, 2 vendor. Karena itu verifikasi development **tidak mewakili** volume atau data production.
- Test aplikasi tidak dijalankan ulang di checkpoint ini karena tidak ada perubahan kode. Hasil terakhir dari 11I.

## 11. Penilaian kesiapan production

| Prasyarat | Status | Bukti / catatan |
|---|---|---|
| Backup production | **belum** | hanya rehearsal development (7E/8G/9D) |
| Restore rehearsal production / staging setara | **belum** | — |
| Urutan migration | terdefinisi | 5B → 7C → 8E → 9B (urutan timestamp); runbook terpisah 5C/7D/8F/9C, **belum digabung** untuk production |
| Kompatibilitas constraint | **belum diperiksa di production** | duplikat (5B), orphan (FK) harus 0 sebelum `VALIDATE` |
| Orphan preflight | query tersedia di runbook; **belum dijalankan** | — |
| Integritas feasibility historis | query tersedia; **belum dijalankan** | Q1–Q9 menentukan koreksi manual |
| Versi PostgreSQL production | **tidak diketahui** | dev 18.7; fitur yang dipakai standar (FK `NOT VALID`/`VALIDATE`, savepoint), tetapi wajib dikonfirmasi |
| Lock timeout / statement timeout | **belum ditetapkan** | dev = 0; runbook perlu `SET lock_timeout` sesi migration |
| Maintenance window | belum dijadwalkan | ALTER FK mengambil lock tabel singkat |
| Strategi rollback | ada per migration (`down()`) + restore backup | belum diuji di production |
| Verifikasi pasca-deploy | verifier dev dapat diadaptasi read-only | belum ada versi production |
| Monitoring | **tidak terdokumentasi** | perlu log 500/`23505`/`40P01`, ukuran storage |
| Incident response | **tidak terdokumentasi** | kontak, kriteria rollback, komunikasi |
| Kode aplikasi | lulus seluruh suite di development/terisolasi | — |

**Status: NO-GO.** Kode siap diuji ke tahap berikutnya, tetapi tidak ada satu pun prasyarat production yang terverifikasi: backup, restore, preflight data, versi server, timeout, monitoring, dan respons insiden. Lulus di development tidak menggantikan pemeriksaan data production.

## 12. Roadmap hardening (urut risiko)

| # | Nama | Risiko ditangani | Bukti saat ini | Scope | Tingkat | Prasyarat | Pengujian wajib | STOP |
|---|---|---|---|---|---|---|---|---|
| 12B | Paket preflight & runbook production (read-only) | data production tak dikenal; migration 5B/7C/8E/9B | runbook terpisah, query tersedia | gabungkan runbook; skrip read-only (versi, duplikat, orphan, feasibility, ukuran, lock); checklist backup/restore/rollback/monitoring | **kritis** (gating) | izin operator | uji skrip di dev & staging/salinan | setelah paket siap; eksekusi production oleh operator |
| 12C | Edit Inquiry customer: baris terkunci & file aman | F (pola E4 + file dihapus duluan) | code review | `InquiryController::update` | tinggi (integritas Inquiry) | keputusan #8 | reproduksi PG lama/baru, feature test | hanya endpoint ini |
| 12D | Nomor Invoice / DO / Job Sheet | A–C | code review | reproduksi dulu; bila terbukti, retry savepoint pola 11F per generator; format tetap | sedang (500, Finance untuk Invoice) | — | PG lama/baru per generator; print 5/5 | per generator; tanpa ubah format |
| 12E | Konflik nomor manual → validasi | D, E | code review | PO Vendor store/update, edit nomor Quotation (pola 11D) | sedang-rendah | — | PG + feature | tanpa ubah aturan unik |
| 12F | Stabilitas harness `run.php` | G | 11A terbukti | gate/edge deterministik, tanpa menaikkan timeout | rendah (test) | — | run di bawah beban | hanya harness |
| 12G | Unique constraint relasi 1:1 | H | desain 11A §3 | migration + preflight + rehearsal (pola 7–9) | sedang | keputusan #5, 12B | migration verify, rollback, PG integration | tanpa apply production |
| 12H | Rekonsiliasi file (read-only) lalu desain retensi | §7 | 11A §4 | laporan file ↔ DB; usulan staged upload/sweeper | rendah-sedang | keputusan #7 | — | tanpa hapus file |
| 12I | CHECK constraint `execution_type`/feasibility (opsional) | E6 lapis DB | 11G §10 | migration | rendah | 12B (Q4/Q10 = 0) | migration verify | tanpa apply production |

## 13. Pertanyaan terbuka

1. Siapa operator production, dan kapan preflight read-only (12B) boleh dijalankan?
2. Versi PostgreSQL, ukuran data, dan pola beban production?
3. Apakah tersedia staging dengan salinan data production untuk rehearsal?
4. Kebijakan backup production saat ini (frekuensi, PITR, retensi)?
5. Toleransi downtime / maintenance window?
6. Keputusan bisnis §8 (#1–#9).
7. Apakah storage production terpisah dari lingkungan pengujian?

## 14. Rekomendasi GO/NO-GO final

**NO-GO untuk deployment production saat ini.**

**CONDITIONAL GO** dapat diberikan bila semua syarat berikut terpenuhi:
- paket preflight 12B dijalankan read-only di production dengan hasil duplikat/orphan = 0 (atau koreksi manual yang disetujui) dan integritas feasibility diketahui;
- backup production dibuat dan restore direhearsal;
- versi PostgreSQL dan `lock_timeout` dikonfirmasi;
- jendela maintenance, kriteria rollback, monitoring, dan respons insiden ditetapkan.

Risiko 12C–12E sebaiknya ditutup atau diterima secara eksplisit oleh pemilik bisnis sebelum go-live.

## 15. Commit lokal

Commit "docs: 12A Phase 9 closure and production readiness audit" (basis `03f879d`).
