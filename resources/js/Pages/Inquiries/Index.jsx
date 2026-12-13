import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, Link } from '@inertiajs/react';
import { buttonVariants } from '@/components/primitives/button';
import { Clock, FileText, Pencil, Plus, SearchX } from 'lucide-react';
import { DateText, DocNumber, EmptyState, PageHeader, SearchField, SegmentedFilter, StatusBadge } from '@/components/system';
import { cn } from '@/lib/utils';
import { useState } from 'react';

const NEXT_STEP = {
    pending: 'Tim kami sedang meninjau kebutuhan Anda. Anda masih dapat mengubah pengajuan ini.',
    feasible_inhouse: 'Pengajuan disetujui. Penawaran harga akan muncul di menu Quotations.',
    feasible_outhouse: 'Pengajuan disetujui. Penawaran harga akan muncul di menu Quotations.',
    rejected: 'Pengajuan ini tidak dapat kami lanjutkan.',
};

export default function Index({ inquiries }) {
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const tabs = [
        { id: 'all', label: 'Semua' },
        { id: 'pending', label: 'Menunggu Peninjauan' },
        { id: 'approved', label: 'Disetujui' },
        { id: 'rejected', label: 'Ditolak' },
    ];

    const filteredInquiries = inquiries.filter(inquiry => {
        let matchesSearch = true;
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            matchesSearch = (inquiry.document_number || '').toLowerCase().includes(q) ||
                            (inquiry.request_type || '').toLowerCase().includes(q) ||
                            (inquiry.description || '').toLowerCase().includes(q);
        }
        let matchesStatus = true;
        if (statusFilter === 'pending') matchesStatus = inquiry.feasibility_status === 'pending';
        if (statusFilter === 'approved') matchesStatus = ['feasible_inhouse', 'feasible_outhouse'].includes(inquiry.feasibility_status);
        if (statusFilter === 'rejected') matchesStatus = inquiry.feasibility_status === 'rejected';
        return matchesSearch && matchesStatus;
    });

    const countOf = (id) => inquiries.filter((inquiry) => (
        id === 'all' ? true
            : id === 'approved' ? ['feasible_inhouse', 'feasible_outhouse'].includes(inquiry.feasibility_status)
                : inquiry.feasibility_status === id
    )).length;

    const createLink = (
        <Link href={route('inquiries.create')} className={cn(buttonVariants({ size: 'lg' }), 'h-11')}>
            <Plus aria-hidden="true" /> Ajukan Layanan
        </Link>
    );

    return (
        <CustomerLayout>
            <Head title="Inquiries" />

            <div className="space-y-stack">
                <PageHeader
                    eyebrow="Langkah 1 · Pengajuan"
                    title="Daftar Pengajuan"
                    description="Semua permintaan layanan yang pernah Anda kirim. Setelah ditinjau, penawaran harga akan muncul di menu Quotations."
                    actions={inquiries.length > 0 && createLink}
                />

                {inquiries.length === 0 ? (
                    <EmptyState
                        icon={FileText}
                        title="Belum ada riwayat Inquiry / RFQ."
                        description="Ajukan kebutuhan produksi, konsultasi, atau pelatihan. Kami akan meninjaunya dan mengirimkan penawaran."
                        action={createLink}
                    />
                ) : (
                    <>
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <SegmentedFilter label="Filter status pengajuan" value={statusFilter} onChange={setStatusFilter} options={tabs.map((tab) => ({ value: tab.id, label: tab.label, count: countOf(tab.id) }))} />
                            <SearchField value={searchQuery} onChange={setSearchQuery} label="Cari pengajuan" placeholder="Cari No. RFQ..." />
                        </div>

                        {filteredInquiries.length === 0 ? (
                            <EmptyState variant="plain" icon={SearchX} title="Tidak ada inquiry yang sesuai dengan filter/pencarian Anda." />
                        ) : (
                            <ul className="grid gap-panel-gap md:grid-cols-2 xl:grid-cols-3">
                                {filteredInquiries.map((inquiry) => (
                                    <li key={inquiry.id}>
                                        <article aria-label={`Pengajuan ${inquiry.document_number || inquiry.request_type}`} className="flex h-full flex-col gap-5 rounded-xl border border-line bg-surface p-5 transition-ui hover:border-line-strong">
                                            <div className="flex flex-wrap items-start justify-between gap-3">
                                                <div className="min-w-0 space-y-1">
                                                    <p className="eyebrow text-ink-muted">No. RFQ</p>
                                                    <DocNumber value={inquiry.document_number} placeholder="Menunggu Draft" className="text-heading-3" />
                                                </div>
                                                <StatusBadge domain="inquiry" value={inquiry.feasibility_status} audience="customer" />
                                            </div>
                                            <div className="space-y-1">
                                                <h2 className="text-heading-3 text-ink">{inquiry.request_type}</h2>
                                                <p className="line-clamp-2 text-body-sm text-ink-secondary">{inquiry.description || '-'}</p>
                                            </div>
                                            <p className="rounded-md bg-canvas p-3 text-body-sm text-ink-secondary">{NEXT_STEP[inquiry.feasibility_status] ?? ''}</p>
                                            <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
                                                <span className="flex items-center gap-2 text-caption text-ink-muted">
                                                    <Clock aria-hidden="true" className="size-4" /> <DateText value={inquiry.created_at} />
                                                </span>
                                                {inquiry.feasibility_status === 'pending' && (
                                                    <Link href={route('inquiries.edit', inquiry.id)} className={buttonVariants({ variant: 'outline', size: 'lg' })} aria-label={`Edit pengajuan ${inquiry.document_number || inquiry.request_type}`}>
                                                        <Pencil aria-hidden="true" /> Edit
                                                    </Link>
                                                )}
                                            </div>
                                        </article>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </>
                )}
            </div>
        </CustomerLayout>
    );
}
