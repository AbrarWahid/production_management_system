import {
    Award, BookOpen, ClipboardList, Factory, FileText, LayoutDashboard, PenTool, Receipt, ShoppingCart, Truck, Wallet,
} from 'lucide-react';

/**
 * Single source of truth for navigation per role. Display only: route
 * middleware (see tests/Support/RouteAccessMatrix.php) remains the authority.
 * `match` is a Ziggy pattern used for the active state and breadcrumb.
 */
const dashboard = { key: 'dashboard', label: 'Dashboard', route: 'dashboard', match: 'dashboard', icon: LayoutDashboard };

export const NAVIGATION = {
    customer: {
        area: 'Portal Customer',
        variant: 'customer',
        items: [
            { ...dashboard, label: 'Beranda' },
            { key: 'inquiries', label: 'Inquiries', route: 'inquiries.index', match: 'inquiries.*', icon: PenTool, title: 'Pengajuan (RFQ)' },
            { key: 'quotations', label: 'Quotations', route: 'quotations.index', match: 'quotations.*', icon: BookOpen, title: 'Penawaran Harga' },
            { key: 'purchase-orders', label: 'Purchase Orders', route: 'purchase-orders.index', match: 'purchase-orders.*', icon: Award, title: 'Purchase Order' },
            { key: 'invoices', label: 'Tagihan', route: 'customer.invoices.index', match: 'customer.invoices.*', icon: Receipt, title: 'Tagihan (Invoice)' },
        ],
        cta: { label: 'Ajukan Layanan', route: 'inquiries.create' },
    },
    dpb: {
        area: 'DPB',
        variant: 'staff',
        items: [
            dashboard,
            { key: 'inquiries', label: 'Inquiry', route: 'dpb.inquiries.index', match: 'dpb.inquiries.*', icon: ClipboardList, title: 'Kajian Kelayakan' },
            { key: 'quotations', label: 'Quotation', route: 'dpb.quotations.index', match: 'dpb.quotations.*', icon: PenTool, title: 'Penawaran Harga' },
            { key: 'job-sheets', label: 'Job Sheet', route: 'dpb.job-sheets.index', match: 'dpb.job-sheets.*', icon: FileText, title: 'Registrasi Job Sheet (SPK)' },
        ],
    },
    ppc: {
        area: 'Divisi Produksi (PPC)',
        variant: 'staff',
        items: [
            dashboard,
            { key: 'job-sheets', label: 'Manajemen Produksi', route: 'ppc.job-sheets.index', match: 'ppc.job-sheets.*', icon: Factory, title: 'Eksekusi Job Sheet' },
        ],
    },
    logistik: {
        area: 'Logistik',
        variant: 'staff',
        items: [
            dashboard,
            { key: 'outbound-pos', label: 'Manajemen Vendor', route: 'logistik.outbound-pos.index', match: 'logistik.outbound-pos.*', icon: ShoppingCart, title: 'Pengadaan Vendor' },
            { key: 'delivery-orders', label: 'Pengiriman (DO)', route: 'logistik.delivery-orders.index', match: 'logistik.delivery-orders.*', icon: Truck, title: 'Surat Jalan (DO)' },
        ],
    },
    finance: {
        area: 'Finance',
        variant: 'staff',
        items: [
            dashboard,
            { key: 'invoices', label: 'Invoice', route: 'finance.invoices.index', match: 'finance.invoices.*', icon: FileText, title: 'Invoice' },
            { key: 'receipts', label: 'Kuitansi', route: 'finance.receipts.index', match: 'finance.receipts.*', icon: Receipt, title: 'Kuitansi' },
            { key: 'vendor-payments', label: 'Pembayaran Vendor', route: 'finance.vendor-payments.index', match: 'finance.vendor-payments.*', icon: Wallet, title: 'Pembayaran Vendor' },
        ],
    },
};

const ROLE_AREA = {
    customer: 'customer',
    staff_dpb: 'dpb', ketua_dpb: 'dpb',
    staff_ppc: 'ppc', ketua_ppc: 'ppc',
    staff_logistik: 'logistik', ketua_logistik: 'logistik',
    staff_finance: 'finance', ketua_finance: 'finance',
};

export const ROLE_LABELS = {
    customer: 'Customer',
    staff_dpb: 'Staff DPB', ketua_dpb: 'Ketua DPB',
    staff_ppc: 'Staff PPC', ketua_ppc: 'Ketua PPC',
    staff_logistik: 'Staff Logistik', ketua_logistik: 'Ketua Logistik',
    staff_finance: 'Staff Finance', ketua_finance: 'Ketua Finance',
};

export const roleLabel = (role) => ROLE_LABELS[role] ?? (role || '').replace(/_/g, ' ');

/** Ketua roles can read their division but actions are restricted to Staff. */
export const isMonitorRole = (role) => typeof role === 'string' && role.startsWith('ketua_');

export const navigationFor = (role) => NAVIGATION[ROLE_AREA[role]] ?? NAVIGATION.customer;

const EXTRA_TITLES = [
    { match: 'profile.*', title: 'Profil Pengguna' },
    { match: 'design-system', title: 'Design System' },
];

/** Active item + breadcrumb for the current route (Ziggy `route().current`). */
export function resolveLocation(nav, isCurrent) {
    const active = nav.items.find((item) => isCurrent(item.match)) ?? null;
    const extra = active ? null : EXTRA_TITLES.find((entry) => isCurrent(entry.match));
    const title = active?.title ?? active?.label ?? extra?.title ?? 'Dashboard';
    const crumbs = [{ label: nav.area, route: 'dashboard' }];
    if (active && active.key !== 'dashboard') crumbs.push({ label: active.label });
    if (extra) crumbs.push({ label: extra.title });
    return { active, title, crumbs };
}
