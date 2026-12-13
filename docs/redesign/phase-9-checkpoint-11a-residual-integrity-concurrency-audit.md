# Fase 9 · Checkpoint 11A — Audit Residual Integritas, Konkurensi & Side Effect Transaksi (AUDIT + DESAIN)

Tidak ada controller, model, route, migration, schema, aturan bisnis, template cetak, atau data development yang diubah. Satu-satunya tambahan adalah harness audit dan evidence:

- `tests/Concurrency/pgsql/residual-audit.php`
- `tests/Concurrency/pgsql/residual-audit-worker.php`
- `tests/Concurrency/pgsql/harness-timing-audit.php`
- `evidence/phase-9/pgsql-residual-audit.json`
- `evidence/phase-9/harness-timing-audit.json`

Semua eksperimen tulis berjalan pada instance PostgreSQL 18.7 **sekali pakai** (socket privat, database `production_management_test`, schema test dengan 11 FK `RESTRICT` seperti development, tanpa migrator) dan direktori upload sekali pakai. Keduanya dikosongkan dan dihapus setelahnya. Development hanya disentuh oleh query dan verifier read-only.

## 1. Executive summary

Tujuh risiko residual **terbukti** melalui request HTTP sungguhan ke kernel Laravel. Urutan interleaving dipaksa dengan advisory gate, dan setiap klaim "menunggu" dibuktikan dengan edge pemblokir di `pg_stat_activity`/`pg_blocking_pids`.

| # | Temuan terbukti | Akibat |
|---|---|---|
| E5 | Dua tab customer mengirim bukti pelunasan; Finance menerbitkan kuitansi di antaranya | Invoice yang **sudah lunas kembali `pending_verification`** padahal kuitansi ada; bukti yang diverifikasi Finance tidak lagi dirujuk |
| E4 | DPB menyimpan edit Quotation yang dibaca saat masih pending, sementara customer menyetujuinya | **Produk dan total Quotation yang sudah disetujui dan memiliki PO berubah** (1.000.000 → 1.500.000); status tetap `approved` |
| E1 | Dua approval berbeda memakai nomor PO customer yang sama | HTTP 500 (`23505`, `purchase_orders_po_number_unique`); file PO yang kalah tertinggal di disk |
| E2a/E2b | Dua customer **berbeda** membuat Inquiry bersamaan (tanpa RFQ tahun berjalan / dengan RFQ yang sudah ada) | HTTP 500 (`23505`, `inquiries_document_number_unique`); lampiran tertinggal |
| E3 | Dua Quotation DPB untuk Inquiry berbeda mengirim nomor hasil generator yang sama | HTTP 500 (`23505`, `quotations_quotation_number_unique`) |
| E6 | Alur UI normal: feasibility diubah menjadi `rejected` setelah PO, lalu Job Sheet diregistrasi | Job Sheet `execution_type = 'rejected'` yang tidak masuk antrean PPC (inhouse) maupun Logistik (outhouse) |
| E7 | Nominal PO Vendor di atas kapasitas `decimal(15,2)` | Lolos validasi, menjadi HTTP 500 (`22003`), tanpa data parsial |

Kegagalan **19/21** suite concurrency pada 10E dijelaskan dengan bukti. Asumsi urutan start berbasis jam dinding di `run.php` (A) terpicu oleh kontensi CPU (B). Signature yang sama direproduksi saat median boot worker (1,7 s) melebihi head start 800 ms; tidak ada defect aplikasi (D).

Unique constraint pada `quotations.inquiry_id` dan `job_sheets.po_id` **aman secara data** (development 0 baris, E2E tanpa duplikat) dan sesuai relasi `hasOne`. Constraint itu perlu konfirmasi bisnis 1:1 dan checkpoint migration tersendiri.

Prioritas tertinggi adalah E5 dan E4: integritas data Finance/penawaran, tanpa migration, mengikuti pola lock yang sudah ada.

## 2. Audit database-level uniqueness

