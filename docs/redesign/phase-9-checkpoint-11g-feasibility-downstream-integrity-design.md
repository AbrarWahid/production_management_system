# Fase 9 · Checkpoint 11G — Audit Feasibility & Integritas Dokumen Hilir (E6) — AUDIT + DESAIN

Tidak ada controller, model, route, migration, schema, workflow, template cetak, atau data development yang diubah. Tambahan checkpoint ini hanya harness karakterisasi, query read-only, evidence, dan dokumen ini:

- `tests/Concurrency/pgsql/feasibility-downstream-audit.php`
- `tests/Preflight/feasibility-integrity-readonly.sql`
- `evidence/phase-9/pgsql-feasibility-downstream-audit.json`
- `evidence/phase-9/feasibility-integrity-readonly.json`

Eksperimen tulis hanya di PostgreSQL 18.7 sekali pakai, dengan schema test dan 11 FK `RESTRICT`.

## 1. Executive summary

Feasibility Inquiry saat ini dapat diubah **kapan saja** oleh staf DPB: setelah Quotation, setelah PO customer, bahkan setelah Job Sheet selesai. Tidak ada guard di backend maupun UI. Nilai feasibility hanya **disalin sekali** ke `job_sheets.execution_type` saat Job Sheet diregistrasi (`str_replace('feasible_', '', …)`).

Akibatnya (semua dibuktikan lewat request HTTP sungguhan):

- **E6:** Inquiry ber-PO diubah menjadi `rejected` → Job Sheet terbit dengan `execution_type = 'rejected'`. Job Sheet itu tidak masuk antrean PPC (`inhouse`) maupun Logistik (`outhouse`). PPC menolaknya dengan pesan "Job Sheet outhouse dikelola…" (menyesatkan), dan Logistik menolak PO Vendor. Satu-satunya jalan keluar yang ada: DPB menghapus Job Sheet pending (guard 8B mengizinkan), lalu memperbaiki feasibility.
- **Quotation pending:** feasibility diubah ke `rejected`, tetapi customer **tetap dapat menyetujui** sehingga PO terbit untuk Inquiry yang ditolak.
- **Setelah Job Sheet ada:** perubahan feasibility tidak memengaruhi Job Sheet. Status Inquiry dan dokumen hilir menjadi tidak selaras: `rejected` padahal produksi berjalan/selesai, atau `outhouse` + Vendor Quotation baru padahal Job Sheet `inhouse`.
- **Konkurensi:** perubahan feasibility hanya terserialisasi dengan pembuatan Quotation DPB (lock Inquiry yang sama). Approval customer, pembuatan Job Sheet, transisi PPC, dan PO Vendor **tidak menunggu**. Pembuatan Quotation yang menunggu pun tetap membuat Quotation untuk Inquiry yang baru saja `rejected`, karena tidak ada pemeriksaan feasibility.
- **Data historis:** development dan basis E2E memiliki **0** kombinasi tidak konsisten (10 pemeriksaan). Produksi belum diperiksa.

**Rekomendasi:** desain berlapis tanpa migration.

1. Feasibility **dibekukan setelah Quotation ada** (Opsi A), dengan lock Inquiry yang sudah ada. Jalur koreksi existing tetap tersedia: hapus Quotation pending/ditolak (8B), lalu nilai ulang.
2. **Guard pembuatan Quotation**: Inquiry terkunci harus `feasible_*`, menyamakan backend dengan antrean UI.
3. **Guard pembuatan Job Sheet** (Opsi C): `execution_type` turunan harus `inhouse`/`outhouse`.

Ketiganya memerlukan persetujuan bisnis (§11).

## 2. Root cause E6

1. `DpbInquiryController::updateFeasibility` mengunci Inquiry (10E) tetapi **tidak memeriksa status asal maupun dokumen hilir**.
2. `DpbQuotationController::store` dan `CustomerQuotationController::updateStatus` tidak memeriksa feasibility.
3. `DpbJobSheetController::store` menurunkan `execution_type` secara mekanis dari feasibility tanpa memvalidasi hasilnya.
4. PPC dan Logistik memfilter tepat `inhouse`/`outhouse`.

Nilai `rejected`/`pending` di `execution_type` **bukan nilai sah**: tidak ada antrean, transisi, atau label yang menanganinya. UI DPB/Logistik bahkan menampilkannya sebagai "outhouse" karena pola `=== 'inhouse' ? 'inhouse' : 'outhouse'`. Itu artefak pemetaan dari field yang tidak dimaksudkan untuk keadaan tersebut.

