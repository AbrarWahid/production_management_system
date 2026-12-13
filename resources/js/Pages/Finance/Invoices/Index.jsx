import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage } from '@inertiajs/react';
import { buttonVariants } from '@/components/primitives/button';
import { ArrowRight, FileText, Printer, Receipt, SearchX } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/primitives/table';
import { DocNumber, EmptyState, Money, PageHeader, QueueRow, SearchField, Section, SegmentedFilter, StatusBadge } from '@/components/system';
import { invoiceSettlementOf } from '@/lib/status';
import { useState } from 'react';

export default function Index({ pendingInvoices, completedInvoices }) {
    const { auth } = usePage().props;
    const isKetuaFinance = auth.user.role === 'ketua_finance';
    const [searchQuery, setSearchQuery] = useState('');
    const [settlement, setSettlement] = useState('all');

    const countOf = (value) => completedInvoices.filter((inv) => invoiceSettlementOf(inv.status) === value).length;

    const filteredInvoices = completedInvoices.filter(inv => {
        if (settlement !== 'all' && invoiceSettlementOf(inv.status) !== settlement) return false;
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (inv.invoice_number || '').toLowerCase().includes(q) ||
               (inv.job_sheet?.purchase_order?.quotation?.inquiry?.customer?.name || '').toLowerCase().includes(q) ||
               (inv.job_sheet?.delivery_order?.do_number || '').toLowerCase().includes(q);
    });

    return (
        <AuthenticatedLayout>
            <Head title="Invoicing - Finance" />

            <div className="mx-auto max-w-content space-y-stack px-gutter py-8">
                <PageHeader
                    eyebrow="Finance"
                    title="Invoice"
                    description="Terbitkan tagihan untuk pesanan yang Surat Jalannya sudah terbit, lalu pantau status pelunasannya."
                />

                <Section title="Antrean Invoice" icon={FileText} description={`${pendingInvoices.length} pesanan siap dibuatkan Invoice`}>
                    {pendingInvoices.length === 0 ? (
                        <EmptyState icon={FileText} title="Belum ada Pesanan yang siap dibuatkan Invoice." />
                    ) : (
                        <div className="space-y-3">
                            {pendingInvoices.map(job => (
                                <QueueRow
                                    key={job.id}
                                    eyebrow={job.purchase_order?.quotation?.inquiry?.customer?.name}
                                    meta={[
                                        <>Ref DO: <DocNumber value={job.delivery_order?.do_number} /></>,
                                        <>Ref PO: <DocNumber value={job.purchase_order?.po_number} /></>,
                                    ]}
                                    title={job.purchase_order?.quotation?.inquiry?.request_type}
                                    description={job.purchase_order?.quotation?.inquiry?.description || 'Tidak ada deskripsi spesifik yang diberikan.'}
                                    actions={
                                        <>
                                            <a
                                                href={route('delivery-orders.print', job.delivery_order?.id)}
                                                target="_blank"
                                                rel="noreferrer"
                                                aria-label={`Lihat Surat Jalan ${job.delivery_order?.do_number ?? ''}`}
                                                className={buttonVariants({ variant: 'outline', size: 'icon-lg' })}
                                            >
                                                <Printer aria-hidden="true" />
                                            </a>
                                            {!isKetuaFinance && (
                                                <Link href={route('finance.invoices.create', job.id)} className={buttonVariants({ size: 'lg' })}>
                                                    Buat Invoice <ArrowRight aria-hidden="true" data-icon="inline-end" />
                                                </Link>
                                            )}
                                        </>
                                    }
                                />
                            ))}
                        </div>
                    )}
                </Section>

                <Section
                    title="Riwayat Invoice"
                    icon={Receipt}
                    actions={
                        <>
                            <SegmentedFilter
                                label="Filter status pelunasan"
                                value={settlement}
                                onChange={setSettlement}
                                options={[
                                    { value: 'all', label: 'Semua', count: completedInvoices.length },
                                    { value: 'open', label: 'Belum Lunas', count: countOf('open') },
                                    { value: 'paid', label: 'Lunas', count: countOf('paid') },
                                ]}
                            />
                            <SearchField
                                value={searchQuery}
                                onChange={setSearchQuery}
                                label="Cari invoice"
                                placeholder="Cari No. Invoice/Customer..."
                            />
                        </>
                    }
                >
                    {completedInvoices.length === 0 ? (
                        <EmptyState icon={FileText} title="Belum ada Invoice yang diterbitkan." />
                    ) : filteredInvoices.length === 0 ? (
                        <EmptyState variant="plain" icon={SearchX} title="Tidak ditemukan riwayat Invoice untuk pencarian tersebut." />
                    ) : (
                        <div className="overflow-hidden rounded-lg border border-line bg-surface">
                            <Table className="min-w-3xl">
                                <TableHeader>
                                    <TableRow className="hover:bg-transparent">
                                        <TableHead>Tujuan (Customer)</TableHead>
                                        <TableHead>No Invoice</TableHead>
                                        <TableHead>No DO (Ref)</TableHead>
                                        <TableHead className="text-right">Grand Total</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead className="text-right">Aksi</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredInvoices.map((inv) => (
                                        <TableRow key={inv.id}>
                                            <TableCell className="font-medium text-ink">
                                                {inv.job_sheet?.purchase_order?.quotation?.inquiry?.customer?.name}
                                            </TableCell>
                                            <TableCell><DocNumber value={inv.invoice_number} /></TableCell>
                                            <TableCell><DocNumber value={inv.job_sheet?.delivery_order?.do_number} className="text-ink-muted" /></TableCell>
                                            <TableCell className="text-right font-medium"><Money value={inv.grand_total} /></TableCell>
                                            <TableCell>
                                                <StatusBadge domain="invoiceSettlement" value={invoiceSettlementOf(inv.status)} />
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <a
                                                    href={route('invoices.print', inv.id)}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    aria-label={`Cetak Invoice ${inv.invoice_number}`}
                                                    className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
                                                >
                                                    <Printer aria-hidden="true" />
                                                </a>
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
