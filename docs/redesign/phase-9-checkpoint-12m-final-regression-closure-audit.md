# Fase 9 · Checkpoint 12M — Regresi Final, Integritas Lintas Checkpoint & Audit Penutupan

Final QA dan audit read-only. Tidak ada kode aplikasi, migration, UI, workflow, Finance, symlink, data, atau file development yang diubah. Production tidak diakses.

Semua angka di dokumen ini berasal dari **satu run baru** pada HEAD `a7ca013` (log: `evidence/phase-9/12m-final-regression.txt`). Tidak ada hasil checkpoint lama yang dipakai sebagai pengganti.

## 1. Executive summary

| Area | Status |
|---|---|
| Source integrity (git bersih, identitas source 35 file) | **PASS** |
| Migration 12J di PostgreSQL terisolasi (harness 9/9; migrator Laravel migrate → rollback → migrate) | **PASS** |
| Schema: 11 FK RESTRICT, unique 5B, lima unique 1:1 (cluster RESTRICT) | **PASS** |
| Data 1:1: duplikat/NULL/orphan = 0 (kedua cluster) | **PASS** |
| Regresi konkurensi PostgreSQL (26 harness) | **PASS** |
| Invarian Finance (presisi 48/48, rounding & terbilang byte-identik, `Legacy*`/template tanpa diff sejak 12A) | **PASS** |
| Laravel 532/532 | **PASS** |
| Build, smoke 57, print 5, quality 448, mutation 26 | **PASS** |
| Visual desktop 51/51, mobile 13 lulus / 38 dilewati sesuai desain | **PASS** |
| Isolasi storage E2E (storage development identik; guard 9/9) | **PASS** |
| Development read-only (15/16; satu-satunya FAIL = 12J pending dengan sengaja; data 0) | **PASS (sesuai harapan)** |
| Validator paket preflight production (cluster sekali pakai, 13 ok / 0 fail) | **PASS** |
| Runbook/checklist production mencakup 12J | **FAIL (gap)** |
| Download `/storage/...` untuk upload E2E | **NOT RUN / limitation** (tidak dicakup test) |
| Production schema, data, backup, lock | **BLOCKED** (perlu operator) |

**Keputusan:** penutupan teknis lokal **GO**; kesiapan preflight production **CONDITIONAL**; deployment production **NO-GO** (§15).

## 2. Integritas git dan source

- Branch `redesign/foundation`, HEAD `a7ca013`, working tree bersih sebelum run.
- `source-identity.php` terhadap `WORKTREE`: identik (35 file; `vendor` bukan symlink).
- File yang tertimpa oleh run ini adalah 6 evidence tracked (`dev-upstream-restrict-postverify.json`, `pgsql-delete-race.json`, `pgsql-do-race.json`, `pgsql-quotation-creation-race.json`, `pgsql-upstream-restrict-*.json`). Semuanya dikembalikan dengan `git checkout` (risiko R12).
- Tidak ditemukan perubahan yang asal-usulnya tidak diketahui.

## 3. Inventaris migration

- **33 file migration.** 32 sudah diterapkan di development; **12J (`2026_12_12_000000`) pending dengan sengaja** (tabel `migrations` development: 32 baris, tanpa 12J).
- **Migration Fase 9:** 5B (`2026_12_07`), 7C (`2026_12_09`), 8E (`2026_12_10`), 9B (`2026_12_11`), 12J (`2026_12_12`).

## 4. Verifikasi schema PostgreSQL (cluster sekali pakai)

| Cluster | Isi | Hasil |
|---|---|---|
| `r` (schema RESTRICT) | harness 12J 9/9 (M1–M8 + HTTP); dibiarkan termigrasi | `one-to-one-constraints-verify.sql`: C1/C2/C3 **PASS** |
| `s` (salinan schema test bersama + tabel `migrations`) | `artisan migrate --path` 12J → `migrate:rollback` → `migrate` (exit 0 ketiganya) | C1 PASS, C3 PASS; **C2 FAIL sesuai harapan**: salinan ini mencerminkan database test bersama yang masih memakai FK CASCADE legacy untuk harness lama, bukan cacat |
| keduanya | `one-to-one-integrity-readonly.sql` | 10/10 = 0 |

## 5. Regresi konkurensi (PostgreSQL, request HTTP sungguhan, 12H)