## 3. State machine feasibility (aktual)

**Nilai:** `pending` (default saat Inquiry dibuat, customer/public), `feasible_inhouse`, `feasible_outhouse`, `rejected`.

**Siapa dan lewat mana:** hanya `role:staff_dpb` melalui `PATCH /dpb/inquiries/{id}/feasibility`. Validasi `in:feasible_inhouse,feasible_outhouse,rejected`; outhouse wajib nama vendor.

**Transisi:** setiap status → setiap status tujuan di atas, termasuk dari `rejected` kembali ke feasible dan antar-feasible, **tanpa syarat**. Status `pending` tidak dapat dipilih kembali.

**Efek samping:** tujuan `feasible_outhouse` → `Vendor::firstOrCreate` + `VendorQuotation::firstOrCreate` per pasangan (10E). Vendor Quotation lama tidak dihapus saat berpindah status.

**UI:** halaman Show menampilkan form keputusan untuk staf **tanpa memandang status/dokumen**. Jenis khusus (Konsultasi/Pelatihan) disimpan sebagai `feasible_inhouse`. Ketua DPB read-only.

**Pemakai lain status ini:**
- Edit/update Inquiry customer hanya saat `pending`.
- Hapus Inquiry (R2) hanya `pending`/`rejected` tanpa Quotation/VQ.
- Antrean Quotation DPB hanya `feasible_*` tanpa Quotation.

## 4. Matriks dependensi hilir

Bukti: `pgsql-feasibility-downstream-audit.json` → `stages`.

| Tahap | Feasibility dapat diubah? | Dampak (terbukti) | Dokumen tidak selaras | Antrean kehilangan data | Guard existing | Risiko race |
|---|---|---|---|---|---|---|
| A — belum ada Quotation | ya (302) | sah: keputusan awal/ulang | — | — | R2 untuk hapus; tidak ada untuk feasibility | vs Quotation DPB: terserialisasi (lock Inquiry), tetapi Quotation tetap dibuat untuk `rejected` |
| B — Quotation pending | ya | customer tetap menyetujui → PO untuk Inquiry `rejected` | Quotation/PO vs Inquiry `rejected` | PO tidak dapat Job Sheet valid | tidak ada | approval tidak menunggu feasibility |
| C/D — disetujui + PO (approval membuat PO dalam transaksi yang sama, jadi C≡D) | ya | Job Sheet terbit `execution_type = rejected` | Job Sheet tak valid | **ya**: tidak di PPC/Logistik; PPC & PO Vendor menolak | hapus Job Sheet pending (8B) sebagai pemulihan | pembuatan Job Sheet tidak menunggu feasibility |
| E — Job Sheet pending | ya; ke `outhouse` membuat VQ baru | Job Sheet tetap `inhouse`, PPC tetap memprosesnya | Inquiry `outhouse` + VQ vs Job Sheet `inhouse` | — | tidak ada | PPC tidak menunggu |
| F — sedang dikerjakan PPC | ya | Job Sheet tidak berubah | Inquiry `rejected` vs produksi berjalan | — | tidak ada | — |
| G — selesai | ya | Job Sheet/DO/Invoice tidak berubah | Inquiry `rejected` vs dokumen selesai (tampil "Ditolak" ke customer) | — | tidak ada | — |

## 5. Audit `execution_type` Job Sheet

- **Sumber:** satu-satunya penulis adalah `DpbJobSheetController::store` → `str_replace('feasible_', '', $inquiry->feasibility_status)`. Default kolom `inhouse` (string, tanpa CHECK).
- **Tidak diperbarui** saat feasibility berubah. `update()` Job Sheet tidak menyentuhnya.
- **Nilai yang ditangani aplikasi:** `inhouse` (PPC: index, transisi, dashboard), `outhouse` (Logistik: antrean PO Vendor, store, transisi, dashboard). DO dan Invoice tidak memfilter `execution_type`.
- **`rejected`/`pending`** dihasilkan tanpa validasi. Job Sheet tidak dapat maju karena PPC menolak bila bukan `inhouse` dan PO Vendor menolak bila bukan `outhouse`, sehingga tidak pernah `completed` → tidak ada DO → tidak ada Invoice.

## 6. Visibilitas PPC & Logistik

