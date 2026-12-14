# Fase 9 · Checkpoint 12K — Audit Lifecycle File & Desain Rekonsiliasi Orphan

Audit, inventaris read-only, dan desain. Tidak ada file yang dihapus, dipindah, di-rename, atau diubah permission-nya. Tidak ada kode aplikasi, migration, workflow, atau data yang diubah. Production tidak diakses.

Tambahan checkpoint ini:
- `tests/Preflight/file-reference-inventory.php` (read-only, mode inventory/dry-run);
- `tests/Feature/FileLifecycleCharacterizationTest.php` (karakterisasi perilaku saat ini);
- `evidence/phase-9/12k-dev-file-inventory.json`;
- dokumen ini.

## 1. Executive summary

- **Cakupan aplikasi:** hanya **empat alur** yang menulis file, semuanya ke disk `public` (`storage/app/public`) dengan nama acak hasil `store()`:
  - lampiran Inquiry (customer dan RFQ publik);
  - dokumen PO customer;
  - bukti bayar Invoice (pelunasan dan DP).
- **Status perbaikan:** keempat alur sudah memakai pola "simpan file baru → tulis DB dalam transaksi → hapus file baru bila gagal → hapus file lama setelah commit" (12C, 11C, 11D/12J).
- **Tidak ada defect premature-deletion yang tersisa.** Celah yang masih ada hanya **jendela crash** (proses mati di antara operasi filesystem dan cleanup) dan **perilaku penghapusan Inquiry**, yang mempertahankan lampiran sehingga menjadi tak dirujuk.
- **Temuan inventaris (development, read-only):**
  - 122 file di direktori terkelola, **0 path dirujuk** database development (development hampir kosong).
  - Disk `public` **dipakai bersama** dengan E2E (`database/e2e.sqlite` merujuk 4 path).
  - Konsekuensinya: rekonsiliasi yang hanya membandingkan dengan satu database akan salah menandai file milik lingkungan lain sebagai orphan. Ini bukti konkret mengapa desain harus fail-closed.
- **Rekomendasi:** desain 5 mode (inventory → dry-run → review → quarantine → delete). Hanya mode 1–2 yang diimplementasikan, dan bersifat read-only.

## 2. Matriks inventaris file

| Modul | Model.kolom | Disk/direktori | Upload | Replace | Delete | Risiko |
|---|---|---|---|---|---|---|
| Customer Inquiry | `inquiries.attachment_path` | public / `inquiries/` | `InquiryController::store`: file → transaksi → cleanup pada `Throwable` (10F) | `update` (12C): lock → file baru → update → commit → hapus lama | DPB `destroy` (R2): **file dipertahankan** | crash window; orphan setelah delete (by design) |
| RFQ publik | `inquiries.attachment_path` | public / `inquiries/` | `PublicInquiryController::store`: file → transaksi (retry RFQ 11E) → cleanup pada exception | — | sama seperti di atas | crash window |
| PO customer | `purchase_orders.document_path` | public / `po-documents/` | `CustomerQuotationController::updateStatus`: di dalam transaksi setelah lock; cleanup pada `Throwable` (11D, 12J) | — | tidak ada endpoint | crash window |
| Bukti bayar | `invoices.payment_proof_path`, `invoices.dp_proof_path` | public / `payment_proofs/` | `CustomerInvoiceController::pay`: lock Invoice → file → update → commit (11C) | path lama dihapus setelah commit; cleanup file baru pada `Throwable` | tidak ada endpoint | crash window |
| Vendor Quotation | `vendor_quotations.document_path` | — | **tidak ada penulis** | — | — | kolom tak terpakai |
| Payments (legacy) | `payments.proof_of_payment` | — | **tidak ada penulis/controller** | — | — | tabel tak terpakai |
| DPB, PPC, Logistik, Finance (Invoice/Kuitansi/DO/Job Sheet/PO Vendor) | — | — | tidak ada | — | — | dokumen cetak dirender dari data, **tanpa file fisik** |