| Area | Harness | Hasil |
|---|---|---|
| Edit Inquiry customer | `inquiry-edit-race` | 7/7 |
| Inquiry → Quotation | `quotation-creation-race` | 8/8 |
| Quotation → PO | `approval-race` | 8/8 |
| PO → Job Sheet | `job-sheet-creation-race` | 8/8 |
| Job Sheet → DO | `do-race` | 10/10 |
| Job Sheet → PO Vendor; status PPC/Logistik; Invoice/Kuitansi | `run.php` | 21/21 |
| 1:1 lewat SQL langsung | `one-to-one-db-audit` | R1–R7 semua **ditolak** |
| RFQ | `rfq-number-race` | 9/9 |
| Quotation (nomor) / edit (approved) | `quotation-number-race` / `quotation-edit-race` | 7/7 · 5/5 |
| Nomor Job Sheet/DO/Invoice | `document-number-race` | 13/13 |
| Nomor manual PO Vendor/Quotation | `manual-number-race` | 7/7 |
| Edit PO Vendor vs completion | `vendor-po-lifecycle-race` | 9/9 |
| Penghapusan induk | `delete-race` | 19/19 |
| Bukti bayar final vs kuitansi | `invoice-payment-race` | 8/8 |
| PO customer conflict / feasibility / Inquiry 10F | `po-number-race` / `feasibility-*` / `customer-inquiry-race` | 6/6 · 6/6 + 5/5 · 3/3 |
| RESTRICT 9A / migration 9B / integration / presisi | — | 29/29 · 36/36 · 16/16 · 48/48 |
| Audit residual 11A | `residual-audit` | E1–E7 tidak direproduksi |

Setelah seluruh run: 0 sesi database tertinggal, 0 worker tertinggal, tanpa `40P01`.

## 6. Verifikasi lifecycle file

Laravel 532/532 mencakup:
- lampiran Inquiry (12C `InquiryEditIntegrityTest`);
- RFQ publik;
- dokumen PO, termasuk konflik 11D/12J (file baru dihapus, file lama tetap);
- bukti bayar dan DP (11C);
- karakterisasi 12K (hapus Inquiry mempertahankan lampiran; cleanup RFQ).

Mutation E2E mengunggah lewat HTTP (Inquiry, penggantian, dokumen PO, bukti DP).

## 7. Isolasi storage E2E

- **Storage development:** sidik jari `d34e0f2c747fc3b0` (123 file; sha256 isi + path + ukuran + mtime) **identik** sebelum dan sesudah seluruh run. Root E2E `run-18025` berisi `inquiries/` 2, `payment_proofs/` 1, `po-documents/` 1.
- **Self-test guard:** 9/9.
- **Entry point E2E:** semua spec yang menjalankan proses PHP (`customer`, `dpb`, `ppc-logistik`, `profile`, `mutation`, `prepare-database`) memakai `E2E_ENV`, sehingga root yang dipakai adalah root terisolasi. Skrip non-standar di luar ini akan kembali ke disk default (R6).
- **`npm run test:e2e:baseline`** menjalankan `--update-snapshots=all`; jangan dipakai tanpa persetujuan.
- **Download URL:** `public/storage` adalah symlink → `storage/app/public` (development), sehingga file hasil upload E2E **tidak** dapat diunduh lewat `/storage/...` di server E2E. Tidak ada test yang mengunduh file (NOT RUN). Production tidak terdampak, karena `FILESYSTEM_PUBLIC_ROOT` tidak diset sehingga root default sama dengan target symlink. Perbaikan opsional sebagai checkpoint terpisah: route/symlink khusus E2E.

## 8. Regresi Finance

- **Rumus:** `GrandTotal = SubTotal − DP + Diskon + PPN + Ongkir`, `DPP = max((SubTotal − DP) × 11/12, 0)`, `PPN = 12% × DPP`. Tidak berubah: `git diff 32085a4` kosong untuk `LegacyInvoiceCalculator`, `LegacyTerbilang`, `DecimalColumnParam`, halaman Finance, dan template cetak DO/Job Sheet.
- **PostgreSQL:** `precision-persistence` 48/48; evidence `rounding-parity` **byte-identik**; matriks terbilang **byte-identik**.
- **Laravel:** perhitungan Invoice, DP, kuitansi, dan status pembayaran lulus.
- **Cetak:** print 5/5 (0 piksel).

## 9. Regresi Laravel

532/532, 4.341 asersi (SQLite; migration 12J aktif di SQLite test).

## 10. Regresi frontend

Build lulus. Playwright smoke 57/57, print 5/5, quality/axe 448/448, mutation 26/26.

## 11. Status regresi visual

**Dijalankan**, bersama run snapshot: desktop 51/51, mobile 13 lulus / 38 dilewati (by design: halaman tanpa baseline mobile). Tidak ada baseline yang diperbarui.

## 12. Verifikasi development (read-only)

- `upstream-restrict-dev-verify.php`: **15/16**. Satu-satunya FAIL: "32 migration tercatat; 0 pending", karena 12J pending dengan sengaja. 11 FK RESTRICT, data, dan sequence identik.
- `feasibility-integrity-readonly.sql`: 10/10 = 0. `one-to-one-integrity-readonly.sql`: 10/10 = 0.

## 13. Audit paket preflight production

- **Validator 12B** di cluster sekali pakai: static scan OK; 13 ok / 0 fail (bersih lulus, kotor terdeteksi, database tidak berubah).
- **GAP (FAIL):**
  - `production-unified-migration-runbook.md`, `production-go-no-go-checklist.md`, `production-readonly-preflight.sql`, dan `production-readonly-verify.sql` **tidak menyebut 12J** (0 kemunculan `2026_12_12`) dan masih mengharapkan 32 migration. Urutannya hanya 5B → 7C → 8E → 9B.
  - Preflight 12J tersedia terpisah (`one-to-one-integrity-readonly.sql`, `one-to-one-constraints-verify.sql`; desain operator di 12J §15) tetapi belum terintegrasi.
