# Production Operator Handoff — Rilis Fase 9 (PMS Polman Bandung)

> **Status: NO-GO.** Dokumen ini menyerahkan prosedur kepada operator production. Tidak ada langkah production yang sudah dijalankan; workspace pengembangan tidak memiliki akses production. Setiap informasi production ditandai **BELUM DIVERIFIKASI** sampai operator memeriksanya.

**Urutan kewenangan dokumen** (bila ada perbedaan, yang lebih atas berlaku):
1. dokumen ini;
2. `production-unified-migration-runbook.md` (12N);
3. `production-go-no-go-checklist.md` (12N);
4. laporan checkpoint lama.

Instruksi rollback `migrate:rollback --path=<file>` **tanpa** `--batch` di laporan lama (5A, 5B, 7B, 7F, 8H, 9C, 9E, 12J §15) **diganti** oleh §14.

## 1. Tujuan dan ruang lingkup

Menerapkan pengamanan integritas data Fase 9 ke production: 5 migration schema (§3) dan rilis kode yang menyertainya. Termasuk di dalamnya:
- konkurensi nomor dokumen;
- lock induk;
- pemetaan konflik terkendali;
- lifecycle PO Vendor;
- lifecycle file.

**Di luar ruang lingkup:** perubahan Finance (rumus dan template tidak berubah), workflow baru, koreksi administratif, rekonsiliasi file orphan, dan kebijakan retensi.

## 2. Versi aplikasi

| Item | Nilai |
|---|---|
| Branch kandidat | `redesign/foundation` |
| Perubahan aplikasi terakhir | `266a544` (12J: conflict handler 1:1); konfigurasi `6167f32` (12L: `FILESYSTEM_PUBLIC_ROOT` opsional, tanpa efek bila tidak diset) |
| Commit rilis yang akan dideploy | commit HEAD saat persetujuan change; dicatat oleh operator: **BELUM DIVERIFIKASI** |
| Versi aplikasi yang berjalan di production saat ini | **BELUM DIVERIFIKASI** |
| Bukti lokal | 12M (regresi final), 12N (paket preflight), 12O (dry-run prosedural) |

## 3. Migration (urutan wajib)

| No. | Kode | File (`database/migrations/`) | Isi |
|---|---|---|---|
| 1 | 5B | `2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts.php` | unique `invoices.job_sheet_id`, `receipts.invoice_id` |
| 2 | 7C | `2026_12_09_000000_restrict_vendor_foreign_keys_on_delete.php` | 2 FK vendor → RESTRICT |
| 3 | 8E | `2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete.php` | 4 FK Finance/operasional → RESTRICT |
| 4 | 9B | `2026_12_11_000000_restrict_upstream_foreign_keys_on_delete.php` | 5 FK hulu → RESTRICT (termasuk `users`) |
| 5 | 12J | `2026_12_12_000000_add_unique_one_to_one_foreign_keys.php` | 5 unique relasi 1:1 |

Detail lock, kegagalan, dan `down()` per migration: runbook §0 dan §5. Jumlah migration production saat ini: **BELUM DIVERIFIKASI** (repository = 33; angka tidak pernah menjadi satu-satunya bukti).

## 4. Matriks kompatibilitas kode ↔ schema

| | DB tanpa 12J | DB dengan 12J |
|---|---|---|
| Kode sebelum 12J | kondisi sebelum rilis | **hindari**: pelanggaran yang lolos guard → HTTP 500 (bukti 12J) |
| Kode rilis (12J) | aman (diuji 12N) | target (diuji 12J/12M/12O) |

Deploy kode rilis **sebelum** atau **bersama** migration. FK RESTRICT (7C/8E/9B) dengan kode pra-Fase-9 membuat sebagian penghapusan berakhir 23503 (runbook §4).

## 5. Akses dan otorisasi

| Peran | Hak | Penunjukan |
|---|---|---|
| Operator DB (preflight) | role **read-only** ke database production | BELUM DIVERIFIKASI |
| Operator DB (migration) | role pemilik schema, hanya selama jendela | BELUM DIVERIFIKASI |
| Operator aplikasi | deploy kode, mode maintenance, worker/cron | BELUM DIVERIFIKASI |
| Approver change | menyetujui preflight → jendela → deployment (terpisah) | BELUM DIVERIFIKASI |
| Rollback authority | memutuskan rollback aplikasi/schema/restore | BELUM DIVERIFIKASI |
| Incident owner | memimpin respons insiden | BELUM DIVERIFIKASI |

