import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, Link } from '@inertiajs/react';
import { buttonClasses } from '@/components/system/Button';
import { FileText, Paperclip, SearchX, Truck } from 'lucide-react';
import { DateText, DocNumber, EmptyState, Money, PageHeader, ProcessRail, SearchField, SegmentedFilter, StatusBadge } from '@/components/system';
import { cn } from '@/lib/utils';
import { useState } from 'react';

const PO_STEPS = [
    { key: 'pending', label: 'Menunggu Produksi' },
    { key: 'in_progress', label: 'Sedang Diproduksi' },
    { key: 'ready_to_ship', label: 'Siap Dikirim' },
    { key: 'delivered', label: 'Barang Dikirim' },
];
const STAGE_TO_STEP = { pending: 'pending', in_progress: 'in_progress', ready_to_ship: 'ready_to_ship', delivered: 'delivered' };

export default function Index({ purchaseOrders }) {
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const tabs = [
        { id: 'all', label: 'Semua' },
        { id: 'pending', label: 'Menunggu Produksi' },
        { id: 'in_progress', label: 'Sedang Diproduksi' },
        { id: 'delivered', label: 'Selesai / Dikirim' },
    ];

    const getOrderStage = (po) => {
        if (po.job_sheet?.delivery_order) return 'delivered';
        if (po.job_sheet?.status === 'completed') return 'ready_to_ship';
        if (po.job_sheet?.status === 'in_progress') return 'in_progress';
        return 'pending';
    };

    const filteredPurchaseOrders = purchaseOrders.filter(po => {
        let matchesSearch = true;
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            matchesSearch = (po.po_number || '').toLowerCase().includes(q) ||
                            (po.quotation?.inquiry?.request_type || '').toLowerCase().includes(q) ||
                            (po.quotation?.quotation_number || '').toLowerCase().includes(q);
        }

        let matchesStatus = true;
        const stage = getOrderStage(po);
        if (statusFilter === 'pending') matchesStatus = stage === 'pending';
        if (statusFilter === 'in_progress') matchesStatus = stage === 'in_progress';
        if (statusFilter === 'delivered') matchesStatus = ['ready_to_ship', 'delivered'].includes(stage);

        return matchesSearch && matchesStatus;
    });

    const countOf = (id) => purchaseOrders.filter((po) => {
        const stage = getOrderStage(po);
        return id === 'all' ? true : id === 'delivered' ? ['ready_to_ship', 'delivered'].includes(stage) : stage === id;
    }).length;

    return (
        <CustomerLayout>
            <Head title="Purchase Orders" />

            <div className="space-y-stack">
                <PageHeader
                    eyebrow="Langkah 3 · Pesanan"
                    title="Purchase Orders"
                    description="Pantau setiap pesanan dari produksi hingga pengiriman. Surat Jalan tersedia setelah barang dikirim."
                />

                {purchaseOrders.length === 0 ? (
                    <EmptyState
                        icon={FileText}
                        title="Belum ada riwayat Purchase Order."
                        description="Purchase Order terbit setelah Anda menyetujui penawaran harga."
                        action={<Link href={route('quotations.index')} className={buttonClasses({ variant: 'outline', size: 'lg' })}>Lihat Penawaran</Link>}
                    />
                ) : (
                    <>
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <SegmentedFilter label="Filter tahap pesanan" value={statusFilter} onChange={setStatusFilter} options={tabs.map((tab) => ({ value: tab.id, label: tab.label, count: countOf(tab.id) }))} />
                            <SearchField value={searchQuery} onChange={setSearchQuery} label="Cari purchase order" placeholder="Cari Nomor PO..." />
                        </div>

                        {filteredPurchaseOrders.length === 0 ? (
                            <EmptyState variant="plain" icon={SearchX} title="Tidak ada Purchase Order yang sesuai dengan pencarian Anda." />
                        ) : (
                            <ul className="grid gap-panel-gap md:grid-cols-2 xl:grid-cols-3">
                                {filteredPurchaseOrders.map((po) => {
                                    const deliveryOrder = po.job_sheet?.delivery_order;
                                    const stage = getOrderStage(po);
                                    return (
                                        <li key={po.id}>
                                            <article aria-label={`Purchase Order ${po.po_number}`} className="flex h-full flex-col gap-5 rounded-xl border border-line bg-surface p-5">
                                                <div className="flex flex-wrap items-start justify-between gap-3">
                                                    <div className="min-w-0 space-y-1">
                                                        <p className="eyebrow text-ink-muted">Nomor PO</p>
                                                        <DocNumber value={po.po_number} className="text-heading-3" />
                                                    </div>
                                                    <StatusBadge domain="purchaseOrderStage" value={stage} audience="customer" />
                                                </div>
                                                <ProcessRail steps={PO_STEPS} current={STAGE_TO_STEP[stage]} label={`Tahap pesanan ${po.po_number}`} />
                                                <dl className="grid grid-cols-2 gap-3 text-body-sm">
                                                    <div className="col-span-2"><dt className="text-caption text-ink-muted">Terkait Proyek</dt><dd className="font-medium text-ink">{po.quotation?.inquiry?.request_type || '-'}</dd></div>
                                                    <div><dt className="text-caption text-ink-muted">Estimasi Selesai</dt><dd className="text-ink">{po.job_sheet?.delivery_date ? <DateText value={po.job_sheet.delivery_date} /> : 'Menunggu Jadwal'}</dd></div>
                                                    <div><dt className="text-caption text-ink-muted">Tanggal PO</dt><dd className="text-ink"><DateText value={po.issued_date} /></dd></div>
                                                </dl>
                                                <div className="space-y-1 rounded-lg bg-canvas p-4">
                                                    <p className="text-caption text-ink-muted">Total Nilai Kontrak</p>
                                                    <p className="text-display-lg text-ink"><Money value={po.quotation?.total_amount} /></p>
                                                </div>
                                                {(po.document_path || deliveryOrder) && (
                                                    <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-4">
                                                        {po.document_path && (
                                                            <a href={route('files.purchase-order-document', po.id)} target="_blank" rel="noopener noreferrer" className={cn(buttonClasses({ variant: 'outline', size: 'lg' }), 'flex-1')}>
                                                                <Paperclip aria-hidden="true" /> File PO
                                                            </a>
                                                        )}
                                                        {deliveryOrder && (
                                                            <a href={route('delivery-orders.print', deliveryOrder.id)} target="_blank" rel="noopener noreferrer" className={cn(buttonClasses({ variant: 'outline', size: 'lg' }), 'flex-1')}>
                                                                <Truck aria-hidden="true" /> Surat Jalan
                                                            </a>
                                                        )}
                                                    </div>
                                                )}
                                            </article>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </>
                )}
            </div>
        </CustomerLayout>
    );
}