| Aspek | `quotations.inquiry_id` | `job_sheets.po_id` |
|---|---|---|
| Kardinalitas model | `Inquiry::quotation()` `hasOne`; revisi = edit Quotation yang sama (`update`), bukan Quotation kedua | `PurchaseOrder::jobSheet()` `hasOne`; Finance/PPC/Logistik memperlakukan 1 PO = 1 Job Sheet |
| Jalur INSERT | hanya `DpbQuotationController::store` (lock Inquiry, CP10C) | hanya `DpbJobSheetController::store` (lock PO, CP10D) |
| Jalur UPDATE kolom FK | tidak ada (`update`/`updateStatus` tidak mengubah `inquiry_id`) | tidak ada |
| Seeder/job/command/import | `E2EBaselineSeeder`/`E2EDpScenarioSeeder` (guard SQLite e2e/testing); tidak ada `app/Jobs`, command, atau import (`routes/console.php` hanya `inspire`) | sama |
| Constraint/index saat ini | FK `RESTRICT`, `NOT NULL`, **tanpa index/unique**; tidak ada trigger | sama |
| Data | development 0 baris; E2E SQLite 14 baris, 0 duplikat | development 0 baris; E2E 10 baris, 0 duplikat |
| Duplikat historis | terbukti pada **kode lama** (10C skenario C); kode kini mencegahnya pada jalur controller | terbukti pada kode lama (10D skenario C) |

**Penilaian:** constraint ini aman dan sesuai aturan bisnis yang tersirat di kode, **dengan syarat** bisnis mengonfirmasi bahwa satu Inquiry tidak pernah memiliki lebih dari satu Quotation dan satu PO tidak pernah dipecah menjadi beberapa Job Sheet.

**Dampak:**
- **PostgreSQL:** index unik juga mempercepat pemeriksaan FK `RESTRICT` saat menghapus induk (sekarang berupa scan) dan lookup `hasOne`.
- **SQLite:** `Schema::table(...)->unique()` didukung. E2E baseline tidak berduplikat.
- **Test:** test yang sengaja membuat duplikat hanya harness kode lama. Harness kode baru menghasilkan satu baris dan tidak terdampak. Suite penuh tetap wajib dijalankan saat implementasi.

**Desain migration (tidak diterapkan):**
- Pola CP5B: preflight duplikat non-destruktif yang membatalkan dengan pesan dan tidak pernah menghapus/menggabung data.
- PostgreSQL: `CREATE UNIQUE INDEX` di transaksi dengan `SET LOCAL lock_timeout`; tabel kecil, sehingga `CONCURRENTLY` tidak perlu.
- Rollback: `down()` menghapus constraint.
- Deployment: query duplikat read-only di produksi lebih dulu, backup, dan runbook seperti 7D–7F/9C–9E.

Setelah constraint ada, lock induk tetap mekanisme utama. `23505` dari constraint ini hanya mungkin dari penulis yang tidak mengunci, dan harus tetap terlihat sebagai error teknis.

## 3. Audit nomor dokumen

| Dokumen | Format | Sumber | Metode | Transaksi / lock | Unique | Risiko konkuren | 23505 |
|---|---|---|---|---|---|---|---|
| RFQ / Inquiry | `RFQyy.####` | hook `Inquiry::creating` | baris terakhir per prefix (`order by id desc limit 1 for update`) + 1 | `InquiryController::store`: lock user (10F) → tidak menyerialkan **antar customer**; `PublicInquiryController`: tanpa lock user | `document_number` | **Terbukti** E2a/E2b | 500 |
| Quotation DPB | `Qyy.####` | `create()` menghitung (tanpa lock) dan form readonly mengirimnya; `store()` memeriksa nomor itu `FOR UPDATE` (tidak mengunci apa pun bila belum ada), bila ada → generator dengan `LIMIT 1 FOR UPDATE` | last-by-id + 1 | lock Inquiry (berbeda per Inquiry) | `quotation_number` | **Terbukti** E3 | 500 |
| Customer PO | input customer | form | — | validasi `unique` **sebelum** transaksi; lock Quotation (berbeda per Quotation) | `po_number` (global, lintas customer) | **Terbukti** E1 | 500 |
| Job Sheet | `{P\|T\|C}Oyy.0.####` | pola sama dengan Quotation | last-by-id + 1 per kategori | lock PO | `job_sheet_number` | potensi (pola sama; tidak diuji) | 500 |
| Delivery Order | `DOyy.####` | pola sama | last-by-id + 1 | lock Job Sheet | `do_number` | potensi | 500 |
| Invoice | `Inv-yy.mm.####` | pola sama, per bulan | last-by-id + 1 | lock Job Sheet | `invoice_number` | potensi | 500 |
| PO Vendor | input Logistik | form | — | validasi `unique` sebelum transaksi | `po_number` | potensi (pola E1; tidak diuji) | 500 |
| Vendor Quotation / Kuitansi | tanpa nomor (kuitansi mencetak nomor invoice; 1 per invoice via unique 5B) | — | — | lock Invoice | 5B | — | — |

