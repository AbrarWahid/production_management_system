# Fase 9 · Checkpoint 12B — Paket Preflight Production & Runbook Deployment Terpadu

**DESIGN + READ-ONLY TOOLING.** Production tidak diakses. Tidak ada migration, backup, restore, perubahan kode, schema, atau data. Status production tetap **NO-GO**.

## 1. Ringkasan & deliverable

| File | Isi |
|---|---|
| `tests/Preflight/production-readonly-preflight.sql` | preflight read-only 11 bagian: target/server/sesi, migration (32 diharapkan), FK 7C/8E/9B, unique, duplikat (5B, nomor dokumen, 1:1), orphan 11 FK, integritas feasibility (`\ir feasibility-integrity-readonly.sql`), kolom uang, index, jumlah baris dan ukuran, referensi file |
| `tests/Preflight/production-readonly-verify.sql` | verifikasi pasca-migration: 21 ekspektasi PASS/FAIL/WARN + baris `SUMMARY` |
| `tests/Preflight/validate-production-preflight.sh` | validator untuk cluster sekali pakai: pemindaian statis, DB bersih dan DB kotor, bukti tanpa perubahan |
| `docs/redesign/production-unified-migration-runbook.md` | runbook terpadu: pra-deployment, eksekusi, pasca-migration, recovery |
| `docs/redesign/production-go-no-go-checklist.md` | 20 syarat GO, semuanya "Belum" |
| `docs/redesign/evidence/phase-9/12b-preflight-validation.json` | hasil validasi |

Script **tidak pernah terhubung sendiri**. Tidak ada host, kredensial, atau `.env` di dalamnya. Operator menjalankannya manual dengan `psql` (perintah ada di kepala tiap file) setelah change disetujui.

## 2. Audit migration (dari repository, bukan dokumentasi)

| | Migration | Constraint (nama aktual) | Kolom → induk | Prasyarat | Verifikasi |
|---|---|---|---|---|---|
| A — 5B | `2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts` | `invoices_job_sheet_id_unique`, `receipts_invoice_id_unique` | `invoices.job_sheet_id`, `receipts.invoice_id` | 0 duplikat (migration melempar `RuntimeException` bila ada, sebelum DDL) | verify V04/V05/V09 |
| B — 7C | `2026_12_09_000000_restrict_vendor_foreign_keys_on_delete` | `outbound_pos_vendor_id_foreign`, `vendor_quotations_vendor_id_foreign` | `vendor_id` → `vendors(id)` | FK lama = CASCADE (diperiksa migration); 0 orphan | V06, V07, V08 |
| C — 8E | `2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete` | `receipts_invoice_id_foreign`, `invoices_job_sheet_id_foreign`, `outbound_pos_job_sheet_id_foreign`, `delivery_orders_job_sheet_id_foreign` | → `invoices`, `job_sheets` | idem | V06–V08 |
| D — 9B | `2026_12_11_000000_restrict_upstream_foreign_keys_on_delete` | `job_sheets_po_id_foreign`, `purchase_orders_quotation_id_foreign`, `quotations_inquiry_id_foreign`, `vendor_quotations_inquiry_id_foreign`, `inquiries_customer_id_foreign` | → `purchase_orders`, `quotations`, `inquiries`, `users` | idem | V06–V08 |

- **Urutan:** urutan timestamp, sama dengan urutan Laravel: 5B → 7C → 8E → 9B. Tidak ada dependensi DDL; index unik 5B pada `receipts.invoice_id` mendukung pemeriksaan RESTRICT 8E.
- **Kuitansi tidak memiliki kolom nomor.** "Duplikat nomor kuitansi" diterjemahkan menjadi duplikat `receipts.invoice_id` (satu kuitansi per invoice).
- **Cara kerja migration:**
  - 7C/8E/9B memakai `ALTER TABLE … DROP CONSTRAINT …, ADD CONSTRAINT …` tanpa `NOT VALID`, sehingga validasi langsung memindai tabel anak.
  - Ketiganya menetapkan `SET LOCAL lock_timeout = '5s'` dan menolak berjalan tanpa transaksi atau di luar `pgsql`.
  - Laravel membungkus setiap migration dalam transaksi (`supportsSchemaTransactions` + `withinTransaction`).

## 3. Preflight read-only

