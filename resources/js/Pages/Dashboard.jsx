import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, Link } from '@inertiajs/react';
import { motion } from 'framer-motion';
import {
    Activity, ArrowRight, Award, BookOpen, CheckCircle2, ClipboardList, Clock, CreditCard, Factory, FileText,
    Hourglass, PenTool, Plus, Receipt, ShieldCheck, ShoppingCart, Truck, Wallet,
} from 'lucide-react';
import { buttonClasses } from '@/components/system/Button';
import { DateText, ProcessRail, StatCard } from '@/components/system';
import { PRODUCTION_FLOW } from '@/lib/flow';
import { variants } from '@/lib/motion';
import { isMonitorRole } from '@/lib/navigation';
import { cn } from '@/lib/utils';

const CUSTOMER_MENUS = [
    { title: 'Permintaan (Inquiries)', description: 'Ajukan dan pantau status permintaan produk Anda.', icon: PenTool, route: 'inquiries.index' },
    { title: 'Penawaran (Quotations)', description: 'Lihat dan tinjau penawaran yang diberikan untuk kebutuhan Anda.', icon: BookOpen, route: 'quotations.index' },
    { title: 'Order Pembelian (PO)', description: 'Kelola pesanan dan dokumen pemesanan Anda.', icon: Award, route: 'purchase-orders.index' },
    { title: 'Tagihan & Pembayaran', description: 'Lihat tagihan dan pantau status pembayaran Anda.', icon: Receipt, route: 'customer.invoices.index' },
];

/** Labels, descriptions and stat keys are the ones the dashboard already used; counts come from the route closure. */
const DIVISIONS = {
    dpb: {
        area: 'DPB', flowStep: 'inquiry',
        summary: 'Kelola dan pantau seluruh proses layanan sesuai divisi Anda secara terintegrasi.',
        menus: [
            { title: 'Inquiry', description: 'Kelola pengajuan dan kebutuhan layanan dari customer.', icon: ClipboardList, route: 'dpb.inquiries.index' },
            { title: 'Quotation', description: 'Kelola penawaran dan estimasi layanan kepada customer.', icon: PenTool, route: 'dpb.quotations.index' },
            { title: 'Job Sheet', description: 'Kelola pelaksanaan dan progres pekerjaan layanan.', icon: FileText, route: 'dpb.job-sheets.index' },
        ],
        stats: [
            { key: 'total_inquiries', title: 'Total Pengajuan', description: 'Permintaan masuk bulan ini', icon: ClipboardList, tone: 'info', route: 'dpb.inquiries.index', destination: 'daftar Inquiry' },
            { key: 'active_quotations', title: 'Quotation Aktif', description: 'Penawaran menunggu persetujuan customer', icon: PenTool, tone: 'warning', route: 'dpb.quotations.index', params: { status: 'pending_customer_approval' }, destination: 'daftar Quotation' },
            { key: 'pending_pos', title: 'PO Menunggu Proses', description: 'PO yang belum dibuatkan Job Sheet', icon: Award, tone: 'warning', route: 'dpb.job-sheets.index', destination: 'daftar Job Sheet' },
            { key: 'active_job_sheets', title: 'Job Sheet Aktif', description: 'Pekerjaan yang sedang berjalan', icon: Activity, tone: 'info', route: 'dpb.job-sheets.index', destination: 'daftar Job Sheet' },
        ],
    },
    ppc: {
        area: 'Divisi Produksi (PPC)', flowStep: 'production',
        summary: 'Pantau dan perbarui status pengerjaan Job Sheet Inhouse pada papan Kanban.',
        menus: [
            { title: 'Manajemen Produksi', description: 'Pantau dan perbarui status pengerjaan Job Sheet Inhouse pada papan Kanban.', icon: Factory, route: 'ppc.job-sheets.index' },
        ],
        stats: [
            { key: 'ppc_pending', title: 'Antrean Masuk', description: 'Job Sheet Inhouse menunggu produksi', icon: Clock, tone: 'warning', route: 'ppc.job-sheets.index', destination: 'papan produksi' },
            { key: 'ppc_in_progress', title: 'Sedang Diproses', description: 'Pekerjaan Inhouse sedang berjalan', icon: Activity, tone: 'info', route: 'ppc.job-sheets.index', destination: 'papan produksi' },
            { key: 'ppc_completed', title: 'Produksi Selesai', description: 'Job Sheet Inhouse telah rampung', icon: CheckCircle2, tone: 'success', route: 'ppc.job-sheets.index', destination: 'papan produksi' },
        ],
    },
    logistik: {
        area: 'Logistik', flowStep: 'delivery_order',
        summary: 'Kelola Outbound PO ke vendor dan penerbitan Surat Jalan untuk pekerjaan yang telah selesai.',
        menus: [
            { title: 'Manajemen Vendor', description: 'Kelola penerbitan Outbound PO dan penerimaan barang dari vendor pihak ketiga.', icon: ShoppingCart, route: 'logistik.outbound-pos.index' },
            { title: 'Pengiriman (Delivery Order)', description: 'Terbitkan dan cetak Surat Jalan (DO) untuk pekerjaan yang telah selesai.', icon: Truck, route: 'logistik.delivery-orders.index' },
        ],
        stats: [
            { key: 'logistik_pending_vendor_pos', title: 'Antrean PO Vendor', description: 'Job Sheet Outhouse belum diterbitkan PO', icon: ShoppingCart, tone: 'warning', route: 'logistik.outbound-pos.index', destination: 'daftar PO Vendor' },
            { key: 'logistik_active_vendor_pos', title: 'Menunggu Vendor', description: 'PO Vendor sedang dikerjakan', icon: Hourglass, tone: 'info', route: 'logistik.outbound-pos.index', params: { status: 'pending' }, destination: 'daftar PO Vendor' },
            { key: 'logistik_ready_for_do', title: 'Siap Kirim (Antrean DO)', description: 'Produksi selesai menunggu Surat Jalan', icon: Truck, tone: 'warning', route: 'logistik.delivery-orders.index', destination: 'daftar Surat Jalan' },
            { key: 'logistik_completed_dos', title: 'DO Terbit', description: 'Total Surat Jalan diterbitkan', icon: CheckCircle2, tone: 'success', route: 'logistik.delivery-orders.index', destination: 'daftar Surat Jalan' },
        ],
    },
    finance: {
        area: 'Finance', flowStep: 'invoice',
        summary: 'Terbitkan tagihan, verifikasi pembayaran customer, dan kelola pelunasan PO vendor.',
        menus: [
            { title: 'Invoice', description: 'Terbitkan tagihan untuk pesanan yang telah dikirim kepada customer.', icon: FileText, route: 'finance.invoices.index' },
            { title: 'Kuitansi', description: 'Verifikasi pembayaran customer dan terbitkan kuitansi resmi.', icon: Receipt, route: 'finance.receipts.index' },
            { title: 'Pembayaran Vendor', description: 'Kelola pelunasan tagihan PO vendor yang telah selesai.', icon: Wallet, route: 'finance.vendor-payments.index' },
        ],
        stats: [
            { key: 'finance_pending_invoices', title: 'Antrean Invoice', description: 'DO terbit yang belum dibuatkan Invoice', icon: FileText, tone: 'warning', route: 'finance.invoices.index', destination: 'daftar Invoice' },
            { key: 'finance_pending_verification', title: 'Verifikasi Pembayaran', description: 'Menunggu pengecekan bukti bayar', icon: ShieldCheck, tone: 'info', route: 'finance.receipts.index', destination: 'daftar Kuitansi' },
            { key: 'finance_unpaid_invoices', title: 'Invoice Belum Lunas', description: 'Total tagihan customer belum lunas', icon: CreditCard, tone: 'danger', route: 'finance.invoices.index', destination: 'daftar Invoice' },
            { key: 'finance_unpaid_vendors', title: 'Tagihan Vendor', description: 'PO Vendor selesai yang belum dibayar', icon: Wallet, tone: 'warning', route: 'finance.vendor-payments.index', destination: 'pembayaran vendor' },
        ],
    },
};

