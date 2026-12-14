# Fase 9 · Checkpoint 3 — R3 PPC Status Transition Integrity

## Status yang ditemukan
`job_sheets.status`: `pending`, `in_progress`, `completed` (validasi controller, Kanban `COLUMNS`, seeder). `execution_type`: `inhouse` (Kanban PPC) / `outhouse` (modul Logistik). Status lain di rantai: `outbound_pos.status` `pending|completed`; `delivery_orders.status` `delivered`.

## Endpoint yang mengubah `job_sheets.status`
| Endpoint | Role (middleware) | Perubahan |
|---|---|---|
| `DpbJobSheetController@store` | staff_dpb | buat Job Sheet → `pending` |
| `PATCH ppc.job-sheets.status` (`PpcJobSheetController@updateStatus`) | staff_ppc | status dari request |
| `POST logistik.outbound-pos.store` | staff_logistik | buat PO vendor → Job Sheet `in_progress` |
| `PATCH logistik.outbound-pos.status` | staff_logistik | `completed` → Job Sheet `completed`; `pending` → Job Sheet `in_progress` |

## Matriks transisi aktual
| Awal → Tujuan | Pemicu | Role | Diizinkan backend (sebelum CP3) | Ditawarkan UI |
|---|---|---|---|---|
| pending → in_progress (inhouse) | Kanban "Mulai Produksi" | staff_ppc | ya | ya |
| in_progress → completed (inhouse) | Kanban "Tandai Selesai" | staff_ppc | ya | ya |
| pending → completed (lompat) | request langsung | staff_ppc | ya | tidak |
| in_progress/completed → pending, completed → in_progress (mundur/buka ulang, juga setelah Surat Jalan/invoice) | request langsung | staff_ppc | ya | tidak |
| X → X (berulang) | request langsung | staff_ppc | ya | tidak |
| status apa pun pada Job Sheet **outhouse** | request langsung ke PPC | staff_ppc | ya | tidak (Kanban hanya inhouse) |
| pending → in_progress (outhouse) | terbit PO vendor | staff_logistik | ya | ya |
| in_progress → completed (outhouse) | terima barang vendor | staff_logistik | ya | ya |
| completed → in_progress (outhouse, PO vendor → `pending`) | request langsung `status=pending` | staff_logistik | ya | tidak |
| status tidak dikenal | — | — | ditolak (422) | — |
| role lain (ketua PPC, DPB, Logistik, Finance, customer) | — | — | ditolak (403) | — |

## Perbaikan Kategori A (diterapkan, tanpa mengubah matriks)
1. Lock baris Job Sheet + baca ulang status di dalam transaksi.
2. Job Sheet outhouse ditolak di endpoint PPC (dikelola Logistik; tidak pernah tampil di Kanban).
3. Token konkurensi opsional `from` (status yang dilihat pengguna); Kanban kini mengirimnya. Beda → 422 "Status Job Sheet sudah berubah…", mencegah klik ganda/tab kedaluwarsa. Request tanpa `from` tetap mengikuti matriks lama.
4. Kanban menampilkan pesan error validasi (toast).

## Rekomendasi Kategori B (MENUNGGU PERSETUJUAN — tidak diterapkan)
| Awal → Tujuan | Rekomendasi |
|---|---|
| pending → in_progress (inhouse, PPC) | izinkan |
| in_progress → completed (inhouse, PPC) | izinkan |
| lompat pending → completed | tolak |
| mundur / buka ulang | tolak; atau hanya bila belum ada Surat Jalan dan dengan alasan (keputusan Ketua PPC) |
| berulang X → X | tolak (idempoten: pesan "sudah …") |
| completed setelah Surat Jalan/invoice | terminal |
| `from` | wajib |
| Logistik `status=pending` | tolak (hanya pending → completed) |
| Logistik buat PO vendor | hanya Job Sheet `outhouse` berstatus `pending` (perlu diaudit di `LogistikOutboundPoController@store`) |

## Bukti uji
Laravel `PpcStatusTransitionTest` (25 test; matriks lama dicatat di grup `known-gap`); PostgreSQL `production_management_test` 3 skenario PPC (klik ganda bersamaan, request menunggu lock lalu ditolak kedaluwarsa, rollback) — bagian dari `tests/Concurrency/pgsql/run.php` (13/13).