- **Isolasi:** satu transaksi `REPEATABLE READ READ ONLY` yang diakhiri `ROLLBACK`, dengan `SET LOCAL statement_timeout = '120s'` dan `lock_timeout = '2s'` (preflight tidak boleh mengantre di belakang DDL).
- **Fungsi yang dipakai:** hanya fungsi katalog/sistem read-only (`version`, `current_setting`, `pg_get_constraintdef`, `pg_get_indexdef`, `pg_database_size`, `pg_total_relation_size`, `pg_size_pretty`, `pg_is_in_recovery`, `now`, agregat). Tanpa `set_config`, `nextval`, advisory lock, `dblink`, atau fungsi file. Dari sesi lain hanya ditampilkan hitungan per state; teks query tidak ditampilkan.
- **Schema lama:** bagian 7, 8, dan 11 membaca kolom dari migration aplikasi s.d. 2026_11_18. Bila schema production lebih tua, bagian itu **dilewati** (`\if :full_schema`) dan operator harus berhenti, karena rilis memerlukan rencana untuk migration aplikasi yang tertunda.
- **Data sensitif:** keluaran hanya berisi hitungan, ID contoh, dan definisi constraint/index. Tidak ada data pribadi selain jumlah.

## 4. Kebijakan timeout & lock

| Setelan | Development (diukur) | Rekomendasi production (perlu persetujuan operator) |
|---|---|---|
| `lock_timeout` sesi migration | 0 | **5 s**: bawaan 7C/8E/9B; untuk 5B lewat `PGOPTIONS='-c lock_timeout=5s'`. Membatasi waktu **menunggu** lock, bukan durasi total |
| `statement_timeout` sesi migration | 0 | belum dapat ditetapkan tanpa data volume. Opsi konservatif: ≥ 5× durasi terlama per migration pada rehearsal restore, minimal 60 s. Nilai final ditetapkan operator setelah rehearsal |
| `idle_in_transaction_session_timeout` (aplikasi) | 0 | opsional, mis. 60 s–5 menit, agar transaksi aplikasi yang macet tidak menahan lock DDL. Keputusan operator karena berlaku untuk seluruh aplikasi |
| Isolasi | `read committed` | tidak diubah (aplikasi dan retry 11E/11F mengandalkannya) |

- **Lock yang diambil:** `ALTER TABLE … ADD CONSTRAINT … UNIQUE` (5B) dan `DROP/ADD CONSTRAINT` FK (7C/8E/9B) mengambil **ACCESS EXCLUSIVE** pada tabel yang terlibat (untuk FK: anak dan induk) sampai commit. Baca dan tulis aplikasi tertahan. 9B mencakup `users`, sehingga login pun tertahan. Karena itu migration dijalankan dalam mode maintenance.
- **Bila lock tidak didapat:** `55P03` setelah 5 s, transaksi di-rollback tanpa perubahan. Langkah berikutnya: identifikasi sesi penahan (query monitor di runbook §2.4), retry satu kali, lalu NO-GO.
- **Bila validasi melebihi `statement_timeout`:** `57014`, juga rollback penuh.

## 5. Backup & restore rehearsal (prosedur, tidak dijalankan)

1. **Verifikasi target:** `current_database()`, host, dan versi cocok dengan change; jangan memakai `.env` lokal.
2. **Kapasitas:** ruang kosong ≥ 2× `pg_database_size` (preflight §1) di lokasi backup dan di host restore.
3. **Backup:** `pg_dump -Fc --no-owner` (atau mekanisme PITR yang disetujui) dari host terotorisasi, ke lokasi aman terenkripsi.
4. **Checksum:** `sha256sum` file backup, disimpan terpisah.
5. **Verifikasi arsip:** `pg_restore --list` berhasil dan memuat semua tabel.
6. **Restore:** ke database **scratch terisolasi** (nama berbeda, instance non-production atau staging), bukan ke production.
7. **Integritas:** jalankan `production-readonly-preflight.sql` dan `feasibility-integrity-readonly.sql` di scratch.
8. **Perbandingan dengan sumber:** jumlah baris per tabel, isi `migrations`, daftar constraint dan index.
9. **Rehearsal migration:** keempat migration di scratch, catat durasi, lalu `production-readonly-verify.sql` = `SUMMARY PASS`.
10. **Pembersihan:** hapus scratch hanya setelah evidence disimpan dan disetujui.
11. **Evidence:** output, checksum, durasi, dan nama operator.

