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