**Mengapa `FOR UPDATE` pada "baris terakhir" tidak menyerialkan alokasi:**
- Bila belum ada baris dengan prefix tersebut, misalnya awal tahun atau bulan, tidak ada baris yang dikunci (E2a).
- Bila ada, penunggu di READ COMMITTED **mendapat kembali baris lama yang sama** setelah lock dilepas, bukan baris baru. Di E2b, penunggu terbukti diblokir oleh PID pertama (`transactionid`) lalu menghitung nomor yang sama.
- Lock user pada 10F hanya menyerialkan Inquiry milik **satu** customer.

**Risiko tambahan (analisis kode, tidak diuji):**
- "Terakhir" berarti `id` terbesar, bukan nomor terbesar. Nomor Quotation/Job Sheet dapat diedit lewat `update`, dan menghapus Inquiry/Quotation/Job Sheet terakhir (R2/8B) membuat nomornya **dipakai ulang**.
- Bila R2 menghapus baris terakhir yang sedang ditunggu, query `LIMIT 1 FOR UPDATE` dapat mengembalikan nol baris → nomor `0001` → `23505`.
- Retry: tidak ada retry otomatis; mengirim ulang form biasanya berhasil karena generator membaca ulang.

**Opsi perbaikan (dipilih di checkpoint implementasi):**
1. `pg_advisory_xact_lock` per prefix dokumen sebelum membaca nomor terakhir, dengan sequence dihitung dari nomor terbesar yang diparse. Tanpa migration; no-op di SQLite.
2. Tabel counter dengan `SELECT … FOR UPDATE`/upsert. Memerlukan migration.
3. Sequence PostgreSQL per tahun. Memerlukan migration dan menerima gap.
4. Untuk nomor **hasil generator**: tangkap `23505` hanya untuk constraint nomor dokumen terkait, lalu ulangi alokasi di savepoint dengan percobaan terbatas.
5. Untuk nomor **input pengguna** (PO customer, PO Vendor): ubah `23505` constraint tersebut menjadi error validasi pada field.

Catch-all tidak dipakai di opsi mana pun.

**Keputusan bisnis terbuka:** apakah nomor PO customer harus unik global atau per customer (dua customer bisa memakai format penomoran yang sama), dan kebijakan pemakaian ulang nomor setelah penghapusan.

## 4. Audit file upload & side effect transaksi

| Jalur | Kapan file disimpan | Transaksi | Bila insert/commit gagal | Bila proses berhenti | Cleanup | Status bukti |
|---|---|---|---|---|---|---|
| `CustomerQuotationController::updateStatus` | di dalam transaksi, setelah update status, sebelum insert PO; lock Quotation dipegang selama penulisan file | ya | file tertinggal (rollback DB saja) | file tertinggal | tidak ada | **Terbukti** E1 |
| `InquiryController::store` | di dalam transaksi setelah lock user, sebelum insert | ya | file tertinggal | file tertinggal | tidak ada | **Terbukti** E2a/E2b |
| `InquiryController::update` | hapus lampiran lama **sebelum** simpan baru dan sebelum update DB; cek status dari model basi | tidak | DB tetap merujuk file yang sudah dihapus → lampiran historis hilang | sama | — | potensi (analisis kode) |
| `PublicInquiryController::store` | file sebelum transaksi; akun dibuat dan login **di luar** transaksi | hanya insert Inquiry | akun ada & login, tanpa Inquiry, file tertinggal, HTTP 500 (mekanisme RFQ E2) | sama | — | potensi (mekanisme terbukti di E2; jalur ini tidak dijalankan) |
| `CustomerInvoiceController::pay` | hapus bukti lama sebelum simpan baru dan sebelum update; tanpa transaksi/lock | tidak | DB merujuk bukti yang sudah dihapus | sama | — | **Terbukti** E5 (bukti yang diverifikasi menjadi tidak dirujuk; status lunas tertimpa) |
| `FinanceReceiptController::reject` | `payment_proof_path`/`dp_proof_path` di-null-kan tanpa menghapus file | ya | — | — | tidak (disengaja: "Optional") | analisis kode: file tak dirujuk |
| `DpbInquiryController::destroy` (R2) | menghapus baris tanpa menghapus lampiran | ya | — | — | tidak | analisis kode: file tak dirujuk |
| Dokumen cetak (5 template) | dicetak di browser (`window.print`), tidak ada file server | — | — | — | — | tidak terdampak; template tidak disentuh |