Backup yang berhasil dibuat **tidak** membuktikan bahwa backup itu dapat dipulihkan. Hanya langkah 6–9 yang membuktikannya.

## 6. Runbook terpadu

Lihat `production-unified-migration-runbook.md`: pra-deployment, eksekusi per migration dengan `--path`, stop condition, pasca-migration, dan recovery. Runbook membedakan rollback aplikasi, rollback schema (`down()` satu per satu, urutan terbalik), dan restore database. `migrate:rollback` tanpa `--path` tidak dipakai.

## 7. (Ringkas) Prosedur pasca-migration

`production-readonly-verify.sql` harus `SUMMARY PASS`, dan `migrate:status` harus menunjukkan keempatnya `Ran`. Lalu: smoke manual per peran, pembandingan dokumen cetak yang sudah ada dengan arsip, monitoring §8, dan maintenance off.

## 8. Monitoring & incident response (checklist; tidak diaktifkan)

| Sinyal | Cara memeriksa | Pemilik respons | Eskalasi | Hentikan deployment bila | Evidence |
|---|---|---|---|---|---|
| Error Laravel / HTTP 500 | `storage/logs/laravel*.log`, log web server | operator aplikasi | > 0 pada alur inti selama jendela | ya, selama verifikasi | potongan log + waktu |
| SQLSTATE 23503 (FK) | log Laravel (`QueryException`) | operator + dev | setiap kejadian pasca-RESTRICT pada jalur hapus | ya, bila dari jalur hapus normal | SQL tanpa data pribadi |
| 23505 (unique) | log | dev | berulang pada nomor dokumen (risiko 12A A–E) | tidak (dikenal), tetapi dicatat | |
| 22003 (overflow) | log | dev | setiap kejadian | tidak | |
| 40P01 (deadlock) | log PG (`log_lock_waits`, `deadlock_timeout`) | DBA | setiap kejadian | ya, selama migration | |
| 55P03 / 57014 (lock/statement timeout) | output migration, log PG | DBA | saat migration | ya (stop condition) | |
| Transaksi panjang | `pg_stat_activity` (`now() - xact_start`) | DBA | > 5 menit | sebelum mulai: tunda | |
| Migration gagal | output `artisan migrate`, `migrate:status` | operator | segera | ya | |
| Upload file gagal / referensi lampiran hilang | log aplikasi; laporan rekonsiliasi (12H) | operator aplikasi | berulang | tidak | |
| Operasi Finance gagal (Invoice, Kuitansi, DP) | log + laporan pengguna Finance | Finance + dev | setiap kegagalan | ya, bila terjadi saat verifikasi | |
| Transisi Job Sheet gagal (PPC/Logistik) | log, antrean PPC/Logistik | operator | berulang | ya, saat verifikasi | |

**Respons insiden:** pemilik, kanal komunikasi, kriteria rollback, dan rollback authority harus ditetapkan operator (§9). Tanpa itu, status NO-GO.

## 9. Register keputusan operator

Tidak ada jawaban yang dikarang; seluruhnya **belum diputuskan**.

