import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage, router } from '@inertiajs/react';
import Button, { buttonClasses } from '@/components/system/Button';
import { ArrowRight, ClipboardList, LayoutDashboard, Pencil, SearchX, Trash2 } from 'lucide-react';
import DataTable from '@/components/system/DataTable';
import { ConfirmDialog, DateText, DocNumber, EmptyState, PageHeader, QueueRow, SearchField, Section, SegmentedFilter, StatusBadge } from '@/components/system';
import { useState } from 'react';

const FILTERS = [
    { value: 'all', label: 'Semua' },
    { value: 'pending', label: 'Menunggu Diproses' },
    { value: 'in_progress', label: 'Sedang Dikerjakan' },
    { value: 'completed', label: 'Selesai' },
];

export default function Index({ pendingPOs, jobSheets }) {
    const { auth } = usePage().props;
    const isKetuaDpb = auth.user.role === 'ketua_dpb';
    const [jobSheetToDelete, setJobSheetToDelete] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [deleting, setDeleting] = useState(false);

    const filteredJobSheets = jobSheets.filter(js => {
        if (statusFilter !== 'all' && js.status !== statusFilter) return false;
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (js.job_sheet_number || '').toLowerCase().includes(q) ||
               (js.purchase_order?.po_number || '').toLowerCase().includes(q) ||
               (js.purchase_order?.quotation?.inquiry?.customer?.name || '').toLowerCase().includes(q) ||
               (js.execution_type || '').toLowerCase().includes(q);
    });

    const countOf = (value) => (value === 'all' ? jobSheets.length : jobSheets.filter((js) => js.status === value).length);

    const executeDelete = () => {
        if (jobSheetToDelete && !deleting) {
            router.delete(route('dpb.job-sheets.destroy', jobSheetToDelete.id), {
                onStart: () => setDeleting(true),
                onFinish: () => { setDeleting(false); setJobSheetToDelete(null); },
            });
        }
    };

    return (
        <AuthenticatedLayout>
            <Head title="Registrasi Job Sheet - DPB" />

            <div className="mx-auto max-w-content space-y-stack px-gutter py-8">
                <PageHeader
                    eyebrow="DPB · Surat Perintah Kerja"
                    title="Registrasi Job Sheet (SPK)"
                    description="Terbitkan Job Sheet untuk Purchase Order customer. Inhouse diteruskan ke PPC, Outhouse ke Logistik (vendor)."
                />

                <Section title="Antrean Pembuatan Job Sheet" icon={LayoutDashboard} description={`${pendingPOs.length} Purchase Order menunggu registrasi`}>
                    {pendingPOs.length === 0 ? (
                        <EmptyState icon={ClipboardList} title="Belum ada Purchase Order yang perlu diproses." />
                    ) : (
                        <div className="space-y-3">
                            {pendingPOs.map(po => (
                                <QueueRow
                                    key={po.id}
                                    eyebrow={po.quotation?.inquiry?.customer?.name}
                                    status={<StatusBadge domain="executionType" value={po.quotation?.inquiry?.feasibility_status === 'feasible_inhouse' ? 'inhouse' : 'outhouse'} />}
                                    meta={[<>Ref PO: <DocNumber value={po.po_number} /></>]}
                                    title={po.quotation?.inquiry?.request_type}
                                    description={po.quotation?.inquiry?.description || 'Tidak ada deskripsi spesifik yang diberikan.'}
                                    actions={!isKetuaDpb && (
                                        <Link href={route('dpb.job-sheets.create', po.id)} className={buttonClasses({ size: 'lg' })}>
                                            Registrasi <ArrowRight aria-hidden="true" data-icon="inline-end" />
                                        </Link>
                                    )}
                                />
                            ))}
                        </div>
                    )}
                </Section>

                <Section
                    title="Riwayat Job Sheet"
                    icon={ClipboardList}
                    actions={
                        <>
                            <SegmentedFilter label="Filter status job sheet" value={statusFilter} onChange={setStatusFilter} options={FILTERS.map((f) => ({ ...f, count: countOf(f.value) }))} />
                            <SearchField value={searchQuery} onChange={setSearchQuery} label="Cari job sheet" placeholder="Cari No. SPK, PO, atau Klien..." />
                        </>
                    }
                >
                    {jobSheets.length === 0 ? (
                        <EmptyState icon={ClipboardList} title="Belum ada riwayat Job Sheet yang diregistrasi." />
                    ) : filteredJobSheets.length === 0 ? (
                        <EmptyState variant="plain" icon={SearchX} title="Tidak ada job sheet yang sesuai dengan filter/pencarian." />
                    ) : (
                        <div className="overflow-hidden rounded-lg border border-line bg-surface">
                            <DataTable className="min-w-3xl">
                                <DataTable.Header>
                                    <DataTable.Row className="hover:bg-transparent">
                                        <DataTable.Head>Nomor SPK</DataTable.Head>
                                        <DataTable.Head>Terkait PO</DataTable.Head>
                                        <DataTable.Head>Customer</DataTable.Head>
                                        <DataTable.Head>Tipe Eksekusi</DataTable.Head>
                                        <DataTable.Head>Target Selesai</DataTable.Head>
                                        <DataTable.Head>Status</DataTable.Head>
                                        <DataTable.Head className="text-right">Aksi</DataTable.Head>
                                    </DataTable.Row>
                                </DataTable.Header>
                                <DataTable.Body>
                                    {filteredJobSheets.map((js) => (
                                        <DataTable.Row key={js.id}>
                                            <DataTable.Cell><DocNumber value={js.job_sheet_number} /></DataTable.Cell>
                                            <DataTable.Cell><DocNumber value={js.purchase_order?.po_number} className="text-ink-muted" /></DataTable.Cell>
                                            <DataTable.Cell className="font-medium text-ink">{js.purchase_order?.quotation?.inquiry?.customer?.name || '-'}</DataTable.Cell>
                                            <DataTable.Cell><StatusBadge domain="executionType" value={js.execution_type} dot={false} /></DataTable.Cell>
                                            <DataTable.Cell className="text-ink-secondary"><DateText value={js.delivery_date} /></DataTable.Cell>
                                            <DataTable.Cell><StatusBadge domain="jobSheet" value={js.status} /></DataTable.Cell>
                                            <DataTable.Cell className="text-right">
                                                {js.status === 'pending' && !isKetuaDpb ? (
                                                    <div className="flex items-center justify-end gap-1">
                                                        <Link href={route('dpb.job-sheets.edit', js.id)} aria-label={`Edit job sheet ${js.job_sheet_number}`} className={buttonClasses({ variant: 'ghost', size: 'icon' })}>
                                                            <Pencil aria-hidden="true" />
                                                        </Link>
                                                        <Button variant="ghost" size="icon" aria-label={`Hapus job sheet ${js.job_sheet_number}`} onClick={() => setJobSheetToDelete(js)} className="text-ink-muted hover:bg-status-danger-bg hover:text-status-danger-fg">
                                                            <Trash2 aria-hidden="true" />
                                                        </Button>
                                                    </div>
                                                ) : (
                                                    <span className="text-caption text-ink-muted">—</span>
                                                )}
                                            </DataTable.Cell>
                                        </DataTable.Row>
                                    ))}
                                </DataTable.Body>
                            </DataTable>
                        </div>
                    )}
                </Section>
            </div>

            <ConfirmDialog
                open={!!jobSheetToDelete}
                onOpenChange={(open) => !open && !deleting && setJobSheetToDelete(null)}
                tone="danger"
                title="Hapus Registrasi Job Sheet?"
                description='Tindakan ini tidak dapat dibatalkan. Data Job Sheet akan dihapus dan PO akan kembali berstatus "Menunggu Registrasi".'
                confirmLabel="Ya, Hapus"
                loading={deleting}
                onConfirm={executeDelete}
            />
        </AuthenticatedLayout>
    );
}
