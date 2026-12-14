import { initialFilter } from '@/lib/urlFilter';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage, router } from '@inertiajs/react';
import Button, { buttonClasses } from '@/components/system/Button';
import { ArrowRight, Building2, Calculator, Pencil, Printer, SearchX, Trash2 } from 'lucide-react';
import DataTable from '@/components/system/DataTable';
import { ConfirmDialog, DateText, DocNumber, EmptyState, Money, PageHeader, QueueRow, SearchField, Section, SegmentedFilter, StatusBadge } from '@/components/system';
import { useState } from 'react';

const FILTERS = [
    { value: 'all', label: 'Semua' },
    { value: 'pending_customer_approval', label: 'Menunggu Persetujuan' },
    { value: 'approved', label: 'Disetujui' },
    { value: 'rejected', label: 'Ditolak' },
];

export default function Index({ inquiries, quotations }) {
    const { auth } = usePage().props;
    const isKetuaDpb = auth.user.role === 'ketua_dpb';
    const [quoteToDelete, setQuoteToDelete] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState(() => initialFilter(FILTERS));
    const [deleting, setDeleting] = useState(false);

    const filteredQuotations = quotations.filter(quote => {
        if (statusFilter !== 'all' && quote.status !== statusFilter) return false;
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (quote.inquiry?.customer?.name || '').toLowerCase().includes(q) ||
               (quote.inquiry?.request_type || '').toLowerCase().includes(q) ||
               (quote.status || '').toLowerCase().includes(q);
    });

    const countOf = (value) => (value === 'all' ? quotations.length : quotations.filter((quote) => quote.status === value).length);

    const executeDelete = () => {
        if (quoteToDelete && !deleting) {
            router.delete(route('dpb.quotations.destroy', quoteToDelete.id), {
                onStart: () => setDeleting(true),
                onFinish: () => { setDeleting(false); setQuoteToDelete(null); },
            });
        }
    };

    return (
        <AuthenticatedLayout>
            <Head title="Quotation - DPB" />

            <div className="mx-auto max-w-content space-y-stack px-gutter py-8">
                <PageHeader
                    eyebrow="DPB · Penawaran Harga"
                    title="Quotation"
                    description="Susun penawaran untuk inquiry yang sudah dinyatakan layak, lalu pantau persetujuan customer."
                />

                <Section title="Quotation Queue" icon={Calculator} description={`${inquiries.length} inquiry layak menunggu penawaran`}>
                    {inquiries.length === 0 ? (
                        <EmptyState icon={Calculator} title="Belum ada penawaran yang perlu diproses." />
                    ) : (
                        <div className="space-y-3">
                            {inquiries.map(inquiry => (
                                <QueueRow
                                    key={inquiry.id}
                                    eyebrow={inquiry.customer?.name}
                                    status={<StatusBadge domain="executionType" value={inquiry.feasibility_status === 'feasible_inhouse' ? 'inhouse' : 'outhouse'} />}
                                    meta={[<>Ref: <DocNumber value={inquiry.document_number} /></>]}
                                    title={inquiry.request_type}
                                    description={inquiry.description || 'Tidak ada deskripsi spesifik yang diberikan.'}
                                    actions={!isKetuaDpb && (
                                        <Link href={route('dpb.quotations.create', inquiry.id)} className={buttonClasses({ size: 'lg' })}>
                                            Buat Quotation <ArrowRight aria-hidden="true" data-icon="inline-end" />
                                        </Link>
                                    )}
                                />
                            ))}
                        </div>
                    )}
                </Section>

                <Section
                    title="Quotation History"
                    icon={Building2}
                    actions={
                        <>
                            <SegmentedFilter label="Filter status quotation" value={statusFilter} onChange={setStatusFilter} options={FILTERS.map((f) => ({ ...f, count: countOf(f.value) }))} />
                            <SearchField value={searchQuery} onChange={setSearchQuery} label="Cari quotation" placeholder="Cari Quotation..." />
                        </>
                    }
                >
                    {quotations.length === 0 ? (
                        <EmptyState icon={Calculator} title="Belum ada riwayat Quotation." />
                    ) : filteredQuotations.length === 0 ? (
                        <EmptyState variant="plain" icon={SearchX} title="Tidak ada quotation yang sesuai dengan filter/pencarian." />
                    ) : (
                        <div className="overflow-hidden rounded-lg border border-line bg-surface">
                            <DataTable className="min-w-3xl">
                                <DataTable.Header>
                                    <DataTable.Row className="hover:bg-transparent">
                                        <DataTable.Head>Tujuan (Customer)</DataTable.Head>
                                        <DataTable.Head>Proyek</DataTable.Head>
                                        <DataTable.Head className="text-right">Total Harga</DataTable.Head>
                                        <DataTable.Head>Status</DataTable.Head>
                                        <DataTable.Head>Tanggal</DataTable.Head>
                                        <DataTable.Head className="text-right">Aksi</DataTable.Head>
                                    </DataTable.Row>
                                </DataTable.Header>
                                <DataTable.Body>
                                    {filteredQuotations.map((quote) => {
                                        const label = quote.quotation_number || quote.inquiry?.customer?.name || '';
                                        return (
                                            <DataTable.Row key={quote.id}>
                                                <DataTable.Cell className="whitespace-normal">
                                                    <p className="font-medium text-ink">{quote.inquiry?.customer?.name}</p>
                                                    <DocNumber value={quote.quotation_number} className="text-caption text-ink-muted" />
                                                </DataTable.Cell>
                                                <DataTable.Cell className="text-ink-secondary">{quote.inquiry?.request_type}</DataTable.Cell>
                                                <DataTable.Cell className="text-right font-medium"><Money value={quote.total_amount} /></DataTable.Cell>
                                                <DataTable.Cell><StatusBadge domain="quotation" value={quote.status} /></DataTable.Cell>
                                                <DataTable.Cell className="text-ink-secondary"><DateText value={quote.created_at} /></DataTable.Cell>
                                                <DataTable.Cell className="text-right">
                                                    <div className="flex items-center justify-end gap-1">
                                                        {quote.status === 'pending_customer_approval' && !isKetuaDpb && (
                                                            <>
                                                                <Link href={route('dpb.quotations.edit', quote.id)} aria-label={`Edit quotation ${label}`} className={buttonClasses({ variant: 'ghost', size: 'icon' })}>
                                                                    <Pencil aria-hidden="true" />
                                                                </Link>
                                                                <Button variant="ghost" size="icon" aria-label={`Hapus quotation ${label}`} onClick={() => setQuoteToDelete(quote)} className="text-ink-muted hover:bg-status-danger-bg hover:text-status-danger-fg">
                                                                    <Trash2 aria-hidden="true" />
                                                                </Button>
                                                            </>
                                                        )}
                                                        <a href={route('dpb.quotations.print', quote.id)} target="_blank" rel="noopener noreferrer" aria-label={`Cetak quotation ${label}`} className={buttonClasses({ variant: 'ghost', size: 'icon' })}>
                                                            <Printer aria-hidden="true" />
                                                        </a>
                                                    </div>
                                                </DataTable.Cell>
                                            </DataTable.Row>
                                        );
                                    })}
                                </DataTable.Body>
                            </DataTable>
                        </div>
                    )}
                </Section>
            </div>

            <ConfirmDialog
                open={!!quoteToDelete}
                onOpenChange={(open) => !open && !deleting && setQuoteToDelete(null)}
                tone="danger"
                title="Hapus Quotation Secara Permanen?"
                description="Tindakan ini tidak dapat dibatalkan. Data Quotation akan dihapus sepenuhnya dari server. (Inquiry tidak akan terhapus)."
                confirmLabel="Ya, Hapus"
                loading={deleting}
                onConfirm={executeDelete}
            />
        </AuthenticatedLayout>
    );
}
