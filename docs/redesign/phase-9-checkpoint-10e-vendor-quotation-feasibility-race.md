# Fase 9 / Checkpoint 10E: feasibility Inquiry dan Vendor Quotation

`DpbInquiryController::updateFeasibility` sekarang mengunci Inquiry sebelum validasi yang bergantung pada data Inquiry. Perubahan feasibility, pembuatan vendor bila perlu, dan pembuatan permintaan penawaran vendor berada dalam satu transaksi. Tidak ada perubahan schema, route, model, atau endpoint lain.

## Perilaku yang dipertahankan

- `PATCH /dpb/inquiries/{inquiry}/feasibility`: middleware `auth` dan `role:staff_dpb`. Ketua DPB tetap hanya dapat membaca. Tidak ada aturan kepemilikan atau pembatasan status **asal** di endpoint lama.
- Status **tujuan** tetap `feasible_inhouse`, `feasible_outhouse`, atau `rejected`. `sifat_pesanan` wajib. Aturan `jenis_pesanan`, `dasar_pesanan`, gambar kerja dan contoh barang tetap bergantung pada jenis permintaan. `Konsultasi` dan `Pelatihan` dikecualikan seperti sebelumnya.
- Untuk outhouse, `vendor_id` pada payload adalah **nama**, bukan ID numerik. `Vendor::firstOrCreate` memakai nama; `VendorQuotation::firstOrCreate` memakai **pasangan** `(inquiry_id, vendor_id)`. Memilih vendor yang sama tidak mereset nominal, status, atau dokumen penawarannya. Memilih vendor lain boleh menambah penawaran kedua. Penilaian ulang ke inhouse/rejected tidak menghapus penawaran lama.
- Sukses tetap `302` ke `dpb.inquiries.index`, flash `status`: `Status kelayakan Inquiry berhasil diperbarui.` Inquiry hilang **sebelum** binding tetap `404`; hilang **setelah** binding sekarang `302` ke indeks yang sama, flash `error`: `Inquiry sudah tidak tersedia.`

## Akar masalah dan batas transaksi

Kode lama memilih aturan berdasarkan `request_type` dari model binding, lalu memanggil `update`, `Vendor::firstOrCreate`, dan `VendorQuotation::firstOrCreate` tanpa transaksi bersama. Jika R2 menghapus induk lebih dahulu, update pada ID lama tidak menyelamatkan baris, dan insert anak ditolak FK (`23503`, HTTP 500). Jika insert gagal karena sebab lain, perubahan sebelumnya sudah dapat tersimpan. Ketiga operasi mewujudkan **satu** keputusan outhouse; tidak ditemukan tahap independen seperti pengiriman notifikasi atau pemrosesan file.

Sekarang model binding hanya memberi kunci. Di `DB::transaction`, `Inquiry::whereKey(...)->lockForUpdate()->first()` menghasilkan baris terkini atau `null`. Hanya baris terkunci dipakai untuk validasi, update, serta kunci induk penawaran. Jika hilang, transaksi berakhir tanpa menulis; jika validasi atau SQL gagal, exception keluar melalui mekanisme Laravel dan transaksi dibatalkan. Tidak ada `catch` baru. Respons sukses hanya dibuat setelah transaksi selesai.

R2 dan pembuatan Quotation DPB (10C) juga mengunci Inquiry **lebih dahulu**. R2 yang menunggu menilai **ulang** status dan relasi setelah commit. Mengantre dengan 10C tidak menambahkan aturan kelayakan baru pada Quotation DPB; jalur itu tidak diubah.

## Bukti feature dan atomisitas

`tests/Feature/DpbInquiryFeasibilityRaceTest.php`: **9/9, 70 asersi**, melalui route HTTP pada SQLite in-memory. Mencakup penawaran normal/berulang/lintas vendor, penilaian ulang, 404 sebelum binding, 302 setelah binding, validasi berdasarkan `request_type` terbaru, kedua jenis khusus, status tujuan dan kolom kondisional yang tidak valid, serta role/tamu. Asersi memeriksa data tersimpan.

Untuk menguji kegagalan di tengah proses, callback `VendorQuotation::creating` terlebih dahulu mengamati Inquiry sudah berubah dan vendor baru sudah ada **di dalam** transaksi. Callback membuat FK vendor `null`; insert sebenarnya ditolak `NOT NULL` (SQLite `23000`). `QueryException` asli tetap terlihat. Sesudahnya seluruh baris Inquiry identik dengan snapshot awal, vendor baru tidak ada, dan jumlah Vendor Quotation nol.

Kontrol negatif: tiga test kunci juga dijalankan dengan **hanya** kelas controller dari `c610421`, tanpa menukar file working tree. Ketiganya gagal pada kode lama: stale parent menghasilkan 500/FK violation; perubahan jenis Inquiry setelah binding melewati validasi wajib; kegagalan insert meninggalkan status `feasible_outhouse` dan kolom pesanan berubah.

## Bukti konkurensi PostgreSQL

`tests/Concurrency/pgsql/feasibility-race.php` dan `feasibility-worker.php` menjalankan dua HTTP kernel terautentikasi pada koneksi terpisah. Worker khusus diperlukan untuk mengamati status saat binding dan saat pembacaan terkunci, serta menahan **transaksi controller sebenarnya**. Gate advisory menjeda worker pertama setelah parent terbaca di dalam transaksi; koordinator baru membuka gate setelah `pg_stat_activity` dan `pg_blocking_pids` membuktikan bahwa query `SELECT ... FROM inquiries ... FOR UPDATE` worker kedua **diblokir oleh PID worker pertama**. Jeda polling bukan bukti lock.