## Checkpoint 3B — aturan final diterapkan (disetujui pemilik proyek)
- **PPC** (`PpcJobSheetController::TRANSITIONS`): hanya `pending → in_progress → completed` untuk `inhouse`; `from` **wajib**; `completed` terminal (juga bila `from` dipalsukan); transisi ke status yang sama ditolak; outhouse ditolak. Urutan: validasi → transaksi → `lockForUpdate` → cek tipe → cek `from` → cek terminal → cek matriks → simpan.
- **Logistik** `outbound-pos.status`: hanya `status=completed`, PO vendor harus `pending`, Job Sheet harus `outhouse` + `in_progress` dan terkait PO tersebut; keduanya diperbarui dalam satu transaksi (lock Job Sheet lalu PO vendor — urutan sama dengan `store`).
- **Logistik** `outbound-pos.store`: di dalam lock Job Sheet — wajib `outhouse`, belum punya PO vendor (kardinalitas `hasOne` dipertahankan), tidak `completed`.
- **UI:** Kanban & Logistik menampilkan toast error dan memuat ulang data saat ditolak; tombol hanya untuk status yang sah (sudah demikian).
- **Keputusan terbuka:** (1) PO vendor untuk Job Sheet outhouse `in_progress` tanpa PO (kondisi anomali lama) masih diizinkan; (2) vendor PO boleh berbeda dari vendor hasil evaluasi DPB (UI menampilkan semua vendor, vendor DPB hanya preselect).
- **Bukti:** `PpcStatusTransitionTest` (matriks 9 kombinasi), `LogistikTransitionTest`, PostgreSQL 21/21 (`tests/Concurrency/pgsql/run.php`).

## Checkpoint 3C — verifikasi pengecualian PO vendor & cakupan test
### Job Sheet outhouse `in_progress` tanpa PO vendor
- **Jalur yang dapat menghasilkannya:** (1) request langsung ke endpoint PPC sebelum CP3 (kini ditolak: PPC hanya `inhouse`); (2) penghapusan vendor di level database — `outbound_pos.vendor_id` `cascadeOnDelete` (aplikasi tidak memiliki route hapus vendor); (3) SQL/seed manual. Workflow aplikasi saat ini tidak dapat menghasilkannya: `store` membuat PO vendor dan mengubah status dalam satu transaksi.
- **Data:** PostgreSQL pengembangan (read-only) 0 kasus (0 Job Sheet); seed E2E 0 kasus.
- **Pemulihan:** pembuatan PO vendor tetap diizinkan; status tetap `in_progress` (tidak ada transisi baru), hanya satu PO tercipta (lock Job Sheet + cek PO existing). Dianggap tidak berbahaya; aturan tidak diubah.
### Vendor final
- `vendor_id` wajib `exists:vendors,id` (ID tidak ada/teks/kosong → 422, tanpa tulis). Tabel `vendors` tidak memiliki kolom status/aktif, jadi keberadaan adalah satu-satunya kriteria valid.
- Logistik boleh memilih vendor selain rekomendasi DPB; vendor final tersimpan di `outbound_pos.vendor_id`; `vendor_quotations` (rekomendasi DPB) tidak diubah.
- **Proposal terpisah (belum diterapkan, butuh migration):** kolom alasan perubahan vendor / audit trail bila vendor PO ≠ vendor rekomendasi.
### 38 Playwright skipped
Semua dari satu kondisi sengaja di `tests/e2e/visual.spec.js:13` (`test.skip(project === 'mobile' && !def.mobile, 'baseline mobile hanya untuk halaman representatif')`): proyek `mobile` hanya memiliki baseline piksel untuk 11 halaman representatif (keputusan Fase 1/2). Kategori: **sengaja, konfigurasi**; bukan bug, bukan belum diimplementasikan. Halaman yang dilewati: publik 6, customer 5, cetak 1 (`print-quotation-customer` versi layar), DPB 10, PPC 3, Logistik 8, Finance 5. Dampak: tidak ada baseline piksel 390 px untuk halaman tersebut; perilaku mobile tetap diuji oleh spec modul `quality` (overflow, target sentuh, dialog di 390/600/768/900/1024/1200/1440 px) dan `a11y-final` (320/640 px, landscape). Rekomendasi: aktifkan bertahap dengan meninjau 38 baseline baru — tidak diaktifkan sekarang karena membuat baseline baru membutuhkan review visual.
