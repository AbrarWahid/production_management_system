# Fase 9 / Checkpoint 10F: pembuatan Inquiry saat akun customer dihapus

**Hasil:** jika akun dihapus setelah autentikasi, `InquiryController::store` tidak menyimpan Inquiry maupun lampiran. Request mengakhiri sesi lama dan kembali ke login dengan `Akun sudah tidak tersedia.`, bukan HTTP 500. Customer yang masih ada tetap dapat membuat lebih dari satu Inquiry. Lima race penghapusan induk yang dicatat 9B kini memberikan respons terkontrol.

## Audit dan perubahan

`POST /inquiries` tetap menggunakan middleware `web`, `auth`, dan `role:customer`. Guard `web` menggunakan session dan Eloquent user provider, bukan token Sanctum. Driver sesi development adalah `database`. Guard mengambil user dari ID dalam sesi dan menyimpan model dalam memori selama request. Karena itu `$request->user()` dapat tetap mengembalikan user yang sudah dihapus sejak autentikasi.

Sebelumnya upload ke disk `public` dilakukan sebelum transaksi. Di dalam transaksi, `$request->user()->inquiries()->create(...)` mengisi `customer_id` dari model yang sudah basi; transaksi yang membungkus insert saja tidak melindungi parent. Bukti sebelum 10F: 9B/1B pada `e9ba6dc` mendapat `QueryException 23503` (HTTP 500). Feature test baru untuk penghapusan setelah autentikasi juga gagal dengan HTTP 500/FK violation ketika hanya controller lama yang dimuat di SQLite.

Kini request yang valid mengambil **ID** autentikasi sebelum transaksi. Di dalam transaksi, controller membaca kembali `User` dengan `whereKey(...)->lockForUpdate()->first()`. Hanya hasil `null` yang menandai akun hilang. Bila role pada baris terkunci tidak lagi `customer`, berlaku penolakan 403, bukan logout. Jika masih customer, barulah lampiran disimpan dan Inquiry dibuat melalui relasi **baris terkunci**. `customer_id` dari klien tidak dipakai. Lock dilepas setelah transaksi selesai.

Tidak ada perubahan pada validasi (`request_type`, `details`, tipe/MIME dan maksimum 10 MiB lampiran), derivasi deskripsi (`nama_barang` atau `pemesan`), folder `inquiries` di disk `public`, penomoran model, atau status awal `pending`. Respons sukses tetap `302 /inquiries`, `Inquiry berhasil dibuat.` Tidak ada exception database yang ditangkap atau diubah menjadi logout.

## Mengapa bukan shared lock?

Di PostgreSQL, `FOR SHARE` **dan** `FOR UPDATE` sama-sama melindungi parent dari R4, yang mengambil `FOR UPDATE` pada `users` sebelum memeriksa `inquiries()->exists()` dan menghapus akun. Perbedaannya adalah dua pembuat Inquiry untuk customer yang sama dapat memegang `FOR SHARE` bersamaan.

Generator lama memilih RFQ terakhir untuk tahun berjalan lalu menaikkan nomornya. Tidak ada baris nomor berikut yang dapat dikunci, terutama jika belum ada RFQ tahun tersebut. Pada **kontrol negatif terisolasi**, hanya `lockForUpdate()` customer diganti `sharedLock()`. Worker pertama ditahan setelah membaca RFQ terakhir; worker kedua selesai sebelum gate dibuka. Worker kedua sukses (302), tetapi insert pertama gagal `23505` (500); hanya satu Inquiry tersimpan. Bukti: `evidence/phase-9/pgsql-customer-inquiry-shared-control.json`.

Karena itu dipilih `FOR UPDATE` **per customer**, sebelum penomoran. Dengan PostgreSQL `READ COMMITTED`, request kedua baru memulai query nomor setelah transaksi pertama commit dan dapat melihat nomor barunya. Ini mengurutkan pembuatan, bukan membatasi satu Inquiry per customer. Tidak ada lock global, perubahan algoritma nomor, retry umum, atau constraint baru.