- **Tetap terbuka (operator):** versi PostgreSQL, backup + restore rehearsal, nilai timeout, monitoring, maintenance window, otoritas rollback, respons insiden, persetujuan.

## 14. Register risiko residual

| ID | Risiko | Bukti | Severity | Dampak | Mitigasi | Owner | Gate |
|---|---|---|---|---|---|---|---|
| R1 | 12J pending di development | tabel migrations 32; verifier 15/16 | Rendah | development tanpa unique 1:1 | terapkan saat deployment yang disetujui | Tim dev/operator | non-blocking (lokal) |
| R2 | schema/data production belum diperiksa | tidak diakses | Tinggi | duplikat/orphan menghentikan migration (fail-closed) | preflight 12B + SQL 1:1 oleh operator | Operator DB | **blocking** |
| R3 | backup/restore production belum direhearsal | — | Tinggi | pemulihan tak terbukti | rehearsal di infrastruktur terisolasi | Operator DB | **blocking** |
| R4 | lock migration di production belum diukur | volume tidak diketahui | Sedang | ACCESS EXCLUSIVE per tabel | ukur volume, jendela maintenance, `lock_timeout` | Operator DB | **blocking** |
| R5 | download E2E `/storage` | symlink → dev | Rendah | test download tidak mungkin | checkpoint opsional | Tim QA | deferrable |
| R6 | runner E2E non-standar kembali ke disk dev | env-based | Rendah | file dev tertulis | guard `prepareDatabase`; pakai `E2E_ENV` | Tim QA | deferrable |
| R7 | retensi file belum ditetapkan | 12K | Sedang | data customer tersimpan tanpa batas | keputusan retensi | Pemilik bisnis | deferrable (bukan blocker teknis) |
| R8 | 118 orphan lama (dev) | inventaris 12K/12L | Rendah | ruang disk | rekonsiliasi 5-mode setelah persetujuan | Operator | deferrable |
| R9 | orphan akibat jendela crash | 12K | Rendah | akumulasi file | rekonsiliasi berkala | Operator | deferrable |
| R10 | koreksi admin PO Vendor completed/paid belum ada | 12G | Sedang | koreksi butuh intervensi manual | fase terpisah (audit trail) | Pemilik bisnis | deferrable |
| R11 | portabilitas harness PG ke CI | lokal saja | Sedang | regresi konkurensi tidak otomatis | job CI dengan cluster sekali pakai + `reliability.php` | Tim dev | deferrable |
| R12 | harness menimpa evidence tracked | 6 file pada run ini | Rendah | diff palsu; risiko commit evidence tak sengaja | `PMS_EVIDENCE_OUT` untuk semua harness | Tim dev | deferrable |
| R13 | runbook/checklist/preflight production belum mencakup 12J | §13 | Tinggi | deployment 12J tanpa prosedur terpadu | perbarui paket 12B (checkpoint terpisah) | Tim dev + operator | **blocking** |
| R14 | `test:e2e:baseline` memperbarui semua snapshot | `package.json` | Rendah | baseline tak sengaja berubah | hanya dengan persetujuan | Tim QA | deferrable |

## 15. Keputusan GO/NO-GO tiga tingkat

- **A. Penutupan teknis lokal: GO.** Seluruh regresi lokal dan terisolasi lulus dalam run baru ini, tanpa defect aplikasi terbuka dari E1–E7 maupun 12C–12L. Item terbuka bersifat operasional atau deferrable.
- **B. Kesiapan preflight production: CONDITIONAL.** Paket 12B tervalidasi dan dapat dipakai operator untuk pemeriksaan read-only. **Syaratnya:** paket diperbarui agar mencakup 12J (R13) sebelum dipakai untuk keputusan deployment. Untuk inventaris saja, operator dapat menjalankan paket 12B ditambah `one-to-one-integrity-readonly.sql`.
- **C. Kesiapan deployment production: NO-GO.** Gate R2, R3, R4, dan R13 belum terpenuhi, dan production belum pernah diperiksa.

## 16. Tindakan operator yang diperlukan

1. Setujui checkpoint pembaruan paket production untuk 12J: urutan 5B → 7C → 8E → 9B → 12J, expected 33 migration, V-check 1:1, rollback `--path`.
2. Konfirmasi versi PostgreSQL dan konfigurasi production; berikan akses read-only.
3. Jalankan preflight read-only (12B + SQL 1:1) dan laporkan hasilnya.
4. Backup + restore rehearsal di infrastruktur terisolasi.
5. Ukur volume tabel; tetapkan jendela maintenance, `lock_timeout`/`statement_timeout`, monitoring, otoritas rollback, dan respons insiden.
6. Putuskan retensi file dan rekonsiliasi orphan (R7–R9).
7. Persetujuan eksplisit untuk deployment terpisah.

## 17. Commit lokal

Commit "docs: 12M final regression and Phase 9 closure audit" (basis `a7ca013`).
