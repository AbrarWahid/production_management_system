import { initialFilter } from '@/lib/urlFilter';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import Button, { buttonClasses } from '@/components/system/Button';
import { ArrowRight, CheckCircle2, ClipboardList, PackageCheck, Pencil, SearchX, ShoppingCart, Truck } from 'lucide-react';
import DataTable from '@/components/system/DataTable';
import { ConfirmDialog, DocNumber, EmptyState, Money, PageHeader, QueueRow, SearchField, Section, SegmentedFilter, StatusBadge } from '@/components/system';
import { useState } from 'react';

const FILTERS = [
    { value: 'all', label: 'Semua' },
    { value: 'pending', label: 'Menunggu Vendor' },
    { value: 'completed', label: 'Selesai Diterima' },
];

export default function Index({ pendingJobSheets, outboundPos }) {
    const { auth } = usePage().props;
    const isKetuaLogistik = auth.user.role === 'ketua_logistik';
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState(() => initialFilter(FILTERS));
    const [confirmPo, setConfirmPo] = useState(null);
    const [processing, setProcessing] = useState(false);

    const filteredOutboundPos = outboundPos.filter(po => {
        if (statusFilter !== 'all' && po.status !== statusFilter) return false;
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (po.po_number || '').toLowerCase().includes(q) ||
               (po.vendor?.name || '').toLowerCase().includes(q) ||
               (po.job_sheet?.job_sheet_number || '').toLowerCase().includes(q);
    });

    const countOf = (value) => (value === 'all' ? outboundPos.length : outboundPos.filter((po) => po.status === value).length);

    const updateStatus = (id, newStatus) => {
        router.patch(route('logistik.outbound-pos.status', id), {
            status: newStatus
        }, {
            preserveScroll: true,
            onStart: () => setProcessing(true),
            onError: (errors) => { toast.error(errors.status ?? 'Status PO Vendor gagal diperbarui.'); router.reload({ only: ['outboundPos'] }); },
            onFinish: () => { setProcessing(false); setConfirmPo(null); },
        });
    };

    const handleConfirm = () => {
        if (confirmPo && !processing) {
            updateStatus(confirmPo.id, 'completed');
        }
    };

    return (
        <AuthenticatedLayout>
            <Head title="Pengadaan Vendor" />

            <div className="mx-auto max-w-content space-y-stack px-gutter py-8">
                <PageHeader
                    eyebrow="Logistik · Outhouse"
                    title="Pengadaan Vendor"
                    description="Terbitkan PO ke vendor untuk Job Sheet Outhouse, lalu konfirmasi penerimaan barang agar pesanan masuk antrean Surat Jalan."
                />

                <Section title="Antrean PO Vendor" icon={ShoppingCart} description={`${pendingJobSheets.length} Job Sheet Outhouse belum diterbitkan PO`}>
                    {pendingJobSheets.length === 0 ? (
                        <EmptyState icon={ShoppingCart} title="Belum ada pesanan yang perlu dibuatkan PO vendor." />
                    ) : (
                        <div className="space-y-3">
                            {pendingJobSheets.map(js => (
                                <QueueRow
                                    key={js.id}
                                    eyebrow={js.purchase_order?.quotation?.inquiry?.customer?.name}
                                    status={<StatusBadge domain="executionType" value="outhouse" />}
                                    meta={[<>Ref SPK: <DocNumber value={js.job_sheet_number} /></>]}
                                    title={js.purchase_order?.quotation?.inquiry?.request_type}
                                    description={js.purchase_order?.quotation?.inquiry?.description || 'Tidak ada deskripsi spesifik yang diberikan.'}
                                    actions={!isKetuaLogistik && (
                                        <Link href={route('logistik.outbound-pos.create', js.id)} className={buttonClasses({ size: 'lg' })}>
                                            Terbitkan Outbound PO <ArrowRight aria-hidden="true" data-icon="inline-end" />
                                        </Link>
                                    )}
                                />
                            ))}
                        </div>
                    )}
                </Section>

                <Section
                    title="Riwayat PO Vendor"
                    icon={Truck}
                    actions={
                        <>
                            <SegmentedFilter label="Filter status PO vendor" value={statusFilter} onChange={setStatusFilter} options={FILTERS.map((f) => ({ ...f, count: countOf(f.value) }))} />
                            <SearchField value={searchQuery} onChange={setSearchQuery} label="Cari PO vendor" placeholder="Cari No. PO, Vendor, atau No. SPK..." />
                        </>
                    }
                >
                    {outboundPos.length === 0 ? (
                        <EmptyState icon={ClipboardList} title="Belum ada riwayat PO vendor." />
                    ) : filteredOutboundPos.length === 0 ? (
                        <EmptyState variant="plain" icon={SearchX} title="Tidak ditemukan riwayat PO vendor untuk pencarian tersebut." />
                    ) : (
                        <div className="overflow-hidden rounded-lg border border-line bg-surface">
                            <DataTable className="min-w-3xl">
                                <DataTable.Header>
                                    <DataTable.Row className="hover:bg-transparent">
                                        <DataTable.Head>Nomor PO Keluar</DataTable.Head>
                                        <DataTable.Head>Vendor (Pihak Ke-3)</DataTable.Head>
                                        <DataTable.Head>Referensi JS</DataTable.Head>
                                        <DataTable.Head className="text-right">Nilai (Rp)</DataTable.Head>
                                        <DataTable.Head>Status</DataTable.Head>
                                        <DataTable.Head className="text-right">Aksi</DataTable.Head>
                                    </DataTable.Row>
                                </DataTable.Header>
                                <DataTable.Body>
                                    {filteredOutboundPos.map((po) => (
                                        <DataTable.Row key={po.id}>
                                            <DataTable.Cell><DocNumber value={po.po_number} /></DataTable.Cell>
                                            <DataTable.Cell className="font-medium text-ink">{po.vendor?.name}</DataTable.Cell>
                                            <DataTable.Cell><DocNumber value={po.job_sheet?.job_sheet_number} className="text-ink-muted" /></DataTable.Cell>
                                            <DataTable.Cell className="numeric text-right font-medium">{Number(po.amount).toLocaleString('id-ID')}</DataTable.Cell>
                                            <DataTable.Cell><StatusBadge domain="outboundPo" value={po.status} /></DataTable.Cell>
                                            <DataTable.Cell className="text-right">
                                                {po.status === 'pending' && !isKetuaLogistik ? (
                                                    <div className="flex items-center justify-end gap-1">
                                                        <Link href={route('logistik.outbound-pos.edit', po.id)} aria-label={`Edit Outbound PO ${po.po_number}`} className={buttonClasses({ variant: 'ghost', size: 'icon' })}>
                                                            <Pencil aria-hidden="true" />
                                                        </Link>
                                                        <Button variant="ghost" size="icon" aria-label={`Konfirmasi terima barang ${po.po_number}`} disabled={processing} onClick={() => setConfirmPo(po)} className="text-status-success-fg hover:bg-status-success-bg hover:text-status-success-fg">
                                                            <PackageCheck aria-hidden="true" />
                                                        </Button>
                                                    </div>
                                                ) : po.status === 'completed' ? (
                                                    <span className="inline-flex items-center gap-1 text-body-sm text-ink-muted"><CheckCircle2 aria-hidden="true" className="size-4 text-status-success-dot" /> Diterima</span>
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
                open={!!confirmPo}
                onOpenChange={(open) => !open && !processing && setConfirmPo(null)}
                title="Konfirmasi Terima Barang"
                description="Apakah Anda yakin Vendor telah menyelesaikan pesanannya dan barang telah diterima dengan baik? Aksi ini tidak dapat dibatalkan."
                confirmLabel="Ya, Sudah Diterima"
                loading={processing}
                onConfirm={handleConfirm}
            >
                {confirmPo && (
                    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-lg border border-line bg-canvas p-4 text-body-sm">
                        <dt className="text-ink-muted">PO Vendor</dt><dd className="text-right"><DocNumber value={confirmPo.po_number} /></dd>
                        <dt className="text-ink-muted">Vendor</dt><dd className="text-right font-medium text-ink">{confirmPo.vendor?.name}</dd>
                        <dt className="text-ink-muted">Job Sheet</dt><dd className="text-right"><DocNumber value={confirmPo.job_sheet?.job_sheet_number} /></dd>
                        <dt className="text-ink-muted">Nilai</dt><dd className="text-right font-medium text-ink"><Money value={confirmPo.amount} /></dd>
                        <dt className="col-span-2 border-t border-line pt-2 text-ink-secondary">Setelah dikonfirmasi: PO berstatus <strong className="font-medium text-ink">Selesai Diterima</strong> dan Job Sheet terkait menjadi <strong className="font-medium text-ink">Selesai</strong>, lalu masuk antrean Surat Jalan.</dt>
                    </dl>
                )}
            </ConfirmDialog>
        </AuthenticatedLayout>
    );
}