## Sesi ketika akun hilang

- Akun hilang **sebelum** guard memuatnya: middleware menangani sebagai guest seperti biasa. Tidak ada pesan khusus dari controller.
- Akun hilang **setelah** autentikasi: setelah transaksi mengembalikan `false`, `Auth::guard('web')->logoutCurrentDevice()` menghapus autentikasi perangkat ini tanpa mencoba merotasi remember-token di baris user yang sudah hilang. Lalu `invalidate()` menghapus data dan ID sesi lama, `regenerateToken()` membuat token CSRF baru, dan redirect ke `login` menulis flash `status` di sesi baru. Halaman `Auth/Login` memang menampilkan prop `status`; tidak diperlukan perubahan UI.
- Sukses, validasi biasa, 403, dan error database lain tidak masuk cabang logout. Tidak ada manipulasi guard/session di dalam transaksi `store`. Login, logout normal, registrasi, public RFQ, dan penghapusan profil R4 tidak diubah.

## Pengujian perilaku

`tests/Feature/CustomerInquiryCreationRaceTest.php`: **7/7, 85 asersi**. Request HTTP memeriksa ownership meski payload menyebut customer lain, dua nomor berbeda, nilai tersimpan, upload normal, guest, staf non-customer, sesi yang akunnya hilang sebelum autentikasi, serta role yang berubah setelah autentikasi. Validasi tipe/panjang, array dan batas upload tidak menulis Inquiry atau memutus sesi. Kegagalan insert `NOT NULL` sengaja dipicu: `QueryException` asli keluar dan autentikasi tetap ada.

Pada kasus stale, penghapusan dilakukan setelah event `Authenticated`. Test memeriksa nol Inquiry dan file, key autentikasi dan penanda sesi lama hilang, ID serta CSRF berubah, lalu GET `/login` memakai sesi baru menampilkan `Auth/Login` sebagai guest dengan pesan yang tepat (HTTP 200, tanpa loop). Event logout terjadi pada kedalaman transaksi awal test, bukan di dalam transaksi pembuatan.

## Konkurensi PostgreSQL

Harness `tests/Concurrency/pgsql/customer-inquiry-race.php` dan `customer-inquiry-worker.php` memakai dua proses, HTTP kernel sebenarnya, login dengan password fixture, cookie hasil login, dan dua sesi **database** terpisah. Guard direset setelah login agar autentikasi pada request berikutnya berasal dari sesi tersimpan. Tidak ada session ID, cookie, atau token mentah dalam evidence.

Worker pertama ditahan dengan advisory gate **di dalam** transaksi endpoint: setelah query nomor RFQ untuk creation, atau setelah `FOR UPDATE` pada user untuk R4. Sebelum gate dibuka, koordinator melihat worker kedua menunggu query `users ... FOR UPDATE` dan memverifikasi PID pemblokir adalah worker pertama menggunakan `pg_stat_activity` serta `pg_blocking_pids`. Tidak ada asumsi bahwa jeda waktu membuktikan lock.

| Urutan | Respons HTTP / flash | Kondisi akhir |
|---|---|---|
| A: creation, lalu R4 | `302 /inquiries` sukses; `302 /profile` dengan error `account` R4 | Akun + 1 Inquiry; kedua sesi tetap valid, ID dan CSRF tidak berubah |
| B: R4, lalu creation | Delete sah kembali ke root; creation `302 /login`, `Akun sudah tidak tersedia.` | Akun hilang, 0 Inquiry; sesi lama kedua request tidak ada di tabel sesi, sesi baru guest dan CSRF baru |
| C: dua creation, satu customer | Keduanya `302 /inquiries`, `Inquiry berhasil dibuat.` | Akun + **2 Inquiry dengan nomor berbeda**; kedua sesi tetap valid |

**3/3 lulus**, tanpa deadlock, SQLSTATE error, HTTP 500, atau orphan pada kode final. `evidence/phase-9/pgsql-customer-inquiry-race.json` memuat SQL yang menunggu, PID blocker, flash, status sesi tersimpan, dan row count. Worker lama `create-worker.php` hanya disesuaikan pelaporannya: redirect login saat guard guest dengan flash `status` bukan sukses pembuatan Inquiry.

