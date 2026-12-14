# Fase 6 · Gelombang 3 — PPC & Logistik

## Audit (sumber: routes/web.php, Ppc/Logistik*Controller, Pages)
| Halaman | Props | Aksi / route | Staff | Ketua |
|---|---|---|---|---|
| PPC/JobSheets/Index (Kanban) | jobSheets (execution_type = inhouse) | `ppc.job-sheets.status` PATCH `status ∈ pending,in_progress,completed` (backend tidak membatasi urutan; UI hanya menawarkan Mulai → in_progress, Selesai → completed), `.print` | ✓ | lihat + cetak |
| Logistik/OutboundPos/Index | pendingJobSheets (outhouse tanpa PO), outboundPos | `.create`, `.edit`, `.status` PATCH `pending/completed` → Job Sheet ikut `completed`/`in_progress` | ✓ | lihat |
| OutboundPos/Create · Edit | jobSheet, vendors, selectedVendor · outboundPo | `.store` (vendor_id, po_number unik, amount ≥ 0; Job Sheet → in_progress) / `.update` (po_number, amount) | ✓ | 403 |
| Logistik/DeliveryOrders/Index | pendingJobSheets (completed tanpa DO), completedDos | `.create`, `.edit`, `delivery-orders.print` | ✓ | lihat + cetak |
| DeliveryOrders/Create · Edit | jobSheet, generatedDoNumber · deliveryOrder | `.store` (status selalu `delivered`) / `.update` (hanya delivery_date, forwarding_instructions) | ✓ | 403 |
| PPC/JobSheets/Print, Logistik/DeliveryOrders/Print | — | dokumen resmi, tidak diubah | | |

Outbound PO tidak memiliki item/kalkulasi: satu nilai `amount` (step 1) dikirim apa adanya.

## Perubahan
- Kanban: kolom berlabel `board` dari `lib/status`, kartu `<article>` (No. SPK, customer, jenis layanan,
  target, status), Mulai/Selesai via ConfirmDialog + kunci double submit; di < lg papan menjadi wilayah
  geser horizontal (snap, fokus keyboard, panah) tanpa overflow halaman.
- Outbound PO & DO Index: PageHeader, QueueRow, filter status, tabel token, ikon bernama; konfirmasi
  terima barang menjelaskan akibatnya (PO Selesai Diterima, Job Sheet Selesai, masuk antrean Surat Jalan).
- `components/logistik/OutboundPoEditor` & `DeliveryOrderEditor`: section bernomor, FormField, nilai
  live, date picker id-ID (nilai `yyyy-MM-dd`), copy & field read-only asli per mode.
- Logika halaman identik byte-per-byte (diverifikasi `diff`).