**Observasi read-only:** disk `public` development berisi 118 file (`inquiries` 58, `po-documents` 31, `payment_proofs` 29), sementara database development tidak merujuk satu pun (0 Inquiry/PO/Invoice). Server E2E berjalan dari root repo, dan `public.spec.js`/`mutation.spec.js` mengunggah file ke `storage/app/public` yang sama, sehingga upload test bercampur dengan storage development. Tidak ada file yang dihapus.

**Desain aman (tidak diimplementasikan):**
1. **Staged upload:** tulis ke `tmp/` sebelum transaksi, pindahkan ke lokasi final melalui `DB::afterCommit`, dan hapus staging di `finally` bila rollback.
2. **Compensating cleanup:** catat path yang dibuat **dalam request ini** saja; bila exception setelah penyimpanan, hapus path itu lalu lempar ulang. Path yang berasal dari baris DB tidak pernah dihapus.
3. **File lama:** hapus file yang diganti hanya setelah commit, dan hanya bila baris terkunci kini merujuk file baru.
4. **Inventaris file yatim:** command **report-only**; penghapusan hanya dengan persetujuan.
5. **Disk terpisah untuk E2E:** perubahan infrastruktur test.

## 5. Audit aturan feasibility

- **Alur:** `pending` → DPB (staff) memilih `feasible_inhouse` / `feasible_outhouse` / `rejected` di halaman Show. Konsultasi/Pelatihan otomatis inhouse di UI. Ketua DPB read-only (middleware `role:staff_dpb`).
- **UI:**
  - Antrean Quotation (`index`) hanya menampilkan Inquiry feasible tanpa Quotation. `create()` tidak memeriksa.
  - Form keputusan di Show tampil untuk staff **tanpa syarat status** dan tetap tampil setelah ada Quotation/PO.
- **Backend:**
  - `DpbQuotationController::store` tidak memeriksa feasibility (dikarakterisasi 10C test D).
  - `updateFeasibility` tidak menolak perubahan pada Inquiry yang sudah memiliki Quotation/PO/Job Sheet.
  - `execution_type` Job Sheet diturunkan saat registrasi dari `feasibility_status` saat itu (`str_replace('feasible_', '', …)`).
- **Akibat terbukti (E6):** Job Sheet `execution_type = 'rejected'`. PPC hanya memuat `inhouse`, Logistik hanya `outhouse`, sehingga PO itu tidak diproses siapa pun. Quotation untuk Inquiry `pending` lewat POST langsung dapat menghasilkan `execution_type = 'pending'` (analisis kode).
- **Vendor Quotation:** berpindah ke inhouse setelah outhouse tidak menghapus VQ (10E). Halaman buat PO Vendor menyarankan VQ pertama.

| Opsi | Perubahan | Konsekuensi |
|---|---|---|
| A. Pertahankan | — | E6 tetap mungkin; Quotation untuk Inquiry non-feasible lewat request langsung |
| B. `store` Quotation mewajibkan `feasible_*` pada Inquiry terkunci | aturan backend menyamai UI | request langsung ditolak; UI dan data historis tidak berubah |
| C. Bekukan feasibility setelah Quotation ada (atau setelah PO/Job Sheet) | aturan baru | DPB tidak dapat menilai ulang tanpa jalur pembatalan resmi |
| D. `store` Job Sheet mewajibkan `inhouse`/`outhouse` | guard defensif | PO dengan Inquiry non-feasible tertahan dengan pesan bisnis, bukan Job Sheet tak terlihat |

**Rekomendasi:** B + D sebagai guard defensif berisiko rendah. C adalah keputusan kebijakan. Semua opsi mengubah aturan dan memerlukan persetujuan. Preflight produksi read-only: hitung Quotation dengan Inquiry non-feasible dan Job Sheet dengan `execution_type` di luar `inhouse`/`outhouse`. Development: 0 dan 0.

## 6. Audit stabilitas harness concurrency