| Antrean | Filter | Job Sheet `rejected` |
|---|---|---|
| PPC Kanban & dashboard | `execution_type = 'inhouse'` | tidak tampil; `updateStatus` → "Job Sheet outhouse dikelola melalui PO Vendor…" (salah konteks) |
| Logistik PO Vendor & dashboard | `execution_type = 'outhouse'` | tidak tampil; store → "PO Vendor hanya dapat diterbitkan untuk Job Sheet outhouse." |
| Logistik DO | `status = 'completed'` | tidak pernah sampai |
| DPB daftar Job Sheet | semua | tampil dengan label "outhouse" (pola label biner) |

## 7. Risiko konkurensi

Bukti: `concurrency` di evidence. Perubahan feasibility dijeda **sambil memegang lock Inquiry**.

| Pasangan | Menunggu? | Hasil |
|---|---|---|
| Feasibility → `rejected` vs Quotation DPB | **ya** (`inquiries … for update`) | setelah feasibility commit, Quotation **tetap dibuat** untuk Inquiry `rejected` |
| vs approval customer | tidak (lock Quotation) | PO terbit; Inquiry `rejected` |
| vs pembuatan Job Sheet | tidak (lock PO; Inquiry dibaca tanpa lock) | Job Sheet `inhouse` dari pembacaan lama; Inquiry `rejected` |
| vs transisi PPC | tidak (lock Job Sheet) | `in_progress`; Inquiry `rejected` |
| vs PO Vendor Logistik | tidak (lock Job Sheet) | PO Vendor terbit; Inquiry `rejected` |

Tanpa deadlock. **Desain lock untuk rekomendasi:**

```
updateFeasibility : inquiries(I) FOR UPDATE → quotations WHERE inquiry_id = I (exists) → [update I, vendor, VQ]
Quotation store   : inquiries(I) FOR UPDATE → cek feasible_* → … (10C/11F, tidak berubah urutannya)
Job Sheet store   : purchase_orders(P) FOR UPDATE → baca quotation → inquiries(I) [baca; opsional FOR SHARE] → cek inhouse/outhouse
```

Pembekuan setelah Quotation ada membuat feasibility **tidak dapat berubah** begitu dokumen hilir mana pun ada, karena Quotation adalah induk PO dan Job Sheet. Karena Quotation DPB dan feasibility mengunci baris Inquiry yang sama, tidak ada jendela di mana Quotation lahir setelah keputusan `rejected` tanpa melihatnya. Approval, Job Sheet, PPC, dan Logistik tidak perlu mengunci Inquiry: begitu Quotation ada, feasibility tetap.

`FOR SHARE` pada Inquiry di pembuatan Job Sheet hanya pertahanan terhadap perubahan SQL langsung. Urutan PO → Inquiry aman karena tidak ada jalur yang mengunci Inquiry lalu PO: R2 hanya menghapus Inquiry tanpa Quotation, dan feasibility/Quotation tidak menyentuh PO.

## 8. Audit data historis

Query portabel `tests/Preflight/feasibility-integrity-readonly.sql` (10 pemeriksaan) dijalankan di transaksi `READ ONLY`. Query ini diuji-diri pada PostgreSQL terisolasi dengan data tidak konsisten yang disengaja: Q1–Q5 mendeteksinya.

| Pemeriksaan | Development | E2E SQLite (query_only) |
|---|---|---|
| Q1 Inquiry `rejected` ber-Quotation · Q2 ber-PO · Q3 tidak feasible ber-Quotation | 0 · 0 · 0 | 0 · 0 · 0 |
| Q4 Job Sheet `execution_type` di luar inhouse/outhouse (tidak di antrean mana pun) | 0 | 0 |
| Q5 `execution_type` ≠ feasibility saat ini | 0 | 0 |
| Q6 PO tanpa Job Sheet dengan Inquiry tidak feasible | 0 | 0 |
| Q7 VQ pada Inquiry bukan outhouse (**histori sah**, 10E) | 0 | 0 |
| Q8 PO Vendor pada Job Sheet bukan outhouse · Q9 Job Sheet berjalan/selesai untuk Inquiry `rejected` · Q10 nilai feasibility asing | 0 · 0 · 0 | 0 · 0 · 0 |

Development: 0 Inquiry, 0 Quotation, 0 PO, 0 Job Sheet. E2E: 18 Inquiry (12 inhouse, 3 outhouse, 2 pending, 1 rejected), tanpa pelanggaran.

