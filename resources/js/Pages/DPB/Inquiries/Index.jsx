import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage, router } from '@inertiajs/react';
import Button, { buttonClasses } from '@/components/system/Button';
import { Eye, FileText, Pencil, SearchX, Trash2 } from 'lucide-react';
import DataTable from '@/components/system/DataTable';
import { ConfirmDialog, DateText, DocNumber, EmptyState, PageHeader, SearchField, Section, SegmentedFilter, StatusBadge } from '@/components/system';
import { useState } from 'react';

/** Mirrors DpbInquiryController::DELETABLE_STATUSES; the backend re-checks status and related documents. */
const DELETABLE = ['pending', 'rejected'];

const FILTERS = [
    { value: 'all', label: 'Semua' },
    { value: 'pending', label: 'Menunggu' },
    { value: 'feasible_inhouse', label: 'Inhouse' },
    { value: 'feasible_outhouse', label: 'Outhouse' },
    { value: 'rejected', label: 'Ditolak' },
];

export default function Index({ inquiries }) {
    const { auth } = usePage().props;
    const isKetuaDpb = auth.user.role === 'ketua_dpb';
    const [inquiryToDelete, setInquiryToDelete] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [deleting, setDeleting] = useState(false);

    const filteredInquiries = inquiries.filter(inquiry => {
        if (statusFilter !== 'all' && inquiry.feasibility_status !== statusFilter) return false;
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (inquiry.document_number || '').toLowerCase().includes(q) ||
               (inquiry.customer?.name || '').toLowerCase().includes(q) ||
               (inquiry.request_type || '').toLowerCase().includes(q);
    });

    const countOf = (value) => (value === 'all' ? inquiries.length : inquiries.filter((inq) => inq.feasibility_status === value).length);
    const pendingCount = countOf('pending');

    const executeDelete = () => {
        if (inquiryToDelete && !deleting) {
            router.delete(route('dpb.inquiries.destroy', inquiryToDelete.id), {
                onStart: () => setDeleting(true),
                onFinish: () => { setDeleting(false); setInquiryToDelete(null); },
            });
        }
    };

    return (
        <AuthenticatedLayout>
            <Head title="List Data Inquiry - DPB" />

            <div className="mx-auto max-w-content space-y-stack px-gutter py-8">
                <PageHeader
                    eyebrow="DPB · Kajian Kelayakan"
                    title="List Data Inquiry"
                    description={`${pendingCount} inquiry menunggu kajian kelayakan. Tentukan pengerjaan Inhouse, Outhouse, atau tidak dilanjutkan.`}
                />

                <Section
                    title="Daftar Inquiry"
                    icon={FileText}
                    actions={
                        <>
                            <SegmentedFilter label="Filter status kelayakan" value={statusFilter} onChange={setStatusFilter} options={FILTERS.map((f) => ({ ...f, count: countOf(f.value) }))} />
                            <SearchField value={searchQuery} onChange={setSearchQuery} label="Cari inquiry" placeholder="Cari No. RFQ atau Pemesan..." />
                        </>
                    }
                >
                    {inquiries.length === 0 ? (
                        <EmptyState icon={FileText} title="Belum ada riwayat Inquiry yang masuk." />
                    ) : filteredInquiries.length === 0 ? (
                        <EmptyState variant="plain" icon={SearchX} title="Tidak ada inquiry yang sesuai dengan filter/pencarian." />
                    ) : (
                        <div className="overflow-hidden rounded-lg border border-line bg-surface">
                            <DataTable className="min-w-3xl">
                                <DataTable.Header>
                                    <DataTable.Row className="hover:bg-transparent">
                                        <DataTable.Head>No. RFQ</DataTable.Head>
                                        <DataTable.Head>Tipe Layanan</DataTable.Head>
                                        <DataTable.Head>Ringkasan Pemesan</DataTable.Head>
                                        <DataTable.Head>Masuk</DataTable.Head>
                                        <DataTable.Head>Status</DataTable.Head>
                                        <DataTable.Head className="text-right">Aksi</DataTable.Head>
                                    </DataTable.Row>
                                </DataTable.Header>
                                <DataTable.Body>
                                    {filteredInquiries.map((inquiry) => {
                                        const readOnly = isKetuaDpb || inquiry.feasibility_status === 'pending';
                                        const label = inquiry.document_number || 'Draft';
                                        return (
                                            <DataTable.Row key={inquiry.id}>
                                                <DataTable.Cell><DocNumber value={inquiry.document_number} placeholder="Menunggu Draft" /></DataTable.Cell>
                                                <DataTable.Cell className="text-ink-secondary">{inquiry.request_type}</DataTable.Cell>
                                                <DataTable.Cell className="whitespace-normal">
                                                    <p className="font-medium text-ink">{inquiry.customer?.name}</p>
                                                    <p className="max-w-[16rem] truncate text-caption text-ink-muted">{inquiry.description || '-'}</p>
                                                </DataTable.Cell>
                                                <DataTable.Cell className="text-ink-secondary"><DateText value={inquiry.created_at} /></DataTable.Cell>
                                                <DataTable.Cell><StatusBadge domain="inquiry" value={inquiry.feasibility_status} /></DataTable.Cell>
                                                <DataTable.Cell className="text-right">
                                                    <div className="flex items-center justify-end gap-1">
                                                        {!isKetuaDpb && DELETABLE.includes(inquiry.feasibility_status) && (
                                                            <Button variant="ghost" size="icon" aria-label={`Hapus inquiry ${label}`} onClick={() => setInquiryToDelete(inquiry)} className="text-ink-muted hover:bg-status-danger-bg hover:text-status-danger-fg">
                                                                <Trash2 aria-hidden="true" />
                                                            </Button>
                                                        )}
                                                        <Link href={route('dpb.inquiries.show', inquiry.id)} aria-label={`${readOnly ? 'Lihat' : 'Edit'} inquiry ${label}`} className={buttonClasses({ variant: 'ghost', size: 'icon' })}>
                                                            {readOnly ? <Eye aria-hidden="true" /> : <Pencil aria-hidden="true" />}
                                                        </Link>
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
                open={!!inquiryToDelete}
                onOpenChange={(open) => !open && !deleting && setInquiryToDelete(null)}
                tone="danger"
                title="Hapus Inquiry Ini?"
                description="Tindakan ini permanen dan tidak dapat dibatalkan. Hanya inquiry yang belum memiliki penawaran yang dapat dihapus; sistem akan menolak bila ada dokumen terkait."
                confirmLabel="Ya, Hapus"
                loading={deleting}
                onConfirm={executeDelete}
            />
        </AuthenticatedLayout>
    );
}
