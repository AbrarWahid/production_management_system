import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage } from '@inertiajs/react';
import { buttonClasses } from '@/components/system/Button';
import { ArrowRight, FileText, Pencil, Printer, SearchX, Truck } from 'lucide-react';
import DataTable from '@/components/system/DataTable';
import { DateText, DocNumber, EmptyState, PageHeader, QueueRow, SearchField, Section, StatusBadge } from '@/components/system';
import { useState } from 'react';

export default function Index({ pendingJobSheets, completedDos }) {
    const [searchQuery, setSearchQuery] = useState('');

    const filteredDos = completedDos.filter(doItem => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (doItem.do_number || '').toLowerCase().includes(q) ||
               (doItem.job_sheet?.job_sheet_number || '').toLowerCase().includes(q) ||
               (doItem.job_sheet?.purchase_order?.quotation?.inquiry?.customer?.name || '').toLowerCase().includes(q);
    });

    const { auth } = usePage().props;
    const isKetuaLogistik = auth.user.role === 'ketua_logistik';

    return (
        <AuthenticatedLayout>
            <Head title="Pengiriman (DO) - Logistik" />

            <div className="mx-auto max-w-content space-y-stack px-gutter py-8">
                <PageHeader
                    eyebrow="Logistik · Surat Jalan"
                    title="Pengiriman (Delivery Orders)"
                    description="Terbitkan Surat Jalan untuk Job Sheet yang produksinya sudah selesai, baik Inhouse maupun dari vendor."
                />

                <Section title="Siap Kirim (Antrean DO)" icon={FileText} description={`${pendingJobSheets.length} Job Sheet selesai menunggu Surat Jalan`}>
                    {pendingJobSheets.length === 0 ? (
                        <EmptyState icon={FileText} title="Belum ada Delivery Order yang perlu diproses." />
                    ) : (
                        <div className="space-y-3">
                            {pendingJobSheets.map(job => (
                                <QueueRow
                                    key={job.id}
                                    eyebrow={job.purchase_order?.quotation?.inquiry?.customer?.name}
                                    status={<StatusBadge domain="executionType" value={job.execution_type === 'inhouse' ? 'inhouse' : 'outhouse'} />}
                                    meta={[<>Ref SPK: <DocNumber value={job.job_sheet_number} /></>]}
                                    title={job.purchase_order?.quotation?.inquiry?.request_type}
                                    description={job.purchase_order?.quotation?.inquiry?.description || 'Tidak ada deskripsi spesifik yang diberikan.'}
                                    actions={!isKetuaLogistik && (
                                        <Link href={route('logistik.delivery-orders.create', job.id)} className={buttonClasses({ size: 'lg' })}>
                                            Buat DO <ArrowRight aria-hidden="true" data-icon="inline-end" />
                                        </Link>
                                    )}
                                />
                            ))}
                        </div>
                    )}
                </Section>

                <Section
                    title="Riwayat Delivery Order"
                    icon={Truck}
                    actions={<SearchField value={searchQuery} onChange={setSearchQuery} label="Cari delivery order" placeholder="Cari No. DO atau Customer..." />}
                >
                    {completedDos.length === 0 ? (
                        <EmptyState icon={FileText} title="Belum ada riwayat dokumen Delivery Order." />
                    ) : filteredDos.length === 0 ? (
                        <EmptyState variant="plain" icon={SearchX} title="Tidak ditemukan Delivery Order untuk pencarian tersebut." />
                    ) : (
                        <div className="overflow-hidden rounded-lg border border-line bg-surface">
                            <DataTable className="min-w-3xl">
                                <DataTable.Header>
                                    <DataTable.Row className="hover:bg-transparent">
                                        <DataTable.Head>Tujuan (Customer)</DataTable.Head>
                                        <DataTable.Head>No DO</DataTable.Head>
                                        <DataTable.Head>No SPK (Ref)</DataTable.Head>
                                        <DataTable.Head>Tanggal Kirim</DataTable.Head>
                                        <DataTable.Head>Status</DataTable.Head>
                                        <DataTable.Head className="text-right">Aksi</DataTable.Head>
                                    </DataTable.Row>
                                </DataTable.Header>
                                <DataTable.Body>
                                    {filteredDos.map((doItem) => (
                                        <DataTable.Row key={doItem.id}>
                                            <DataTable.Cell className="font-medium text-ink">{doItem.job_sheet?.purchase_order?.quotation?.inquiry?.customer?.name}</DataTable.Cell>
                                            <DataTable.Cell><DocNumber value={doItem.do_number} /></DataTable.Cell>
                                            <DataTable.Cell><DocNumber value={doItem.job_sheet?.job_sheet_number} className="text-ink-muted" /></DataTable.Cell>
                                            <DataTable.Cell className="text-ink-secondary"><DateText value={doItem.delivery_date} /></DataTable.Cell>
                                            <DataTable.Cell><StatusBadge domain="deliveryOrder" value={doItem.status} /></DataTable.Cell>
                                            <DataTable.Cell className="text-right">
                                                <div className="flex items-center justify-end gap-1">
                                                    {!isKetuaLogistik && (
                                                        <Link href={route('logistik.delivery-orders.edit', doItem.id)} aria-label={`Edit DO ${doItem.do_number}`} className={buttonClasses({ variant: 'ghost', size: 'icon' })}>
                                                            <Pencil aria-hidden="true" />
                                                        </Link>
                                                    )}
                                                    <a href={route('delivery-orders.print', doItem.id)} target="_blank" rel="noreferrer" aria-label={`Cetak DO ${doItem.do_number}`} className={buttonClasses({ variant: 'ghost', size: 'icon' })}>
                                                        <Printer aria-hidden="true" />
                                                    </a>
                                                </div>
                                            </DataTable.Cell>
                                        </DataTable.Row>
                                    ))}
                                </DataTable.Body>
                            </DataTable>
                        </div>
                    )}
                </Section>
            </div>
        </AuthenticatedLayout>
    );
}