`run.php` memulai worker dengan `proc_open`. Setiap worker menunggu jam dinding `base + offset`, dengan `base` = sekarang + 800 ms. Worker `hold` (offset 0) mengunci induk dan menahannya 1.500 ms; worker `request` mulai pada offset 300 ms. Asersi **mengasumsikan `hold` selalu mengunci lebih dulu**.

Kegagalan 10E berbentuk `["rejected: Kuitansi … sudah ada. (1717ms)", "created (180ms)"]` dan `["validation … sudah diselesaikan … (1674ms)", "created (261ms)"]`. Artinya `request` selesai sebelum `hold` mengunci.

| Eksperimen (`harness-timing-audit.php`, DB terisolasi, `worker.php`/`fixtures.php` tidak diubah) | Boot worker (median / maks) | Kuitansi | Logistik |
|---|---|---|---|
| Idle | 148 / 177 ms | 10/10 | 10/10 |
| Kontensi 2 hog CPU per core (8) | 580 / 644 ms | 10/10 | 10/10 |
| Kontensi 6 hog per core (24) | 1.710 / 2.587 ms | **6/10** | **4/10** |
| Urutan sengaja dibalik (request dulu) | — | 0/1, signature identik | 0/1, signature identik |

Pada kontensi berat, gagal karena urutan terbalik (`hold` ditolak ~1,6–1,9 s, `request` "created" ~0,3–0,5 s). Satu kasus Logistik gagal karena `request` mulai setelah `hold` selesai sehingga tidak menunggu (`ms < 900`).

Di **semua** run yang gagal, keadaan akhir benar: satu kuitansi, PO Vendor selesai sekali. Respons berupa penolakan bisnis terkontrol, tanpa 500 dan tanpa deadlock.

**Klasifikasi:**
- **A (asumsi harness)**, dipicu **B (kontensi resource)**: boot melebihi head start 800 ms.
- **C** tidak berlaku di aplikasi: satu baris, antrean lock PostgreSQL FIFO; ambiguitas hanya soal siapa yang start lebih dulu.
- **D** tidak ada bukti.

Harness lain (approval, quotation, job sheet, DO, delete, feasibility, customer inquiry, residual) memakai gate dan observasi lock, sehingga tidak bergantung pada jadwal proses. Pemeriksaan I di `upstream-restrict-migration.php` memakai batas waktu yang terikat `lock_timeout` 5 s.

**Rekomendasi:** tulis ulang skenario hold/request di `run.php` dengan gate + `pg_blocking_pids` (test-only), **bukan** dengan menaikkan timeout. Suite PostgreSQL dijalankan berurutan, tidak paralel dengan Playwright.

## 7. Inventaris urutan lock

Urutan global hulu → hilir: `users → inquiries → quotations → purchase_orders → job_sheets → {outbound_pos, delivery_orders, invoices} → receipts`. Insert anak mengambil `KEY SHARE` pada induk, yang berkonflik dengan `FOR UPDATE` induk. Itulah sebabnya pola "lock induk lebih dulu" menyerialkan create vs delete. Delete induk memicu pemeriksaan `RESTRICT` (`KEY SHARE` pada anak yang cocok; guard memastikan tidak ada).