`Storage::put`, `storeAs`, `storePublicly`, dan disk `local`/`s3` tidak dipakai oleh kode aplikasi. File diunduh lewat `/storage/{path}` (symlink publik).

## 3. Disk & pemetaan path

| Disk | Konfigurasi | Dipakai aplikasi? |
|---|---|---|
| `public` | `local` driver, root `storage/app/public`, visibility public | ya; semua file aplikasi |
| `local` (default) | root `storage/app/private` | tidak ada penulisan aplikasi |
| `s3` | dikonfigurasi lewat env | tidak dipakai; production belum diketahui |

- **Direktori terkelola (allowlist):** `inquiries/`, `po-documents/`, `payment_proofs/`.
- **Format path di DB:** relatif terhadap root disk (mis. `inquiries/<acak>.pdf`).
- **Inventaris development:** 0 path abnormal (`/storage/`, `..`, atau di luar allowlist).

## 4. Audit transaction boundary

| Alur | Simpan file | Transaksi DB | Hapus file lama | Cleanup gagal | Kelas |
|---|---|---|---|---|---|
| Inquiry create (customer) | sebelum transaksi | sesudah | — | `catch Throwable` hapus file baru | A; D |
| RFQ publik | sebelum transaksi | sesudah (retry nomor) | — | sama | A; D (dikonfirmasi test karakterisasi) |
| Inquiry edit (12C) | di dalam transaksi setelah lock | — | **setelah commit** | `catch Throwable` hapus file baru | A; D (dua jendela: file baru sebelum commit, file lama setelah commit) |
| Approval PO | di dalam transaksi setelah lock | — | — | `catch Throwable` hapus file baru, termasuk konflik nomor 11D dan relasi 12J | A; D |
| Bukti bayar (11C) | di dalam transaksi setelah lock Invoice | — | setelah commit (hanya path yang benar-benar diganti) | `catch Throwable` | A; D |
| Inquiry delete (R2) | — | lock → delete | **tidak dihapus** | — | orphan by design (bukan B/C) |

- **Kelas yang tidak ditemukan:**
  - **B** (rollback orphan tanpa cleanup) dan **C** (premature deletion): tidak ada lagi.
  - **E** (shared reference): tidak mungkin pada jalur aplikasi, karena setiap upload mendapat nama acak baru dan tidak ada penyalinan path antar-record.
  - **F** (missing reference): tidak mungkin pada jalur aplikasi sejak 12C. Bisa terjadi lewat crash setelah commit sebelum penghapusan file lama (yang membuat orphan, bukan missing) atau lewat penghapusan manual.
- **Validasi/otorisasi gagal:** terjadi **sebelum** penyimpanan file pada semua alur, sehingga tidak ada file.
- **Konkurensi:** replace yang bersamaan diserialisasi oleh row lock (12C E, 11C). Penghapusan Inquiry bersamaan dengan edit juga diserialisasi lock Inquiry (12C H: "sudah tidak tersedia", tanpa file baru).

## 5. Risiko per modul

| Modul | Terbukti | Teoretis |
|---|---|---|
| Inquiry | lampiran tetap ada setelah Inquiry dihapus (karakterisasi) | crash window pada create/edit |
| PO customer | — (cleanup terbukti di 11D/12J) | crash window |
| Finance (bukti bayar) | — (11C) | crash window |
| Lingkungan | **disk `public` dipakai bersama development dan E2E** (inventaris) | production: disk belum diketahui (mungkin s3) |

## 6. Defect yang terbukti

