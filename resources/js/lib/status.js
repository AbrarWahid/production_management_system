/**
 * Single source of truth for status labels and tones.
 *
 * Values mirror what the backend stores (see controllers/migrations). Labels are
 * copied verbatim from the pages that display them today, per audience:
 *   - internal : staff screens (DPB, PPC, Logistik, Finance)
 *   - customer : customer portal
 *   - board    : PPC production board columns
 * Tones map to the design-system status tokens (bg/fg/dot/line-status-*).
 */
export const STATUS_TONES = ['neutral', 'info', 'warning', 'success', 'danger'];

export const STATUS = {
    inquiry: {
        pending: { tone: 'warning', label: { internal: 'Menunggu Kajian', customer: 'Menunggu Peninjauan' } },
        feasible_inhouse: { tone: 'success', label: { internal: 'Layak (Inhouse)', customer: 'Disetujui' } },
        feasible_outhouse: { tone: 'success', label: { internal: 'Layak (Outhouse)', customer: 'Disetujui' } },
        rejected: { tone: 'danger', label: { internal: 'Ditolak', customer: 'Ditolak' } },
    },
    quotation: {
        draft: { tone: 'neutral', label: { internal: 'Draf', customer: 'Draf' } },
        pending_customer_approval: { tone: 'warning', label: { internal: 'Menunggu Persetujuan Customer', customer: 'Menunggu Persetujuan Anda' } },
        approved: { tone: 'success', label: { internal: 'Disetujui', customer: 'Disetujui' } },
        rejected: { tone: 'danger', label: { internal: 'Ditolak', customer: 'Ditolak' } },
    },
    jobSheet: {
        pending: { tone: 'neutral', label: { internal: 'Menunggu Diproses', board: 'Antrean Masuk' } },
        in_progress: { tone: 'info', label: { internal: 'Sedang Dikerjakan', board: 'Sedang Diproses' } },
        completed: { tone: 'success', label: { internal: 'Selesai', board: 'Selesai' } },
    },
    executionType: {
        inhouse: { tone: 'neutral', label: { internal: 'Inhouse' } },
        outhouse: { tone: 'info', label: { internal: 'Outhouse' } },
    },
    outboundPo: {
        pending: { tone: 'warning', label: { internal: 'Menunggu Vendor' } },
        completed: { tone: 'success', label: { internal: 'Selesai Diterima' } },
    },
    vendorPayment: {
        unpaid: { tone: 'warning', label: { internal: 'Belum Dibayar' } },
        paid: { tone: 'success', label: { internal: 'Lunas' } },
    },
    deliveryOrder: {
        delivered: { tone: 'success', label: { internal: 'Terkirim', customer: 'Barang Dikirim' } },
    },
    purchaseOrderStage: {
        pending: { tone: 'warning', label: { customer: 'Menunggu Produksi' } },
        in_progress: { tone: 'info', label: { customer: 'Sedang Diproduksi' } },
        ready_to_ship: { tone: 'success', label: { customer: 'Siap Dikirim' } },
        delivered: { tone: 'success', label: { customer: 'Barang Dikirim' } },
    },
    invoice: {
        unpaid: { tone: 'warning', label: { internal: 'Belum Lunas', customer: ({ hasDownPayment }) => (hasDownPayment ? 'Tahap 1: Bayar DP' : 'Belum Dibayar') } },
        pending_dp_verification: { tone: 'info', label: { internal: 'Verifikasi Bukti DP', customer: 'Verifikasi DP' } },
        dp_paid: { tone: 'info', label: { internal: 'DP Lunas (Menunggu Pelunasan)', customer: 'DP Lunas • Sisa Pelunasan' } },
        dp_payment_failed: { tone: 'danger', label: { internal: 'Bukti DP Ditolak', customer: 'Bukti DP Ditolak' } },
        pending_verification: { tone: 'info', label: { internal: 'Pengecekan Pelunasan', customer: 'Menunggu Verifikasi' } },
        payment_failed: { tone: 'danger', label: { internal: 'Pembayaran Ditolak', customer: 'Pembayaran Ditolak' } },
        paid: { tone: 'success', label: { internal: 'Lunas', customer: 'Lunas' } },
    },
    invoiceSettlement: {
        paid: { tone: 'success', label: { internal: 'Lunas' } },
        open: { tone: 'warning', label: { internal: 'Belum Lunas' } },
    },
};

const AUDIENCE_FALLBACK = ['internal', 'customer', 'board'];

export function getStatus(domain, value, { audience = 'internal', context = {} } = {}) {
    const entry = STATUS[domain]?.[value];
    if (!entry) {
        return { value, tone: 'neutral', label: value ?? '-' };
    }
    const raw = entry.label[audience] ?? AUDIENCE_FALLBACK.map((key) => entry.label[key]).find(Boolean);
    return { value, tone: entry.tone, label: typeof raw === 'function' ? raw(context) : raw };
}

/** Finance invoice list shows only paid vs not-yet-paid, exactly as before. */
export const invoiceSettlementOf = (invoiceStatus) => (invoiceStatus === 'paid' ? 'paid' : 'open');

/** Customer PO stage derived from job sheet + delivery order (same rules as PurchaseOrders/Index). */
export function purchaseOrderStageOf(po) {
    if (po?.job_sheet?.delivery_order) return 'delivered';
    if (po?.job_sheet?.status === 'completed') return 'ready_to_ship';
    if (po?.job_sheet?.status === 'in_progress') return 'in_progress';
    return 'pending';
}
