import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, router, usePage } from '@inertiajs/react';
import Button, { buttonClasses } from '@/components/system/Button';
import { ArrowRight, CheckCircle2, FileText, Paperclip, Printer, ReceiptText, SearchX, XCircle } from 'lucide-react';
import DataTable from '@/components/system/DataTable';
import { ConfirmDialog, DateText, DocNumber, EmptyState, Money, PageHeader, QueueRow, SearchField, Section, SegmentedFilter, StatusBadge } from '@/components/system';
import { useState } from 'react';

const ACTIONABLE = ['pending_dp_verification', 'pending_verification'];

const proofLinkClass = 'inline-flex min-h-8 items-center gap-1 rounded-sm text-caption font-medium text-signal underline underline-offset-2 outline-none hover:text-signal-hover focus-visible:focus-ring';

export default function Index({ pendingInvoices, receipts }) {
    const { auth } = usePage().props;
    const isKetuaFinance = auth.user.role === 'ketua_finance';
    const [searchQuery, setSearchQuery] = useState('');
    const [queueFilter, setQueueFilter] = useState('all');
    const [pending, setPending] = useState(null);
    const [processing, setProcessing] = useState(false);

    const filteredReceipts = receipts.filter(rec => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (rec.invoice?.invoice_number || '').toLowerCase().includes(q) ||
               (rec.received_from || '').toLowerCase().includes(q);
    });

    const actionableCount = pendingInvoices.filter((inv) => ACTIONABLE.includes(inv.status)).length;
    const queue = pendingInvoices.filter((inv) => queueFilter === 'all'
        || (queueFilter === 'action' ? ACTIONABLE.includes(inv.status) : !ACTIONABLE.includes(inv.status)));

    const runPending = () => {
        if (!pending || processing) return;
        router.post(route(pending.route, pending.invoice.id), {}, {
            onStart: () => setProcessing(true),
            onFinish: () => { setProcessing(false); setPending(null); },
        });
    };

    return (
        <AuthenticatedLayout>
            <Head title="Kuitansi - Finance" />

            <div className="mx-auto max-w-content space-y-stack px-gutter py-8">
                <PageHeader
                    eyebrow="Finance"
                    title="Kuitansi"
                    description="Verifikasi bukti pembayaran customer (DP dan pelunasan), lalu terbitkan kuitansi resmi."
                />

                <Section
                    title="Antrean Kuitansi"
                    icon={FileText}
                    description={`${actionableCount} perlu diverifikasi · ${pendingInvoices.length - actionableCount} menunggu customer`}
                    actions={pendingInvoices.length > 0 && (
                        <SegmentedFilter
                            label="Filter antrean kuitansi"
                            value={queueFilter}
                            onChange={setQueueFilter}
                            options={[
                                { value: 'all', label: 'Semua', count: pendingInvoices.length },
                                { value: 'action', label: 'Perlu Verifikasi', count: actionableCount },
                                { value: 'waiting', label: 'Menunggu Customer', count: pendingInvoices.length - actionableCount },
                            ]}
                        />
                    )}
                >
                    {pendingInvoices.length === 0 ? (
                        <EmptyState icon={FileText} title="Belum ada Pembayaran yang perlu diproses." />
                    ) : queue.length === 0 ? (
                        <EmptyState variant="plain" icon={SearchX} title="Tidak ada antrean untuk filter ini." />
                    ) : (
                        <div className="space-y-3">
                            {queue.map(inv => {
                                const hasDp = Number(inv.down_payment || 0) > 0;
                                return (
                                    <QueueRow
                                        key={inv.id}
                                        eyebrow={inv.job_sheet?.purchase_order?.quotation?.inquiry?.customer?.name}
                                        status={<StatusBadge domain="invoice" value={inv.status} />}
                                        meta={[
                                            <>Ref Invoice: <DocNumber value={inv.invoice_number} /></>,
                                            hasDp
                                                ? <>DP: <Money value={inv.down_payment} /> • Sisa: <Money value={inv.grand_total} /></>
                                                : <>Tagihan: <Money value={inv.grand_total} /></>,
                                            inv.payment_method_preference && <>Opsi: {inv.payment_method_preference}</>,
                                        ]}
                                        title={inv.job_sheet?.purchase_order?.quotation?.inquiry?.request_type}
                                        description={
                                            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                                <span>Ref DO: <DocNumber value={inv.job_sheet?.delivery_order?.do_number} /> | PO: <DocNumber value={inv.job_sheet?.purchase_order?.po_number} /></span>
                                                {inv.dp_proof_path && (
                                                    <a href={route('files.invoice-proof', [inv.id, 'dp-proof'])} target="_blank" rel="noreferrer" className={proofLinkClass}>
                                                        <Paperclip aria-hidden="true" className="size-3" /> Bukti 1 (DP)
                                                    </a>
                                                )}
                                                {inv.payment_proof_path && (
                                                    <a href={route('files.invoice-proof', [inv.id, 'payment-proof'])} target="_blank" rel="noreferrer" className={proofLinkClass}>
                                                        <Paperclip aria-hidden="true" className="size-3" /> {inv.dp_proof_path ? 'Bukti 2 (Pelunasan)' : 'Bukti Transfer'}
                                                    </a>
                                                )}
                                            </span>
                                        }
                                        actions={!isKetuaFinance && (
                                            inv.status === 'pending_dp_verification' ? (
                                                <>
                                                    <Button variant="outline" size="lg" className="border-status-danger-line text-status-danger-fg hover:bg-status-danger-bg hover:text-status-danger-fg" onClick={() => setPending({ route: 'finance.receipts.reject', invoice: inv })}>
                                                        <XCircle aria-hidden="true" /> Tolak DP
                                                    </Button>
                                                    <Button size="lg" onClick={() => setPending({ route: 'finance.receipts.approve-dp', invoice: inv })}>
                                                        <CheckCircle2 aria-hidden="true" /> Verifikasi DP
                                                    </Button>
                                                </>
                                            ) : inv.status === 'pending_verification' ? (
                                                <Link href={route('finance.receipts.create', inv.id)} className={buttonClasses({ size: 'lg' })}>
                                                    Buat Kuitansi <ArrowRight aria-hidden="true" data-icon="inline-end" />
                                                </Link>
                                            ) : (
                                                <span className="text-body-sm text-ink-muted">
                                                    {inv.status === 'dp_paid' ? 'Menunggu Pelunasan Customer' : 'Menunggu Customer'}
                                                </span>
                                            )
                                        )}
                                    />
                                );
                            })}
                        </div>
                    )}
                </Section>

                <Section
                    title="Riwayat Kuitansi"
                    icon={ReceiptText}
                    actions={<SearchField value={searchQuery} onChange={setSearchQuery} label="Cari kuitansi" placeholder="Cari No. Invoice/Customer..." />}
                >
                    {receipts.length === 0 ? (
                        <EmptyState icon={FileText} title="Belum ada kuitansi yang diterbitkan." />
                    ) : filteredReceipts.length === 0 ? (
                        <EmptyState variant="plain" icon={SearchX} title="Tidak ditemukan riwayat kuitansi untuk pencarian tersebut." />
                    ) : (
                        <div className="overflow-hidden rounded-lg border border-line bg-surface">
                            <DataTable className="min-w-3xl">
                                <DataTable.Header>
                                    <DataTable.Row className="hover:bg-transparent">
                                        <DataTable.Head>Tujuan (Customer)</DataTable.Head>
                                        <DataTable.Head>No Invoice</DataTable.Head>
                                        <DataTable.Head>Tgl Diterbitkan</DataTable.Head>
                                        <DataTable.Head className="text-right">Nominal Diterima</DataTable.Head>
                                        <DataTable.Head>Metode</DataTable.Head>
                                        <DataTable.Head className="text-right">Aksi</DataTable.Head>
                                    </DataTable.Row>
                                </DataTable.Header>
                                <DataTable.Body>
                                    {filteredReceipts.map((rec) => (
                                        <DataTable.Row key={rec.id}>
                                            <DataTable.Cell className="font-medium text-ink">{rec.received_from}</DataTable.Cell>
                                            <DataTable.Cell><DocNumber value={rec.invoice?.invoice_number} /></DataTable.Cell>
                                            <DataTable.Cell className="text-ink-secondary"><DateText value={rec.created_at} /></DataTable.Cell>
                                            <DataTable.Cell className="text-right font-medium"><Money value={rec.amount} /></DataTable.Cell>
                                            <DataTable.Cell><StatusBadge tone="info" label={rec.payment_method} dot={false} /></DataTable.Cell>
                                            <DataTable.Cell className="text-right">
                                                <a
                                                    href={route('receipts.print', rec.id)}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    aria-label={`Cetak Kuitansi ${rec.invoice?.invoice_number ?? ''}`}
                                                    className={buttonClasses({ variant: 'ghost', size: 'icon' })}
                                                >
                                                    <Printer aria-hidden="true" />
                                                </a>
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
                open={!!pending}
                onOpenChange={(open) => !open && !processing && setPending(null)}
                tone={pending?.route === 'finance.receipts.reject' ? 'danger' : 'default'}
                title={pending?.route === 'finance.receipts.reject' ? 'Tolak bukti DP?' : 'Verifikasi pembayaran DP?'}
                description={pending && (
                    <>
                        Invoice <DocNumber value={pending.invoice.invoice_number} /> — DP <Money value={pending.invoice.down_payment} />.{' '}
                        {pending.route === 'finance.receipts.reject'
                            ? 'Customer akan diminta mengunggah ulang bukti DP.'
                            : 'Status invoice menjadi DP lunas dan customer dapat melanjutkan pelunasan.'}
                    </>
                )}
                confirmLabel={pending?.route === 'finance.receipts.reject' ? 'Ya, Tolak DP' : 'Ya, Verifikasi DP'}
                loading={processing}
                onConfirm={runPending}
            />
        </AuthenticatedLayout>
    );
}