Kelima kasus berawal dari `rejected`. Kedua request sama-sama terikat ke status awal; kolom "dibaca kedua" adalah nilai setelah permintaan kedua memperoleh lock. Semua respons di tabel adalah `302` ke `/dpb/inquiries`; flash lengkap, PID, query tunggu, SQLSTATE, dan keadaan akhir ada di `evidence/phase-9/pgsql-feasibility-race.json`.

| Urutan request | Dibaca kedua | Respons | Feasibility akhir | Penawaran akhir |
|---|---|---|---|---|
| A: outhouse A, lalu hapus R2 | `feasible_outhouse` | sukses; hapus ditolak oleh guard R2 | `feasible_outhouse` | 1 (A) |
| B: hapus R2, lalu outhouse A | tidak ada baris | hapus sukses; `Inquiry sudah tidak tersedia.` | Inquiry terhapus | 0 |
| C1: dua outhouse, vendor sama | `feasible_outhouse` | keduanya sukses | `feasible_outhouse` | 1 (A) |
| C2: dua outhouse, vendor berbeda | `feasible_outhouse` | keduanya sukses | `feasible_outhouse` | 2 (A dan B) |
| C3: outhouse A, lalu nilai ulang ke `rejected` | `feasible_outhouse` | keduanya sukses | `rejected`, sifat `Biasa` | 1 (A), riwayat tetap |

C3 membedakan update serial dari lost update: permintaan kedua mengirim nilai yang **sama dengan snapshot binding lama**, tetapi **berbeda dari commit pertama** (`feasible_outhouse`, `Segera`). Nilai kedua benar-benar tersimpan. Ini bukan optimistic locking yang menolak form lama: kedua penilaian sah dan hasil mengikuti urutan lock. Hasil 5/5; tidak ada deadlock, SQLSTATE error, HTTP 500, atau penawaran yatim. Fixture milik harness dibersihkan.

## Regresi dan isolasi

Pengujian PostgreSQL memakai instance PostgreSQL 18.7 privat lewat Unix socket, dengan nama database `production_management_test`. Sumbernya dump **schema test**, bukan development. Untuk harness 10E, definisi FK di salinan kosong memakai aksi 7C/8E/9B (11 `RESTRICT` tervalidasi) sejak pembuatan; harness ini tidak memanggil migrator. Jalankan `php tests/Concurrency/pgsql/feasibility-race.php` pada target test dengan prasyarat tersebut.

Suite lama memakai salinan test sekali pakai yang berbeda. Suite 10B/10C/10D/9B secara internal menguji apply/rollback; operasi internal itu hanya terjadi di salinan tersebut. Tidak ada perintah migrasi atau rollback terhadap database test persisten, development, atau production. E2E memakai `e2e.sqlite` baru di salinan aplikasi; baseline cetak tidak diperbarui.

| Suite | Hasil |
|---|---|
| Laravel penuh | 430/430, 3.512 asersi |
| PostgreSQL concurrency | 21/21 saat berjalan sendiri; lihat catatan timing |
| PostgreSQL precision / integration | 48/48 dan 16/16 |
| Delete 8B / DO 8C | 19/19 dan 10/10 |
| Approval 10B / Quotation 10C / Job Sheet 10D | masing-masing 8/8 |
| Upstream RESTRICT 9A | 29/29, termasuk rangkaian pengujian pada konfigurasi RESTRICT |
| Migration verification 9B | 36/36; 3B menunggu lalu menerima pesan missing, tanpa orphan |
| `npm run build` | lulus |
| Playwright smoke / print / quality | 55/55, 5/5, 431/431 (491/491); desktop/mobile visual tidak dijalankan |

Regresi concurrency lama sempat **19/21** ketika berjalan bersamaan dengan Playwright. Pada dua kasus berbasis offset waktu (timeout kuitansi, tunggu Logistik), worker kedua ternyata lebih dahulu berhasil, bukan menunggu worker pertama sebagaimana disyaratkan test. Tanpa perubahan kode, sesudah Playwright selesai suite lulus **21/21** dan juga lulus di dalam 9A. Harness 10E tidak memakai offset tersebut. Ringkasan run awal, run ulang, dan hasil 9B ada di `evidence/phase-9/10e-regression.json`; evidence historis tidak ditimpa.

## Development, risiko residual, dan batas akhir

Hanya `php tests/Preflight/upstream-restrict-dev-verify.php` dijalankan terhadap `production_management`: **16/16**. Ada 32 migration, nol pending, 11 FK `RESTRICT`, 38 indeks sesuai snapshot, nol orphan; data 19 tabel bisnis/non-migration identik dengan snapshot acuan. Tidak ada request tulis atau perubahan schema/data development. Production tidak diakses; tidak ada push atau deploy.

Lock berlaku **per Inquiry** dan untuk jalur yang mengikuti protokol ini. Tidak ada unique gabungan pada penawaran vendor; direct SQL atau penulis lain tanpa lock tetap bisa membuat pasangan ganda. Nama vendor juga tidak unik di DB: dua Inquiry berbeda yang secara bersamaan memakai nama vendor baru tidak dilindungi oleh lock Inquiry yang sama. Tidak ada deduplikasi data historis atau constraint baru.

**Satu defect tersisa:** `InquiryController::store` (9B/1B) masih dapat gagal `23503`/500 jika akun customer dihapus lebih dahulu. Teramati lagi pada regresi 9B; endpoint itu tidak diubah.

Commit implementasi, test dan evidence lokal: `eff4137` (basis `c610421`). Checkpoint berhenti di 10E.