**Klasifikasi untuk produksi:**
- **Pelanggaran aturan:** Q1–Q6, Q8, Q9.
- **Histori sah:** Q7.
- **Q5** bisa sah bila `execution_type` sesuai saat Job Sheet dibuat lalu feasibility berubah; perlu ditinjau per kasus.

Tidak ada perbaikan otomatis.

## 9. Alternatif desain

| | **A — Beku setelah Quotation ada** | **B — Beku setelah PO terbit** | **C — Guard pembuatan Job Sheet** | **D — Guard pembuatan Quotation** |
|---|---|---|---|---|
| Aturan bisnis | Feasibility hanya dapat diubah selama Inquiry belum ber-Quotation. Untuk menilai ulang, hapus Quotation pending/ditolak dulu (8B) | dapat diubah sampai approval | feasibility bebas; Job Sheet hanya bila turunannya `inhouse`/`outhouse` | Quotation hanya untuk Inquiry `feasible_*` |
| Perubahan controller | `updateFeasibility`: setelah lock, tolak bila `quotation()->exists()` | `updateFeasibility`: tolak bila ada PO; plus approval harus mengunci/membaca Inquiry | `DpbJobSheetController::store`: cek setelah lock PO | `DpbQuotationController::store`: cek pada Inquiry terkunci |
| Locking | lock Inquiry yang sudah ada; Quotation store mengunci baris sama → lengkap | approval perlu `inquiries FOR SHARE/UPDATE` setelah Quotation → **urutan Quotation → Inquiry**, berlawanan dengan Quotation store (Inquiry → Quotation) → risiko deadlock/inversi | lock PO yang ada; baca Inquiry | lock Inquiry yang ada |
| Transaksi | satu transaksi `updateFeasibility` | dua endpoint | satu | satu |
| Otorisasi | tetap `staff_dpb` | tetap | tetap | tetap |
| Error response | redirect + pesan (mis. "Kelayakan tidak dapat diubah karena Quotation sudah dibuat.") | serupa | redirect + pesan ke daftar Job Sheet | redirect + pesan |
| Data historis | tidak diubah; Inquiry ber-Quotation yang sudah tak selaras menjadi beku (perlu koreksi manual) | sama | Job Sheet `rejected` lama tetap ada (hapus via 8B bila pending) | Quotation lama tetap |
| Risiko konkurensi | tertutup oleh lock Inquiry bersama | inversi lock approval | jendela kecil: feasibility berubah di antara baca dan insert (tanpa A); `FOR SHARE` menutupnya | tertutup |
| PPC/Logistik | tidak ada Job Sheet tak valid baru; tidak ada ketidakselarasan pasca-Job Sheet | ketidakselarasan sebelum PO tetap (Quotation pending untuk `rejected`) | tidak ada Job Sheet tak valid; perubahan pasca-Job Sheet tetap tidak selaras | tidak cukup sendirian |
| Kelebihan | menutup sumber masalah; satu titik; jalur koreksi existing | lebih fleksibel sebelum approval | murah, defensif | menyamakan backend dengan UI |
| Kekurangan | tidak boleh menilai ulang tanpa menghapus Quotation pending; menambah VQ untuk vendor lain setelah Quotation juga tertutup | inversi lock; Quotation pending dapat disetujui untuk Inquiry `rejected` kecuali approval juga diberi guard | hanya gejala; PO tetap macet (perlu jalur pembatalan) | hanya mencegah satu jalan masuk |

**Opsi tambahan E** — menyinkronkan `execution_type` saat feasibility berubah: **ditolak**. Mengubah Job Sheet yang sedang dikerjakan PPC/Logistik melanggar batas workflow dan dapat memindahkan pekerjaan berjalan antar-divisi.

## 10. Rekomendasi

Lapisan **A + D + C**, semuanya tanpa migration:

1. **A (sumber):** `updateFeasibility`, setelah lock Inquiry yang ada, menolak perubahan bila Inquiry sudah memiliki Quotation. Koreksi sebelum approval dilakukan lewat jalur yang sudah ada: hapus Quotation pending/ditolak, lalu nilai ulang.
2. **D (pintu masuk Quotation):** Quotation DPB hanya untuk Inquiry terkunci berstatus `feasible_*`. Antrean UI sudah begitu; ini mengubah karakterisasi 10C test D.
3. **C (pertahanan Job Sheet):** tolak bila turunan bukan `inhouse`/`outhouse`. Ini melindungi data historis/SQL langsung dan PO yang sudah terlanjur untuk Inquiry `rejected`. Opsional: `FOR SHARE` pada Inquiry.