## Regresi dan lingkungan

PostgreSQL 18.7: dua instance privat via Unix socket, masing-masing bernama `production_management_test`; hanya schema test yang disalin, bukan data development. Harness fokus 10E/10F dijalankan dengan efek FK 7C/8E/9B aktif (11 `RESTRICT` tervalidasi); tidak menjalankan migrator. Untuk menjalankan ulang: `php tests/Concurrency/pgsql/customer-inquiry-race.php` pada database test terisolasi dengan prasyarat FK tersebut.

Suite historis yang menguji apply/rollback menjalankan operasi internalnya hanya pada **salinan sekali pakai** yang terpisah. Tidak ada perintah migration atau rollback pada database test persisten, development, atau production. Laravel memakai SQLite in-memory. Playwright memakai `e2e.sqlite` baru dalam salinan aplikasi. Suite PostgreSQL lama yang bergantung pada timing dijalankan **sebelum** Playwright, bukan bersamaan.

| Suite | Hasil |
|---|---|
| Laravel penuh | 437/437; 3.597 asersi |
| PostgreSQL concurrency / precision / integration | 21/21, 48/48, 16/16 |
| Delete 8B / DO 8C | 19/19, 10/10 |
| Approval 10B / Quotation 10C / Job Sheet 10D / Feasibility 10E | 8/8, 8/8, 8/8, 5/5 |
| Upstream RESTRICT 9A / migration verification 9B | 29/29, 36/36 |
| Build | `npm run build` lulus |
| Playwright smoke / print / quality | 55/55, 5/5, 431/431 (491/491); termasuk smoke autentikasi dan customer Inquiry |

Ringkasan keluaran suite dan kelima hasil delete-first ada di `evidence/phase-9/10f-regression.json`. Proyek visual desktop/mobile dan mutation tidak dijalankan; tidak ada perubahan UI atau baseline.

## Status lima defect 9B

Regresi 9B terbaru: kelima worker delete-first menunggu lock; daftar `http_500_defects` **kosong**, bukan hanya jumlah asersi harness yang lulus.

| Kasus | Endpoint pembuat | Bila parent terhapus |
|---|---|---|
| 1B / 10F | Customer membuat Inquiry | logout perangkat ini; `Akun sudah tidak tersedia.` |
| 2B / 10C | DPB membuat Quotation | `Inquiry sudah tidak tersedia.` |
| 3B / 10E | DPB memperbarui feasibility / membuat Vendor Quotation | `Inquiry sudah tidak tersedia.` |
| 4B / 10B | Customer menyetujui Quotation | `Penawaran sudah tidak tersedia.` |
| 5B / 10D | DPB meregistrasi Job Sheet | `Purchase Order sudah tidak tersedia.` |

## Development, risiko residual, dan status akhir

Hanya `php tests/Preflight/upstream-restrict-dev-verify.php` dijalankan ke `production_management`: **16/16**, 32 migration dan nol pending, 11 FK `RESTRICT`, nol orphan, data 19 tabel non-migration identik dengan snapshot. Tidak ada request tulis, migration, atau rollback di development.

- Lock ini bukan pengalokasi nomor RFQ global. Customer **berbeda**, public RFQ, atau penulis lain masih mungkin bersaing pada nomor yang sama. Error unik yang tidak terkait tidak disembunyikan; jalur lain tidak diubah.
- File pada disk `public` bukan bagian dari transaksi SQL. Akun yang hilang tidak meninggalkan file; bila penyimpanan file berhasil tetapi insert/commit kemudian gagal karena sebab lain, file bisa tertinggal seperti sebelumnya. Lock customer dipegang selama penyimpanan lampiran.

Commit lokal implementasi, test, dan bukti race: `7cfb51c` (basis `e9ba6dc`). Production tidak diakses. Tidak ada push atau deploy; pekerjaan berhenti di 10F.