| Pertanyaan | Alasan | Pilihan | Risiko | Pemilik | Status |
|---|---|---|---|---|---|
| Versi PostgreSQL production? | kompatibilitas fungsi dan perilaku DDL | konfirmasi dari preflight §1 | perilaku berbeda dari 18.7 | DBA | belum |
| Volume data per tabel? | durasi validasi FK dan index; `statement_timeout` | preflight §10 | jendela terlalu pendek | DBA | belum |
| Maintenance window? | ACCESS EXCLUSIVE menahan semua request | jam sepi, durasi dari rehearsal | gangguan pengguna | pemilik layanan | belum |
| Lokasi dan retensi backup? | backup sebelum migration | storage terenkripsi, retensi N hari | backup hilang/terbuka | DBA / keamanan | belum |
| Lingkungan restore? | rehearsal tanpa menyentuh production | staging / instance terpisah | rehearsal tidak representatif | DBA | belum |
| Nilai timeout? | §4 | lihat rekomendasi | terlalu ketat (gagal) / longgar (antre) | DBA | belum |
| Monitoring yang tersedia? | §8 | log file, agregator, alert | insiden tak terdeteksi | operator | belum |
| Rollback authority? | memutuskan rollback aplikasi, schema, atau restore | nama/peran | keputusan terlambat | pemilik layanan | belum |
| Incident response? | kontak, kanal, eskalasi | — | respons lambat | pemilik layanan | belum |
| Storage file production terpisah dari pengujian? | risiko file uji tercampur (12A §7) | ya/tidak | data tercampur | operator | belum |
| Akun read-only untuk preflight? | prinsip hak minimum | role read-only khusus | preflight memakai role tulis | DBA | belum |
| Penerimaan risiko residual 12A (12C–12E)? | go-live dengan risiko diketahui | tutup dulu / terima eksplisit | 500 / integritas Inquiry | pemilik bisnis | belum |
| Keputusan bisnis 12A §8 (#1–#9) | aturan nomor, koreksi, retensi | — | — | pemilik bisnis | belum |

## 10. Validasi paket

**Pemindaian statis:** tidak ada kata kunci DDL/DML/admin di SQL yang dapat dieksekusi (komentar, `\echo`, dan literal string dikecualikan), dan tidak ada teks mirip kredensial.

**Cluster PostgreSQL 18.7 sekali pakai** (bukan development):

| Database uji | Kondisi | Hasil |
|---|---|---|
| bersih | schema repository, 11 RESTRICT, 32 migration, satu rantai dokumen konsisten | verify `SUMMARY PASS` (21 cek, 0 FAIL, 0 WARN); preflight selesai |
| kotor | schema pra-Fase-9: CASCADE, tanpa unique 5B, 4 migration pending; ditambah Inquiry rejected ber-Quotation, Job Sheet `rejected`, invoice ganda per Job Sheet, DO orphan | verify `SUMMARY FAIL` (17 FAIL, 1 WARN): V02 pending, V04/V05 unique hilang, V06/V07 CASCADE, V08 orphan `delivery_orders.job_sheet_id=1`, V09 duplikat, V10 WARN. Preflight menampilkan Q1=1, duplikat 5B=1, orphan=1, 9B `PENDING` |

**Bukti tidak ada perubahan:** sidik jari katalog, isi `migrations`, dan penghitung baris kedua DB identik sebelum/sesudah. Uji penegakan read-only: `CREATE TABLE` dalam transaksi read-only ditolak PostgreSQL. Kedua DB scratch dihapus oleh validator, lalu cluster dihapus.

**Validator diperbaiki dua kali selama validasi, tanpa mengubah ekspektasi:**
1. Pemindaian kini mengabaikan literal string, yang sempat salah ditandai sebagai DML.
2. Fixture "bersih" mencatat keempat migration Fase 9, karena database uji sumbernya belum mencatat 7C–9B.

**Development (read-only):**
- `production-readonly-verify.sql`: `SUMMARY PASS`.
- `production-readonly-preflight.sql`: selesai, 0 pending.
- `upstream-restrict-dev-verify.php`: **16/16**.
- `feasibility-integrity-readonly.sql`: **10/10 = 0**.
- Data development tidak berubah.

## 11. Keterbatasan

- **Belum diuji pada data production nyata, volume besar, atau versi PostgreSQL selain 18.7.** Durasi validasi FK dan index belum diketahui.
- **Kombinasi kode Fase 9 + schema pra-migration** (deploy kode sebelum migration) tidak diuji tersendiri. Runbook memperlakukannya sebagai satu jendela.
- **Smoke pasca-deploy bersifat manual.** Tidak ada script smoke production, karena request tulis ke production di luar cakupan.
- **Hitungan baris preflight exact** (`count(*)`); pada tabel sangat besar dapat lama, sehingga dibatasi `statement_timeout = 120s`.
- **Mode maintenance, lokasi backup, dan monitoring** bergantung pada infrastruktur production yang tidak terdokumentasi di repository.

## 12. Status GO/NO-GO

**NO-GO.** Paket siap untuk dijalankan operator, tetapi semua 20 syarat checklist masih "Belum", dan seluruh keputusan operator di §9 belum diambil.

## 13. Commit lokal

Commit "docs: 12B production preflight package and unified runbook" (basis `a706cf7`).