| Kategori | Item |
|---|---|
| Tanpa keputusan bisnis baru (menegakkan invarian yang sudah tersirat) | C: Job Sheet dengan `execution_type` yang tidak dapat diproses siapa pun tidak boleh dibuat. Tetap dikonfirmasi karena mengubah respons endpoint |
| Perlu persetujuan bisnis | A (kapan feasibility dibekukan; nasib "tambah vendor" setelah Quotation); D (menolak request langsung untuk Inquiry non-feasible); teks pesan |
| Perlu migration (opsional, checkpoint terpisah) | CHECK `job_sheets.execution_type IN ('inhouse','outhouse')` dan/atau CHECK nilai feasibility; perlu preflight produksi Q4/Q10 |
| Perlu koreksi data | hanya bila preflight produksi menemukan Q1–Q6, Q8, Q9; koreksi manual lewat jalur existing (hapus Job Sheet pending 8B, hapus Quotation pending 8B), bukan skrip otomatis |
| Perlu uji konkurensi tambahan | feasibility vs Quotation store (dua urutan, dengan A + D); feasibility vs pembuatan Job Sheet (dengan C, dan `FOR SHARE` bila dipilih); feasibility vs approval (memastikan tidak perlu lock tambahan setelah A) |

## 11. Keputusan bisnis yang diperlukan

1. Apakah feasibility boleh diubah setelah Quotation dibuat (Opsi A) atau setelah PO (Opsi B)? Rekomendasi: **dibekukan sejak Quotation ada**.
2. Bila dibekukan: apakah koreksi cukup lewat "hapus Quotation pending/ditolak lalu nilai ulang", atau perlu alur pembatalan/revisi resmi?
3. Apakah menambah vendor pembanding (VQ baru) setelah Quotation dibuat masih diperlukan? Bila ya, aturan pembekuan perlu membedakan "status sama + vendor baru" dari "ganti status".
4. Apakah Quotation DPB boleh dibuat untuk Inquiry yang belum/tidak feasible lewat request langsung? Rekomendasi: **tidak** (D).
5. Apa yang terjadi pada PO yang sudah terlanjur terbit untuk Inquiry `rejected` (bila ditemukan di produksi): dibatalkan, atau Inquiry dinilai ulang menjadi feasible?
6. Apakah CHECK constraint di database diinginkan setelah preflight produksi?
7. Teks pesan penolakan dan halaman tujuannya.

## 12. Usulan checkpoint implementasi

**11H — Feasibility lifecycle guard** (setelah keputusan §11):
- `updateFeasibility`: Opsi A.
- `DpbQuotationController::store`: D.
- `DpbJobSheetController::store`: C.
- UI Show: menyembunyikan/menonaktifkan form keputusan bila Quotation ada (cermin backend).
- Feature test per tahap A–G.
- Harness PostgreSQL deterministik untuk interleaving §7 (dua urutan) dan kode lama vs baru.
- Preflight produksi read-only (`feasibility-integrity-readonly.sql`) sebelum deployment.
- Tanpa migration.

**Opsional 11I:** CHECK constraint, desain + verifikasi + runbook seperti 7B–7F.

## 13. Verifikasi development

- `php tests/Preflight/upstream-restrict-dev-verify.php` (dengan `default_transaction_read_only=on`): **16/16**. Hasilnya: 32 migration, 0 pending, 11 FK `RESTRICT`, data identik dengan snapshot.
- Query §8 dijalankan dalam transaksi read-only (`transaction_read_only = on`).

Laravel dan Playwright tidak dijalankan karena tidak ada perubahan kode aplikasi. Harness karakterisasi dijalankan pada instance sekali pakai lalu dihapus. Hasilnya: 6 tahap, 5 pasangan konkurensi, tanpa deadlock.

## 14. Status production

Tidak diakses. Tidak ada migration, rollback, push, atau deploy. Query preflight §8 disiapkan untuk dijalankan read-only oleh operator.

## 15. Commit lokal

Commit "docs: 11G feasibility and downstream integrity audit and design" (basis `ff3508b`). Hash dicatat di laporan akhir.