Kredensial tidak pernah ditulis ke repository atau ke output preflight.

## 6. Preflight read-only

Jalankan H-1, lalu ulangi di awal jendela:

```
PGOPTIONS='-c default_transaction_read_only=on' \
psql -X -v ON_ERROR_STOP=1 -h <host> -p <port> -U <read_only_role> -d <database> \
     -f tests/Preflight/production-readonly-preflight.sql > preflight-<ts>.txt
psql … -f tests/Preflight/one-to-one-integrity-readonly.sql > one-to-one-<ts>.txt   # (read-only, sama)
```

- Simpan output. Exit ≠ 0 berarti preflight tidak lengkap: **STOP** (bukan PASS).
- Bagian yang wajib diperiksa:
  - §1: target, versi, sesi;
  - §2: migration per nama/batch, tidak boleh ada `NOT IN REPOSITORY`;
  - §5–§6: duplikat dan orphan = 0;
  - §7: feasibility, dicatat;
  - §10: volume;
  - §12: VERDICT 12J.

## 7. Interpretasi VERDICT 12J (preflight §12)

| VERDICT | Arti | Tindakan |
|---|---|---|
| `READY AFTER 7C/8E/9B (…)` | data 1:1 bersih; FK RESTRICT belum diterapkan | boleh lanjut. 12J dijalankan setelah 7C/8E/9B dalam jendela yang sama |
| `READY (pre-migration)` | FK RESTRICT ada, 12J belum, data bersih | boleh lanjut ke 12J |
| `ALREADY APPLIED (post-migration)` | kelima constraint ada dengan definisi persis dan tercatat | jangan jalankan ulang; lanjut verifikasi |
| `BLOCKED: data or FK prerequisites not met` | duplikat/NULL/orphan, atau FK bukan RESTRICT padahal 9B tercatat | **STOP**. Analisis data oleh pemilik bisnis; tanpa deduplikasi otomatis |
| `BLOCKED: schema drift …` | nama constraint/index dipakai atau berbeda definisi | **STOP**. Investigasi perubahan manual |
| `BLOCKED: migrations newer than 12J …` | ada migration yang tidak dikenal paket ini | **STOP** |
| `BLOCKED: migration table and catalog disagree …` | perubahan parsial/manual | **STOP** |

## 8. Backup

- **Waktu:** dibuat setelah tulis berhenti (runbook §1.6–1.7).
- **Format dan checksum:** sesuai prosedur 12B §6 (dump custom/directory + checksum).
- **Lokasi penyimpanan, enkripsi, retensi:** **BELUM DIVERIFIKASI**.
- Backup yang berhasil **belum** membuktikan restore berhasil.

## 9. Restore rehearsal

Pulihkan ke instance scratch terisolasi (**BELUM DIVERIFIKASI**: lokasi/infrastruktur), lalu:
1. jalankan preflight;
2. jalankan kelima migration (§3) dengan perintah §10.3;
3. catat durasi tiap migration;
4. jalankan verifier §15, yang harus PASS;
5. uji rollback §14 dengan `--pretend`, lalu rollback dan reapply.

Hasil dry-run lokal 12O **bukan** rehearsal: datanya buatan dan volumenya minimal.

## 10. Volume tabel dan risiko lock

1. **Volume:** preflight §10 (jumlah baris, ukuran) untuk 11 tabel. Nilai production **BELUM DIVERIFIKASI**.
2. **Lock:**
   - 5B dan 12J: `ADD CONSTRAINT … UNIQUE` meminta **ACCESS EXCLUSIVE** pada tabel terkait. Terukur 12N: menunggu `AccessExclusiveLock` di belakang pembaca biasa, lalu gagal `55P03` setelah 5 detik dan di-rollback penuh.
   - 7C/8E/9B: ACCESS EXCLUSIVE pada anak dan induk, termasuk `users` (9B).
3. **Perintah migration (satu per satu):**
   ```
   PGOPTIONS='-c lock_timeout=5s -c statement_timeout=<disetujui>' php artisan migrate --force --path=database/migrations/<file>
   ```
   `statement_timeout` ditetapkan dari durasi rehearsal: **BELUM DIVERIFIKASI**.

