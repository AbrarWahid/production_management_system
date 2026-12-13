import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage } from '@inertiajs/react';
import { buttonVariants } from '@/components/primitives/button';
import { ArrowRight, FileText, Pencil, Printer, SearchX, Truck } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/primitives/table';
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
                                        <Link href={route('logistik.delivery-orders.create', job.id)} className={buttonVariants({ size: 'lg' })}>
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
                            <Table className="min-w-3xl">
                                <TableHeader>
                                    <TableRow className="hover:bg-transparent">
                                        <TableHead>Tujuan (Customer)</TableHead>
                                        <TableHead>No DO</TableHead>
                                        <TableHead>No SPK (Ref)</TableHead>
                                        <TableHead>Tanggal Kirim</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead className="text-right">Aksi</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredDos.map((doItem) => (
                                        <TableRow key={doItem.id}>
                                            <TableCell className="font-medium text-ink">{doItem.job_sheet?.purchase_order?.quotation?.inquiry?.customer?.name}</TableCell>
                                            <TableCell><DocNumber value={doItem.do_number} /></TableCell>
                                            <TableCell><DocNumber value={doItem.job_sheet?.job_sheet_number} className="text-ink-muted" /></TableCell>
                                            <TableCell className="text-ink-secondary"><DateText value={doItem.delivery_date} /></TableCell>
                                            <TableCell><StatusBadge domain="deliveryOrder" value={doItem.status} /></TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1">
                                                    {!isKetuaLogistik && (
                                                        <Link href={route('logistik.delivery-orders.edit', doItem.id)} aria-label={`Edit DO ${doItem.do_number}`} className={buttonVariants({ variant: 'ghost', size: 'icon' })}>
                                                            <Pencil aria-hidden="true" />
                                                        </Link>
                                                    )}
                                                    <a href={route('delivery-orders.print', doItem.id)} target="_blank" rel="noreferrer" aria-label={`Cetak DO ${doItem.do_number}`} className={buttonVariants({ variant: 'ghost', size: 'icon' })}>
                                                        <Printer aria-hidden="true" />
                                                    </a>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </Section>
            </div>
        </AuthenticatedLayout>
    );
}