const divisionOf = (role) => ({ staff_dpb: 'dpb', ketua_dpb: 'dpb', staff_ppc: 'ppc', ketua_ppc: 'ppc', staff_logistik: 'logistik', ketua_logistik: 'logistik', staff_finance: 'finance', ketua_finance: 'finance' })[role];

const pad = (n) => String(n).padStart(2, '0');

function Greeting({ user, eyebrow, summary, action }) {
    return (
        <motion.header initial="hidden" animate="visible" variants={variants.fadeUp('operational')} className="flex flex-col gap-6 rounded-xl border border-line bg-surface p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl space-y-3">
                <p className="eyebrow flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-muted">
                    <span>{eyebrow}</span><span aria-hidden="true" className="h-px w-6 bg-line-strong" /><DateText value={new Date()} format="long" />
                </p>
                <h1 className="text-display-lg text-balance text-ink">Selamat datang, {user.name.split(' ')[0]}.</h1>
                <p className="text-body-lg text-ink-secondary">{summary}</p>
            </div>
            {action}
        </motion.header>
    );
}

function ModuleList({ menus, title }) {
    return (
        <section aria-labelledby="modul-title" className="space-y-4">
            <h2 id="modul-title" className="text-heading-2 text-ink">{title}</h2>
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
                {menus.map((menu, i) => {
                    const Icon = menu.icon;
                    return (
                        <li key={menu.route}>
                            <Link href={route(menu.route)} className="group flex min-h-20 items-center gap-4 p-4 transition-ui outline-none hover:bg-canvas focus-visible:bg-canvas focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/40 sm:gap-6 sm:px-6">
                                <span className="numeric hidden w-6 text-body-sm text-ink-muted sm:block">{pad(i + 1)}</span>
                                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-md bg-signal-tint text-signal-hover transition-ui group-hover:bg-signal group-hover:text-signal-foreground">
                                    <Icon aria-hidden="true" className="size-5" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-heading-3 text-ink">{menu.title}</span>
                                    <span className="block text-body-sm text-ink-secondary">{menu.description}</span>
                                </span>
                                <ArrowRight aria-hidden="true" className="size-5 shrink-0 text-ink-muted transition-transform duration-(--duration-base) ease-precise group-hover:translate-x-1 group-hover:text-signal" />
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

function CustomerDashboard({ user }) {
    return (
        <div className="space-y-stack">
            <Greeting
                user={user}
                eyebrow="Portal Customer"
                summary="Ajukan kebutuhan layanan, tinjau penawaran, kelola PO, dan pantau tagihan Anda di satu tempat."
                action={
                    <Link href={route('inquiries.create')} className={cn(buttonClasses({ size: 'lg' }), 'group/cta h-12 shrink-0 px-5 text-base')}>
                        Ajukan Layanan <Plus aria-hidden="true" data-icon="inline-end" className="transition-transform duration-(--duration-base) ease-precise group-hover/cta:rotate-90" />
                    </Link>
                }
            />
            <div className="grid gap-panel-gap lg:grid-cols-12">
                <div className="lg:col-span-7"><ModuleList menus={CUSTOMER_MENUS} title="Akses Cepat" /></div>
                <section aria-labelledby="alur-title" className="space-y-4 lg:col-span-5">
                    <h2 id="alur-title" className="text-heading-2 text-ink">Alur Layanan</h2>
                    <div className="rounded-xl border border-line bg-surface p-5 sm:p-6">
                        <ProcessRail steps={PRODUCTION_FLOW} current={null} label="Tahapan layanan dari pengajuan hingga kuitansi" orientation="vertical" />
                    </div>
                </section>
            </div>
        </div>
    );
}

function DivisionDashboard({ user, division, counts }) {
    const [feature, ...rest] = division.stats;
    const monitor = isMonitorRole(user.role);

    return (
        <div className="space-y-stack">
            <Greeting user={user} eyebrow={division.area} summary={division.summary} />

            <section aria-labelledby="ringkasan-title" className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-2">
                    <h2 id="ringkasan-title" className="text-heading-2 text-ink">Ringkasan Operasional</h2>
                    {monitor && <p className="text-body-sm text-ink-muted">Mode Pantau: aksi dijalankan oleh Staff.</p>}
                </div>
                <motion.ul initial="hidden" animate="visible" variants={variants.stagger('operational')} className="grid grid-cols-2 gap-3 sm:gap-panel-gap xl:grid-cols-4">
                    {[feature, ...rest].map((stat, i) => (
                        <motion.li key={stat.key} variants={variants.fadeUp('operational')} className={cn(i === 0 && 'col-span-2', i === 0 && rest.length === 3 && 'xl:col-span-1')}>
                            <Link href={route(stat.route, stat.params)} className="group block h-full rounded-lg outline-none transition-transform duration-(--duration-fast) ease-precise focus-visible:ring-3 focus-visible:ring-ring/50 motion-safe:active:scale-[0.99]">
                                <StatCard
                                    index={pad(i + 1)}
                                    label={stat.title}
                                    value={counts?.[stat.key] || 0}
                                    description={stat.description}
                                    icon={stat.icon}
                                    tone={stat.tone}
                                    variant={i === 0 ? 'feature' : 'primary'}
                                    actionLabel={`Buka ${stat.destination}`}
                                    className={cn('h-full max-sm:min-h-32 max-sm:gap-4 max-sm:p-4 group-hover:shadow-raised group-focus-visible:shadow-raised', i === 0 ? 'group-hover:bg-brand-strong' : 'group-hover:border-line-strong')}
                                />
                            </Link>
                        </motion.li>
                    ))}
                </motion.ul>
            </section>

            <div className="grid gap-panel-gap lg:grid-cols-12">
                <div className="lg:col-span-7"><ModuleList menus={division.menus} title="Menu Utama" /></div>
                <section aria-labelledby="alur-title" className="space-y-4 lg:col-span-5">
                    <h2 id="alur-title" className="text-heading-2 text-ink">Posisi Divisi dalam Alur</h2>
                    <div className="rounded-xl border border-line bg-surface p-5 sm:p-6">
                        <ProcessRail steps={PRODUCTION_FLOW} current={division.flowStep} label={`Posisi ${division.area} dalam alur layanan`} orientation="vertical" />
                    </div>
                </section>
            </div>
        </div>
    );
}

export default function Dashboard({ auth, stats: statCounts }) {
    const role = auth.user.role;
    const isCustomer = role === 'customer';
    const division = DIVISIONS[divisionOf(role)];
    const Layout = isCustomer ? CustomerLayout : AuthenticatedLayout;

    return (
        <Layout>
            <Head title="Beranda" />
            <div className={cn(!isCustomer && 'mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8')}>
                {isCustomer || !division
                    ? <CustomerDashboard user={auth.user} />
                    : <DivisionDashboard user={auth.user} division={division} counts={statCounts} />}
            </div>
        </Layout>
    );
}