| Jalur | Transaksi | Urutan lock (mode) | Catatan risiko |
|---|---|---|---|
| Hapus akun customer (R4) | ya | users(self) `FOR UPDATE` → cek Inquiry → delete user | `Auth::logout()` di dalam transaksi (perilaku lama) |
| Buat Inquiry (customer) | ya | users(self) `FOR UPDATE` → inquiries(baris RFQ terakhir, **milik siapa pun**) `FOR UPDATE` → [file] → insert | menunggu DPB yang sedang mengunci Inquiry terakhir; antar customer tidak serial (E2) |
| Public RFQ | sebagian | insert user (autocommit) → login → [file] → tx: inquiries(terakhir) `FOR UPDATE` → insert | tanpa lock user |
| Hapus Inquiry (R2) | ya | inquiries(X) `FOR UPDATE` → cek Quotation/VQ → delete | — |
| Buat Quotation DPB | ya | inquiries(X) `FOR UPDATE` → quotations(nomor) `FOR UPDATE` [→ terakhir] → insert | E3 |
| Edit Quotation DPB | ya (pembungkus overflow) | **tanpa lock awal**; cek status dari model basi → `UPDATE` | **E4** |
| Hapus Quotation (8B) | ya | quotations(Q) `FOR UPDATE` → cek PO → delete | — |
| Feasibility / Vendor Quotation (10E) | ya | inquiries(X) `FOR UPDATE` → vendors (select/insert) → insert VQ | vendor bernama sama untuk Inquiry berbeda tidak diserialkan |
| Approval customer + buat PO customer (10B) | ya | quotations(Q) `FOR UPDATE` → update Q → [file] → insert PO | E1 |
| Buat Job Sheet (10D) | ya | purchase_orders(P) `FOR UPDATE` → job_sheets(nomor) `FOR UPDATE` → insert | — |
| Edit Job Sheet | tidak | tanpa lock; cek status dari model basi | potensi (pola E4) |
| Hapus Job Sheet (8B) | ya | job_sheets(J) `FOR UPDATE` → cek PO Vendor/DO/Invoice → delete | — |
| Transisi PPC | ya | job_sheets(J) `FOR UPDATE` → update | — |
| PO Vendor store / transisi Logistik | ya | job_sheets(J) `FOR UPDATE` → insert/`FOR UPDATE` outbound_pos(O) → update J | konsisten J → O |
| Buat Delivery Order (8C) | ya | job_sheets(J) `FOR UPDATE` → delivery_orders(nomor) `FOR UPDATE` → insert | — |
| Buat Invoice | ya | job_sheets(J) `FOR UPDATE` → **users(customer) `UPDATE` alamat** → invoices(nomor) `FOR UPDATE` → insert | satu-satunya urutan hilir → hulu (lihat bawah) |
| Kuitansi / verifikasi DP / tolak | ya | invoices(I) `FOR UPDATE` → insert/update | — |
| Bayar invoice (customer) | tidak | tanpa lock; cek status basi → `UPDATE` | **E5** |
| Bayar vendor (Finance) | tidak | tanpa lock → `UPDATE payment_status` | idempoten |

**Deadlock:** tidak ditemukan siklus. Satu-satunya urutan terbalik (Invoice: `job_sheets → users`) hanya bisa membentuk siklus bila ada jalur yang memegang `users(C)` lalu menunggu `job_sheets`. Jalur yang memegang `users(C)` adalah R4 (hanya untuk akun tanpa Inquiry, jadi tanpa Job Sheet) dan pembuatan Inquiry (menunggu `inquiries`, yang pemegangnya tidak menunggu `job_sheets`). Yang ada hanyalah **rantai tunggu**: Invoice → pembuatan Inquiry → DPB yang mengunci Inquiry terakhir.

**Test deterministik tambahan yang disarankan:**
- Invoice vs pembuatan Inquiry customer yang sama (rantai tunggu, alamat).
- R2 menghapus Inquiry **terakhir** vs pembuatan Inquiry (nomor dipakai ulang / `0001`).
- Edit Job Sheet vs transisi PPC.
- Edit profil vs update alamat oleh Invoice (lost update).
- Regresi E4/E5 setelah diperbaiki.

## 8. Audit error database residual

| SQLSTATE | Jalur | Klasifikasi | Penanganan yang disarankan |
|---|---|---|---|
| 23505 | nomor PO customer (E1, terbukti); nomor PO Vendor dan edit nomor Quotation/Job Sheet (pola, belum diuji) | **bisnis**: pengguna perlu memilih nomor lain | tangkap hanya constraint field tersebut → error validasi field |
| 23505 | nomor hasil generator RFQ/Q (terbukti), JS/DO/Inv (pola) | teknis–dapat dicegah | serialisasi alokasi / retry terbatas pada savepoint; bukan catch-all |
| 23505 | unique 5B (invoice per Job Sheet, kuitansi per invoice); kelak unique 11G | teknis (dicegah lock induk) | biarkan terlihat |
| 23503 | jalur pembuatan sudah dikendalikan (10B–10F); PO Vendor memvalidasi `vendor_id` sebelum transaksi, dan tidak ada endpoint hapus vendor | teknis | biarkan terlihat |
| 23001 | endpoint hapus memeriksa anak di bawah lock; hanya SQL langsung | teknis | biarkan terlihat |
| 22003 | Quotation dikendalikan (6E.2); Invoice divalidasi `max`; **PO Vendor `amount` tanpa batas (E7, terbukti)**, juga `update` PO Vendor (pola) | bisnis-validasi | validasi `max:9999999999999.99` seperti Invoice (batas = kapasitas kolom, tidak mengubah aturan) |
| 40P01 | tidak teramati di harness mana pun termasuk 11A; tidak ada siklus | — | tidak menambah retry global tanpa bukti; bila muncul, retry seluruh transaksi |
| 40001 | tidak berlaku: aplikasi memakai READ COMMITTED, tanpa SERIALIZABLE/REPEATABLE READ | — | — |
| 55P03 | `lock_timeout` tidak diset untuk request web (hanya migration/harness); juga tanpa `statement_timeout` → request dapat menunggu tanpa batas di belakang transaksi yang memegang lock (termasuk penulisan file di dalam transaksi) | operasional | keputusan ops: `lock_timeout` per request dengan pesan terkontrol |