## 11. Maintenance window

- **Jadwal, durasi, dan pengumuman pengguna:** **BELUM DIVERIFIKASI**.
- **Durasi minimal:** rehearsal (§9) + verifikasi + cadangan waktu restore.
- **Wajib:** mode maintenance aplikasi; worker/cron penulis dihentikan; tidak ada transaksi aktif > 5 menit (preflight §1).

## 12. Monitoring

Monitoring aktif sebelum jendela dan 24–72 jam setelahnya (12B §8). Yang dipantau:
- log aplikasi dan HTTP 500;
- SQLSTATE `23503`/`23505`/`22003`/`40P01`/`55P03`/`57014`;
- transaksi panjang;
- kegagalan upload, operasi Finance, dan transisi Job Sheet.

Tooling dan pemilik: **BELUM DIVERIFIKASI**.

## 13. Kriteria pembatalan (STOP)

- **Gagal sebelum migration:** preflight exit ≠ 0; VERDICT `BLOCKED…`; ada `NOT IN REPOSITORY`; target salah; ada transaksi panjang yang tidak berhenti.
- **Gagal saat migration:**
  - `55P03`/`57014`: transaksi sudah di-rollback otomatis. Retry **sekali** setelah sesi penahan selesai; gagal lagi → akhiri jendela.
  - `RuntimeException` dari 5B/12J (duplikat, nama index sudah ada) atau `23503`/`23505`: STOP, tanpa retry.
- **Gagal setelah migration:** verifier §15 tidak PASS; smoke atau cetak gagal.
- **Prosedur:** tidak ada langkah berikutnya tanpa keputusan approver.

## 14. Rollback (diuji 12N dan 12O)

Bedakan tiga jenis rollback:
- **Rollback aplikasi:** deploy rilis sebelumnya.
- **Rollback schema:** `down()`.
- **Restore database:** kembali ke backup.

Prosedur rollback schema 12J (dan migration lain, urutan terbalik 12J → 9B → 8E → 7C → 5B):

```
-- 1. baca batch (read-only)
SELECT migration, batch FROM migrations WHERE migration = '2026_12_12_000000_add_unique_one_to_one_foreign_keys';
# 2. tinjau SQL yang akan dijalankan: harus HANYA lima "drop constraint … _unique"
PGOPTIONS='-c lock_timeout=5s' php artisan migrate:rollback --pretend --force --batch=<B> \
    --path=database/migrations/2026_12_12_000000_add_unique_one_to_one_foreign_keys.php
# 3. jalankan setelah persetujuan rollback authority
PGOPTIONS='-c lock_timeout=5s' php artisan migrate:rollback --force --batch=<B> \
    --path=database/migrations/2026_12_12_000000_add_unique_one_to_one_foreign_keys.php
```

- **Larangan:** `migrate:rollback --path` **tanpa** `--batch`. Laravel memilih batch terakhir lalu hanya menyaring dengan path; bila ada batch yang lebih baru, 12J tidak di-rollback (terbukti 12N H4). Larangan yang sama berlaku untuk `migrate:rollback` tanpa `--path`.
- **Bukti:** `--batch=<B> --path` hanya me-rollback file itu, juga bila batch dipakai bersama migration lain (12N H7).
- **Setelah rollback 12J:** verifier V12 FAIL (sesuai harapan), V06 PASS; preflight VERDICT `READY (pre-migration)`.
- **Restore dari backup** dipakai untuk kerusakan atau kehilangan data, bukan untuk membatalkan constraint.

## 15. Verifikasi pasca-migration

```
PGOPTIONS='-c default_transaction_read_only=on' psql -X -v ON_ERROR_STOP=1 … -f tests/Preflight/production-readonly-verify.sql
PGOPTIONS='-c default_transaction_read_only=on' psql -X -v ON_ERROR_STOP=1 … -f tests/Preflight/one-to-one-constraints-verify.sql
```

- **Wajib:**
  - `SUMMARY PASS`: V02 (33 migration termasuk 12J), V03 (tidak ada migration tak dikenal), V04/V05 (5B), V06/V07 (11 FK RESTRICT, tanpa CASCADE), V08 (orphan), V11 (duplikat 1:1), V12 (lima unique persis), V13 (NOT NULL);
  - C1–C3 PASS;
  - preflight VERDICT `ALREADY APPLIED`;
  - `php artisan migrate:status`: kelima migration `Ran`.