Tidak ada defect baru pada kode aplikasi. Perilaku yang tercatat:
1. **Inquiry delete mempertahankan lampiran.** Ini perilaku lama dan bukan defect transaksi, tetapi menghasilkan file tak dirujuk sampai ada keputusan retensi (12A §8 #7).
2. **Storage bersama development/E2E.** Masalah lingkungan, bukan aplikasi. Mutation E2E menulis ke `storage/app/public` yang sama dengan development.

## 7. Reproduksi terisolasi

| Skenario (12K §7) | Bukti |
|---|---|
| 1 upload berhasil, DB rollback | RFQ publik: test karakterisasi (file baru dihapus); Inquiry edit 12C A; approval 11D/12J; bukti bayar 11C |
| 2 replace berhasil | 12C B1/E (lampiran lama dihapus setelah commit; tepat 1 file) |
| 3 replace gagal, file lama tetap | 12C A (PostgreSQL, trigger `23514`) |
| 4 delete record dengan lampiran | test karakterisasi: Inquiry terhapus, file tetap |
| 5 replace bersamaan | 12C E (edit kedua menunggu lock; tanpa orphan) |
| 6 delete bersamaan | 12C H / R2: delete dan edit diserialisasi lock Inquiry |
| 7 konflik 12J saat upload | `OneToOneConflictTest`: hanya file PO baru dihapus, file lama tetap |
| 8 crash window | **tidak disimulasikan** (membunuh proses di tengah request tidak deterministik). Dianalisis lewat kode: file baru tertinggal (create/edit/approval/bayar) atau file lama tertinggal (edit/bayar setelah commit). Keduanya menjadi **orphan**, bukan referensi hilang |

## 8. Inventaris orphan read-only — `tests/Preflight/file-reference-inventory.php`

- **Membaca:** keenam kolom path (termasuk dua kolom tanpa penulis) dalam transaksi `READ ONLY` yang di-rollback, plus metadata file (nama, ukuran, mtime) di direktori allowlist. **Tidak membuka isi file.**
- **Melaporkan:**
  - kandidat orphan yang lebih tua dari `--min-age-hours` (default 24);
  - file tak dirujuk yang terlalu baru;
  - referensi tanpa file;
  - path yang dipakai lebih dari satu baris;
  - path abnormal;
  - jumlah file di luar allowlist (diabaikan).
- **`--list`** menampilkan path untuk review operator.

**Hasil development** (read-only; metadata storage identik sebelum/sesudah):

| | Nilai |
|---|---|
| file di direktori terkelola | 122 (inquiries 60, po-documents 32, payment_proofs 29+1) |
| path dirujuk database development | 0 |
| kandidat orphan ≥ 24 jam | 118 (±12,5 MB) |
| tak dirujuk tapi < 24 jam | 4 |
| referensi tanpa file / shared / abnormal | 0 / 0 / 0 |
| hasil yang sama dibandingkan dengan `e2e.sqlite` | 4 path dirujuk, 1 tanpa file (path dari seeder E2E), sisanya kandidat |

**Interpretasi:** angka 118 **bukan** daftar file yang aman dihapus. File-file itu kemungkinan besar hasil upload E2E/mutation dan pengujian manual; database development kosong. Karena satu disk dirujuk oleh lebih dari satu database, inventaris per database selalu bias.

## 9. Analisis shared reference

- **Antar-record (satu database):** 0. Aplikasi tidak pernah menyalin path.
- **Antar-lingkungan:** **ada.** Disk `public` dirujuk oleh database development dan E2E. Rekonsiliasi wajib menggabungkan **semua** database yang memakai disk tersebut, atau memisahkan disk per lingkungan lebih dulu (rekomendasi: `FILESYSTEM` root terpisah untuk E2E).

## 10. Analisis file hilang

- **Development:** 0.
- **E2E:** 1, karena seeder menulis path tanpa membuat file fisik; ini data uji, bukan defect.
- **Production:** belum diketahui. Referensi hilang menyebabkan tautan unduhan rusak, tetapi tidak merusak data dan tidak mungkin diperbaiki dengan menghapus file.

## 11. Desain rekonsiliasi (fase berikutnya)

| Mode | Isi | Status 12K |
|---|---|---|
| 1 Inventory | baca semua kolom referensi dari **semua** database yang memakai disk + metadata storage | **diimplementasikan** (read-only, satu database per run) |
| 2 Dry-run | manifest kandidat (path, ukuran, mtime, alasan, hash metadata) + ringkasan | **diimplementasikan** sebagai laporan `--list` (tanpa file manifest) |
| 3 Review | operator meninjau manifest; menandai disetujui/ditolak dengan alasan | desain |
| 4 Quarantine | pindah ke direktori karantina di luar web root, mempertahankan path relatif; log audit; reversibel | **tidak diimplementasikan**; perlu persetujuan |
| 5 Delete | hanya dari karantina setelah masa retensi, verifikasi ulang, dan persetujuan kedua | **tidak diimplementasikan** |

## 12. Kontrol keamanan

1. **Dry-run default.** Mode tulis membutuhkan flag eksplisit dan ID persetujuan.
2. **Allowlist** direktori (`inquiries/`, `po-documents/`, `payment_proofs/`). File lain, file build, dan `.gitignore` tidak pernah menjadi kandidat.
3. **Usia minimum:** default 24 jam, untuk menghindari upload yang sedang berjalan (file disimpan sebelum commit).
4. **Gabungan referensi:** semua kolom path, termasuk kolom tanpa penulis, dan semua database yang berbagi disk. Bila satu sumber gagal dibaca, **seluruh run batal**.
5. **Normalisasi path:** prefix `/storage/`, slash ganda, `..` → kandidat ditolak dan dilaporkan sebagai abnormal.
6. **Recheck tepat sebelum tindakan:** referensi dan mtime dibaca ulang. Bila berubah, dilewati.
7. **Quarantine sebelum delete,** dengan manifest, log audit (operator, waktu, alasan), idempoten (lewati bila sudah dipindah), dan dapat dikembalikan.
8. **Snapshot/backup storage** sebelum quarantine.
9. **Tidak ada otomatisasi terjadwal** sampai kebijakan retensi disetujui.

## 13. Persyaratan persetujuan operator

1. Kebijakan retensi lampiran Inquiry yang dihapus, bukti bayar, dan dokumen PO.
2. Disk production (local/s3), akses read-only untuk inventaris, dan klasifikasi sensitivitas (bukti bayar, dokumen PO berisi data customer).
3. Volume file dan biaya inventaris: listing object storage besar memakan waktu, dan pada s3 hasil listing bisa tertinggal sesaat.
4. Pemisahan storage E2E/development.
5. Persetujuan terpisah untuk mode quarantine dan delete.

## 14. Hasil regresi

| Suite | Hasil |
|---|---|
| Laravel penuh (termasuk karakterisasi baru, 12C `InquiryEditIntegrityTest`, approval/11D `PoConflictVendorOverflowTest`, 12J `OneToOneConflictTest`, `InvoicePaymentEvidenceRaceTest`, `PublicInquiryTest`) | 532/532 |
| PostgreSQL | tidak dijalankan ulang; bukti 12C/11C/11D/12J yang ada dirujuk (§7), tanpa perubahan kode |
| Playwright / build | tidak dijalankan: tidak ada perubahan aplikasi |

## 15. Verifikasi development (read-only)

- `upstream-restrict-dev-verify.php`: **15/16**. Satu-satunya FAIL adalah migration 12J yang **pending dengan sengaja**. Evidence verifier yang tertimpa dikembalikan ke versi ter-commit.
- `feasibility-integrity-readonly.sql`: 10/10 = 0. `one-to-one-integrity-readonly.sql`: 10/10 = 0.
- Metadata `storage/app/public` identik sebelum/sesudah inventaris. Tidak ada file development yang diubah.

## 16. Risiko residual

- Jendela crash tetap ada pada keempat alur. Orphan terakumulasi sampai rekonsiliasi disetujui.
- Lampiran Inquiry yang dihapus tetap tersimpan (data customer) sampai ada kebijakan retensi.
- Disk development/E2E bersama membuat inventaris development tidak representatif.
- Kondisi storage production tidak diketahui.

## 17. Status production

Tidak diakses. Tidak ada migration (12J tetap pending di development), push, atau deploy. **NO-GO.**

## 18. Commit lokal

Commit "docs: 12K file lifecycle audit, read-only inventory and reconciliation design" (basis `266a544`).