Disk `public` memakai `'throw' => false`. Kegagalan `store()` mengembalikan `false` dan tidak diperiksa di controller (potensi path tidak valid tersimpan; belum diuji).

## 9. Matriks risiko

**Terbukti (direproduksi di 11A atau sebelumnya):**

| ID | Temuan | Lokasi | Bukti | Dampak | Kemungkinan | Risiko | Solusi | Migration | Ubah aturan | Persetujuan | Checkpoint |
|---|---|---|---|---|---|---|---|---|---|---|---|
| R1 | Invoice lunas tertimpa `pending_verification`; bukti terverifikasi tak dirujuk | `CustomerInvoiceController::pay` | E5 | tinggi: status Finance salah, invoice macet (kuitansi ada, tolak/verifikasi ditolak) | rendah–sedang (dua tab/kirim ulang saat verifikasi) | **TINGGI** | lock invoice + cek ulang status pada baris terkunci; hapus file lama setelah commit | tidak | tidak (menegakkan aturan yang ada) | ya (Finance) | 11B |
| R2 | Produk/total Quotation yang disetujui berubah setelah PO | `DpbQuotationController::update` | E4 | tinggi: harga berbeda dari yang disetujui; Invoice mengambil produk dari Quotation | rendah | **TINGGI** | lock Quotation + cek ulang status di transaksi (pola 10B/8B) | tidak | tidak | ya | 11B |
| R3 | Nomor PO customer sama → 500 + file yatim | `CustomerQuotationController::updateStatus` | E1 | sedang | rendah–sedang | **SEDANG** | `23505` constraint itu → validasi `po_number`; staged upload | tidak | tidak | ya | 11C |
| R4 | Nomor RFQ antar customer → 500 + lampiran yatim | `Inquiry::generateDocumentNumber` (+ Public RFQ) | E2a/E2b | sedang (customer melihat 500; kirim ulang berhasil) | sedang (awal tahun, jam sibuk) | **SEDANG–TINGGI** | serialisasi alokasi per prefix | opsional | tidak | ya | 11D |
| R5 | Nomor Quotation sama → 500 | `DpbQuotationController::store` | E3 | sedang | rendah | **SEDANG** | sama dengan R4 | opsional | tidak | ya | 11D |
| R6 | Job Sheet `execution_type` di luar inhouse/outhouse, tidak terlihat | `updateFeasibility` + `DpbJobSheetController::store` | E6 | tinggi (PO tidak diproduksi) | rendah | **SEDANG** | opsi B/C/D §5 | tidak | **ya** | ya | 11F |
| R7 | Nominal PO Vendor > kapasitas → 500 | `LogistikOutboundPoController::store`/`update` | E7 | rendah (tanpa data parsial) | rendah | **RENDAH** | validasi `max` kapasitas | tidak | tidak | ya | 11C |
| R8 | `run.php` gagal palsu di bawah beban | `tests/Concurrency/pgsql/run.php` | §6 | rendah (false failure) | sedang saat paralel | **RENDAH** | gate + `pg_blocking_pids` | tidak | tidak | tidak (test) | 11H |

**Potensi (belum terbukti; tidak boleh dianggap defect):**