- **Kemudian:**
  - smoke manual per peran;
  - buka dokumen cetak yang sudah ada (Invoice, Kuitansi, Quotation, Job Sheet, DO) dan bandingkan dengan arsip.
- **Terakhir:** matikan mode maintenance.

## 16. Respons insiden

| Situasi | Tindakan | Pemutus |
|---|---|---|
| Migration gagal | STOP §13; tidak ada yang perlu di-rollback untuk migration itu | operator + approver |
| Deployment parsial | schema tetap valid; lanjut di jendela berikut atau rollback §14 | rollback authority |
| Regresi aplikasi | utamakan roll-forward; rollback aplikasi hanya bersama keputusan schema (§4) | rollback authority |
| Kerusakan data | restore dari backup ke instance baru, verifikasi, alihkan | rollback authority |

Kontak, kanal, dan kriteria eskalasi: **BELUM DIVERIFIKASI**.

## 17. Persetujuan deployment

Deployment hanya boleh dilakukan bila **semua** 24 baris `production-go-no-go-checklist.md` bernilai "Ya" dengan bukti, dan approver menandatangani keputusan **GO**. Persetujuan preflight (pemeriksaan read-only) terpisah dari persetujuan deployment.

| Persetujuan | Nama | Tanggal | Referensi |
|---|---|---|---|
| Preflight read-only | BELUM DIVERIFIKASI | | |
| Maintenance window | BELUM DIVERIFIKASI | | |
| Deployment production | BELUM DIVERIFIKASI | | |

## Lampiran — Matriks kesiapan production

| Area | Bukti lokal tersedia | Bukti production | Tindakan operator | Penanggung jawab | Kriteria PASS | STOP bila |
|---|---|---|---|---|---|---|
| Versi PostgreSQL | uji pada 18.7 (12B–12O) | BELUM DIVERIFIKASI | preflight §1 | Operator DB | versi didukung; fitur FK/savepoint/`pg_get_constraintdef` standar | versi tidak didukung atau berbeda dari rencana |
| Schema & inventaris migration | validator 12N 38/0; dry-run 12O 19/0 | BELUM DIVERIFIKASI | preflight §2–§4, §9 | Operator DB | pending hanya dari §3; tanpa `NOT IN REPOSITORY` | migration tak dikenal, drift |
| Integritas data | development/E2E 0 (bukan representatif) | BELUM DIVERIFIKASI | preflight §5–§7, §12 + SQL 1:1 | Operator DB + pemilik bisnis | duplikat/orphan/NULL = 0; VERDICT `READY…` | VERDICT `BLOCKED…` |
| Backup | — | BELUM DIVERIFIKASI | §8 | Operator DB | dump + checksum di lokasi yang disetujui | backup gagal/checksum salah |
| Restore rehearsal | rehearsal development 7E (bukan production) | BELUM DIVERIFIKASI | §9 | Operator DB | restore + verifier PASS | restore gagal |
| Migration rehearsal | dry-run 12O (data buatan) | BELUM DIVERIFIKASI | §9 pada salinan restore | Operator DB | kelima migration + verifier PASS; durasi dicatat | gagal/timeout |
| Lock & timeout | 12N: `55P03` dan rollback penuh | BELUM DIVERIFIKASI | tetapkan `statement_timeout`; setujui `lock_timeout` | Approver | nilai disetujui berdasarkan rehearsal | belum disetujui |
| Monitoring | desain 12B §8 | BELUM DIVERIFIKASI | §12 | Incident owner | aktif sebelum jendela | tidak aktif |
| Maintenance window | — | BELUM DIVERIFIKASI | §11 | Approver | dijadwalkan dan diumumkan | belum ditetapkan |
| Rollback authority | prosedur teruji 12N/12O | BELUM DIVERIFIKASI | §5, §14 | Approver | ditunjuk | belum ditunjuk |
| Incident owner | — | BELUM DIVERIFIKASI | §16 | Approver | ditunjuk, kontak tersedia | belum ditunjuk |
| Persetujuan deployment | — | BELUM DIVERIFIKASI | §17 | Approver | checklist 24/24 "Ya" + tanda tangan | satu baris "Belum"/"Tidak" |
