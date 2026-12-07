import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head } from '@inertiajs/react';
import { FileText, Search, Clock, CheckCircle2, Paperclip, Printer, Truck } from 'lucide-react';
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { ProcessRail } from '@/components/system';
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

    const getStageBadge = (po) => {
        const stage = getOrderStage(po);
        switch (stage) {
            case 'delivered':
                return {
                    label: 'Barang Dikirim',
                    className: 'bg-teal-400/10 text-status-success-fg hover:bg-teal-400/20 border-transparent'
                };
            case 'ready_to_ship':
                return {
                    label: 'Siap Dikirim',
                    className: 'bg-emerald-400/10 text-status-success-fg hover:bg-emerald-400/20 border-transparent'
                };
            case 'in_progress':
                return {
                    label: 'Sedang Diproduksi',
                    className: 'bg-blue-400/10 text-status-info-fg hover:bg-blue-400/20 border-transparent'
                };
            default:
                return {
                    label: 'Menunggu Produksi',
                    className: 'bg-orange-400/10 text-status-warning-fg hover:bg-orange-400/20 border-transparent'
                };
        }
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

    return (
        <CustomerLayout>
            <Head title="Purchase Orders" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {purchaseOrders.length === 0 ? (
                        <div className="p-10 text-center bg-surface rounded-lg border-2 border-line border-dashed">
                            <FileText className="w-12 h-12 text-ink-subtle mx-auto mb-4" />
                            <p className="text-ink-muted font-medium text-base">Belum ada riwayat Purchase Order.</p>
                        </div>
                    ) : (
                        <>
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                                <h3 className="text-2xl font-bold text-ink flex items-center shrink-0">
                                    <CheckCircle2 className="w-6 h-6 inline-block mr-3 text-primary" />
                                    Daftar Purchase Orders
                                </h3>
                                <div className="flex flex-col xl:flex-row items-center gap-3 w-full xl:w-auto">
                                    <div className="flex flex-wrap bg-surface-sunken p-1 rounded-xl w-full xl:w-auto">
                                        {tabs.map(tab => (
                                            <button
                                                key={tab.id}
                                                onClick={() => setStatusFilter(tab.id)}
                                                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all shrink-0 ${
                                                    statusFilter === tab.id
                                                        ? 'bg-surface text-primary shadow-sm'
                                                        : 'text-ink-muted hover:text-ink-secondary'
                                                }`}
                                            >
                                                {tab.label}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="relative w-full sm:w-64">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
                                        <Input
                                            type="search"
                                            placeholder="Cari Nomor PO..."
                                            className="pl-10 h-11 bg-surface rounded-xl border-line"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                        />
                                    </div>
                                </div>
                            </div>

                            {filteredPurchaseOrders.length === 0 ? (
                                <div className="p-8 text-center bg-surface rounded-lg border border-line">
                                    <p className="text-ink-muted font-medium">Tidak ada Purchase Order yang sesuai dengan pencarian Anda.</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {filteredPurchaseOrders.map((po) => {
                                        const badge = getStageBadge(po);
                                        const deliveryOrder = po.job_sheet?.delivery_order;

                                        return (
                                            <div key={po.id} className="bg-surface rounded-lg border border-line shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden group flex flex-col justify-between">
                                                <div className="border-b border-line px-5 py-4">
                                                    <ProcessRail steps={PO_STEPS} current={STAGE_TO_STEP[getOrderStage(po)]} label={`Tahap pesanan ${po.po_number}`} />
                                                </div>
                                                <div>
                                                    <div className="p-5 border-b border-line bg-canvas">
                                                        <div className="flex items-center justify-between gap-3 mb-3">
                                                            <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                                                <FileText className="w-5 h-5" />
                                                            </div>
                                                            <Badge className={`${badge.className} shadow-none font-medium shrink-0`}>
                                                                {badge.label}
                                                            </Badge>
                                                        </div>
                                                        <div>
                                                            <p className="text-xs font-bold text-ink-muted uppercase tracking-wider mb-0.5">NOMOR PO</p>
                                                            <p className="font-bold text-ink text-base">{po.po_number}</p>
                                                        </div>
                                                    </div>

                                                    <div className="p-5 space-y-4">
                                                        <div className="grid grid-cols-2 gap-3">
                                                            <div>
                                                                <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1">Terkait Proyek</p>
                                                                <p className="font-medium text-ink text-sm">{po.quotation?.inquiry?.request_type || '-'}</p>
                                                            </div>
                                                            <div>
                                                                <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1">Estimasi Selesai</p>
                                                                <p className="font-medium text-ink text-sm">
                                                                    {po.job_sheet?.delivery_date
                                                                        ? new Date(po.job_sheet.delivery_date).toLocaleDateString('id-ID', {
                                                                            day: 'numeric', month: 'short', year: 'numeric'
                                                                        })
                                                                        : 'Menunggu Jadwal'}
                                                                </p>
                                                            </div>
                                                        </div>

                                                        <div>
                                                            <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1">Total Nilai Kontrak</p>
                                                            <p className="text-xl font-extrabold text-ink">
                                                                <span className="text-sm text-ink-muted font-medium mr-1">Rp</span>
                                                                {Number(po.quotation?.total_amount).toLocaleString('id-ID')}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="px-5 pb-5 pt-4 border-t border-line flex items-center justify-between gap-2 flex-wrap">
                                                    <div className="flex items-center gap-1.5 text-ink-muted text-xs font-medium">
                                                        <Clock className="w-3.5 h-3.5 shrink-0" />
                                                        {new Date(po.issued_date).toLocaleDateString('id-ID', {
                                                            day: 'numeric', month: 'short', year: 'numeric'
                                                        })}
                                                    </div>

                                                    <div className="flex items-center gap-2">
                                                        {po.document_path && (
                                                            <a
                                                                href={`/storage/${po.document_path}`}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                            >
                                                                <Button variant="outline" size="sm" className="h-8 gap-1.5 rounded-lg text-ink-secondary border-line hover:bg-surface-sunken text-xs">
                                                                    <Paperclip className="w-3.5 h-3.5" /> File PO
                                                                </Button>
                                                            </a>
                                                        )}

                                                        {deliveryOrder && (
                                                            <a
                                                                href={route('delivery-orders.print', deliveryOrder.id)}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                            >
                                                                <Button variant="outline" size="sm" className="h-8 gap-1.5 rounded-lg text-primary border-primary/20 hover:bg-primary/10 text-xs">
                                                                    <Truck className="w-3.5 h-3.5" /> Surat Jalan
                                                                </Button>
                                                            </a>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </CustomerLayout>
    );
}