| ID | Temuan | Dasar | Risiko | Checkpoint |
|---|---|---|---|---|
| P1 | Tanpa unique `quotations.inquiry_id` / `job_sheets.po_id` | duplikat terbukti di kode lama; kode kini mengunci induk; data 0 | RENDAH–SEDANG | 11G |
| P2 | Generator Job Sheet / DO / Invoice | pola sama dengan E3 | SEDANG | 11D |
| P3 | Nomor PO Vendor, edit nomor Quotation/Job Sheet | pola sama dengan E1 | RENDAH | 11C |
| P4 | `InquiryController::update` menghapus lampiran sebelum update DB | analisis kode | RENDAH–SEDANG | 11E |
| P5 | Public RFQ membuat akun & login di luar transaksi | analisis kode + mekanisme E2 | SEDANG | 11D/11E |
| P6 | Edit Job Sheet / DO / PO Vendor tanpa lock | pola E4 | RENDAH–SEDANG | 11B (perluasan) |
| P7 | Hapus RFQ/Quotation/Job Sheet terakhir → nomor dipakai ulang; konkuren → `0001` | analisis kode | RENDAH | 11D (test) |
| P8 | File tak dirujuk dari reject/R2; disk dev bercampur upload E2E | analisis kode + observasi read-only | RENDAH | 11E |
| P9 | Tanpa `lock_timeout`/`statement_timeout` untuk request web | konfigurasi | RENDAH | ops |
| P10 | Alamat customer: update Invoice vs edit profil (lost update) | analisis kode | RENDAH | 11B (opsional) |
| P11 | Nomor PO customer unik global lintas customer | aturan yang ada | keputusan bisnis | 11C |
| P12 | Vendor bernama sama dapat terduplikasi antar Inquiry | 10E | RENDAH | — |

## 10. Usulan checkpoint implementasi

Urutan berdasarkan risiko. Masing-masing satu checkpoint terpisah dengan persetujuan:

1. **11B — Stale-write hardening:** E4 (edit Quotation DPB), E5 (bayar invoice customer, termasuk urutan hapus file). Opsional P6/P10. Lock baris di transaksi, cek ulang guard pada baris terkunci, pesan yang sudah ada. Tanpa migration.
2. **11C — Error bisnis terkendali:** `23505` nomor PO customer (dan PO Vendor) → validasi field; staged upload/cleanup pada approval; batas kapasitas nominal PO Vendor (E7). Tanpa migration. Keputusan P11.
3. **11D — Alokasi nomor dokumen:** RFQ (termasuk Public RFQ), Quotation, Job Sheet, DO, Invoice. Opsi advisory lock per prefix (tanpa migration) atau counter (migration). Test deterministik E2/E3/P7 dan regresi nomor.
4. **11E — Side effect file:** inquiry store/update, Public RFQ, bayar invoice; inventaris file yatim report-only; isolasi disk E2E.
5. **11F — Keputusan feasibility:** pilih opsi B/C/D; implementasi setelah keputusan.
6. **11G — Unique `quotations.inquiry_id` & `job_sheets.po_id`:** desain, verifikasi terisolasi, dan runbook seperti 7B–7F; penerapan development terpisah.
7. **11H — Determinisme `run.php`:** test-only.

## 11. Evidence regresi

| Pemeriksaan | Hasil |
|---|---|
| `residual-audit.php` (E1–E7, DB sekali pakai, 11 FK RESTRICT) | 7/7 risiko direproduksi; 0 orphan FK; tanpa deadlock; cleanup 0 baris |
| `harness-timing-audit.php` (idle, 8 hog, 24 hog, urutan dibalik) | lihat §6 |
| Laravel (SQLite in-memory) | 437/437, 3.597 asersi |
| Verifier development read-only | 16/16, dijalankan di awal dan akhir |

Tidak dijalankan ulang karena tidak ada perubahan kode aplikasi: build, Playwright, dan suite PostgreSQL 8B–10F. Hasil terakhir ada di `10f-regression.json`.

## 12. Verifikasi development

`php tests/Preflight/upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, 38 index identik, tanpa orphan, data 19 tabel identik dengan snapshot. Evidence `dev-upstream-restrict-postverify.json` tidak berubah.

Query tambahan berjalan di transaksi `READ ONLY`, yaitu jumlah baris, duplikat, constraint/index, dan trigger. Selain itu ada listing file di `storage/app/public`. Tidak ada request tulis, migration, atau rollback.

## 13. Status production

Tidak diakses. Tidak ada push atau deploy.

## 14. Commit lokal

Lihat `git log`: commit "docs: record 11A residual integrity and concurrency audit" (basis `a46f2fc`).
