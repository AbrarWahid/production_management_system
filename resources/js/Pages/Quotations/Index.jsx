import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, Link } from '@inertiajs/react';
import { buttonVariants } from '@/components/primitives/button';
import { ArrowRight, FileText, Printer, SearchX } from 'lucide-react';
import { DateText, DocNumber, EmptyState, Money, PageHeader, SearchField, SegmentedFilter, StatusBadge } from '@/components/system';
import { cn } from '@/lib/utils';
import { useState } from 'react';

const NEXT_STEP = {
    pending_customer_approval: 'Tinjau rincian harga, lalu setujui dengan nomor PO Anda atau tolak dengan alasan.',
    approved: 'Penawaran disetujui. Pantau pesanan Anda di menu Purchase Orders.',
    rejected: 'Penawaran ditolak. Tim kami akan meninjau alasan Anda dan dapat mengirim revisi.',
};

export default function Index({ quotations }) {
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const tabs = [
        { id: 'all', label: 'Semua' },
        { id: 'pending', label: 'Menunggu' },
        { id: 'approved', label: 'Disetujui' },
        { id: 'rejected', label: 'Ditolak' },
    ];

    const filteredQuotations = quotations.filter(quote => {
        let matchesSearch = true;
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            matchesSearch = (quote.inquiry?.request_type || '').toLowerCase().includes(q) ||
                            (quote.status || '').toLowerCase().includes(q);
        }
        let matchesStatus = true;
        if (statusFilter === 'pending') matchesStatus = quote.status === 'pending_customer_approval';
        if (statusFilter === 'approved') matchesStatus = quote.status === 'approved';
        if (statusFilter === 'rejected') matchesStatus = quote.status === 'rejected';
        return matchesSearch && matchesStatus;
    });

    const STATUS_OF_TAB = { pending: 'pending_customer_approval', approved: 'approved', rejected: 'rejected' };
    const countOf = (id) => (id === 'all' ? quotations.length : quotations.filter((quote) => quote.status === STATUS_OF_TAB[id]).length);
    const waiting = countOf('pending');

    return (
        <CustomerLayout>
            <Head title="Quotations" />

            <div className="space-y-stack">
                <PageHeader
                    eyebrow="Langkah 2 · Penawaran"
                    title="Penawaran Harga"
                    description={waiting > 0
                        ? `${waiting} penawaran menunggu keputusan Anda. Setujui untuk menerbitkan Purchase Order, atau tolak dengan alasan.`
                        : 'Penawaran harga dari Polman untuk setiap pengajuan yang disetujui.'}
                />

                {quotations.length === 0 ? (
                    <EmptyState
                        icon={FileText}
                        title="Belum ada riwayat Quotation."
                        description="Penawaran akan muncul di sini setelah pengajuan Anda ditinjau dan dinyatakan dapat dikerjakan."
                        action={<Link href={route('inquiries.index')} className={buttonVariants({ variant: 'outline', size: 'lg' })}>Lihat Pengajuan</Link>}
                    />
                ) : (
                    <>
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <SegmentedFilter label="Filter status penawaran" value={statusFilter} onChange={setStatusFilter} options={tabs.map((tab) => ({ value: tab.id, label: tab.label, count: countOf(tab.id) }))} />
                            <SearchField value={searchQuery} onChange={setSearchQuery} label="Cari penawaran" placeholder="Cari jenis layanan..." />
                        </div>

                        {filteredQuotations.length === 0 ? (
                            <EmptyState variant="plain" icon={SearchX} title="Tidak ada quotation yang sesuai dengan pencarian Anda." />
                        ) : (
                            <ul className="grid gap-panel-gap md:grid-cols-2 xl:grid-cols-3">
                                {filteredQuotations.map((quote) => {
                                    const pending = quote.status === 'pending_customer_approval';
                                    const name = quote.quotation_number || quote.inquiry?.request_type || '';
                                    return (
                                        <li key={quote.id}>
                                            <article aria-label={`Penawaran ${name}`} className={cn('flex h-full flex-col gap-5 rounded-xl border bg-surface p-5 transition-ui hover:border-line-strong', pending ? 'border-status-warning-line' : 'border-line')}>
                                                <div className="flex flex-wrap items-start justify-between gap-3">
                                                    <div className="min-w-0 space-y-1">
                                                        <p className="eyebrow text-ink-muted">No. Quotation</p>
                                                        <DocNumber value={quote.quotation_number} className="text-heading-3" />
                                                    </div>
                                                    <StatusBadge domain="quotation" value={quote.status} audience="customer" />
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="text-caption text-ink-muted">Jenis Layanan</p>
                                                    <h2 className="text-heading-3 text-ink">{quote.inquiry?.request_type || '-'}</h2>
                                                </div>
                                                <div className="space-y-1 border-t border-line pt-4">
                                                    <p className="text-caption text-ink-muted">Total Penawaran</p>
                                                    <p className="text-display-lg text-ink"><Money value={quote.total_amount} /></p>
                                                    <p className="text-caption text-ink-muted">Diterbitkan <DateText value={quote.created_at} /></p>
                                                </div>
                                                <p className="rounded-md bg-canvas p-3 text-body-sm text-ink-secondary">{NEXT_STEP[quote.status] ?? ''}</p>
                                                <div className="mt-auto flex flex-wrap gap-2">
                                                    <a href={route('quotations.print', quote.id)} target="_blank" rel="noopener noreferrer" aria-label={`Cetak penawaran ${name}`} className={buttonVariants({ variant: 'outline', size: 'icon-lg' })}>
                                                        <Printer aria-hidden="true" />
                                                    </a>
                                                    <Link href={route('quotations.show', quote.id)} className={cn(buttonVariants({ variant: pending ? 'default' : 'outline', size: 'lg' }), 'flex-1')}>
                                                        {pending ? 'Tinjau & Putuskan' : 'Lihat Detail'} <ArrowRight aria-hidden="true" data-icon="inline-end" />
                                                    </Link>
                                                </div>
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
