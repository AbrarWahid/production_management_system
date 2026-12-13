import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, useForm } from '@inertiajs/react';
import { Button, buttonVariants } from '@/components/primitives/button';
import { Input } from '@/components/primitives/input';
import { Label } from '@/components/primitives/label';
import { Banknote, CheckCircle2, Circle, Clock, CreditCard, Info, Paperclip, Printer, Receipt, SearchX } from 'lucide-react';
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/primitives/alert-dialog';
import { DateText, DocNumber, EmptyState, Money, PageHeader, SearchField, SegmentedFilter, StatusBadge } from '@/components/system';
import { cn } from '@/lib/utils';
import { useState } from 'react';

export default function Index({ invoices }) {
    const [selectedInvoice, setSelectedInvoice] = useState(null);
    const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const tabs = [
        { id: 'all', label: 'Semua' },
        { id: 'unpaid', label: 'Belum Dibayar' },
        { id: 'pending_verification', label: 'Menunggu Verifikasi' },
        { id: 'paid', label: 'Lunas' },
    ];

    const filteredInvoices = invoices.filter(invoice => {
        let matchesSearch = true;
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            matchesSearch = (invoice.invoice_number || '').toLowerCase().includes(q) ||
                            (invoice.job_sheet?.purchase_order?.po_number || '').toLowerCase().includes(q) ||
                            (invoice.job_sheet?.purchase_order?.quotation?.inquiry?.request_type || '').toLowerCase().includes(q);
        }

        let matchesStatus = true;
        if (statusFilter === 'unpaid') matchesStatus = ['unpaid', 'dp_paid', 'dp_payment_failed', 'payment_failed'].includes(invoice.status);
        if (statusFilter === 'pending_verification') matchesStatus = ['pending_dp_verification', 'pending_verification'].includes(invoice.status);
        if (statusFilter === 'paid') matchesStatus = invoice.status === 'paid';

        return matchesSearch && matchesStatus;
    });
    
    const { data, setData, post, processing, reset, errors } = useForm({
        payment_method_preference: 'Transfer',
        payment_proof: null
    });

    const getPaymentMethod = (invoice) => {
        return invoice?.job_sheet?.purchase_order?.quotation?.inquiry?.details?.terms_of_payment
            || invoice?.payment_method_preference
            || 'Transfer';
    };

    const isDpPaymentStage = (invoice) => {
        if (!invoice) return false;
        return Number(invoice.down_payment || 0) > 0 && ['unpaid', 'dp_payment_failed'].includes(invoice.status);
    };

    const openPaymentModal = (invoice) => {
        const chosenMethod = getPaymentMethod(invoice);
        setSelectedInvoice(invoice);
        setData({
            payment_method_preference: chosenMethod,
            payment_proof: null,
        });
        setIsPaymentModalOpen(true);
    };

    const submitPayment = (e) => {
        e.preventDefault();
        post(route('customer.invoices.pay', selectedInvoice.id), {
            onSuccess: () => {
                setIsPaymentModalOpen(false);
                setSelectedInvoice(null);
            }
        });
    };

    const tabCount = (id) => invoices.filter((invoice) => (
        id === 'all' ? true
            : id === 'unpaid' ? ['unpaid', 'dp_paid', 'dp_payment_failed', 'payment_failed'].includes(invoice.status)
                : id === 'pending_verification' ? ['pending_dp_verification', 'pending_verification'].includes(invoice.status)
                    : invoice.status === 'paid'
    )).length;
    const dueAmount = (invoice) => Number(isDpPaymentStage(invoice) ? invoice?.down_payment : (invoice?.grand_total || invoice?.amount || 0));
    const proofLink = (path, label) => (
        <a href={`/storage/${path}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-body-sm font-medium text-signal underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40">
            <Paperclip aria-hidden="true" className="size-4" /> {label}
        </a>
    );

    return (
        <CustomerLayout>
            <Head title="Invoices" />

            <div className="space-y-stack">
                <PageHeader
                    eyebrow="Langkah 4 · Tagihan"
                    title="Tagihan & Pembayaran"
                    description="Bayar tagihan sesuai tahapnya, lalu unggah bukti transfer. Tim Finance akan memverifikasi dan menerbitkan kuitansi setelah pembayaran dikonfirmasi."
                />

                {invoices.length === 0 ? (
                    <EmptyState icon={Receipt} title="Belum ada tagihan." description="Invoice akan muncul di sini setelah barang atau layanan Anda dikirim." />
                ) : (
                    <>
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <SegmentedFilter label="Filter status tagihan" value={statusFilter} onChange={setStatusFilter} options={tabs.map((tab) => ({ value: tab.id, label: tab.label, count: tabCount(tab.id) }))} />
                            <SearchField value={searchQuery} onChange={setSearchQuery} label="Cari tagihan" placeholder="Cari No. Invoice / PO..." />
                        </div>

                        {filteredInvoices.length === 0 ? (
                            <EmptyState variant="plain" icon={SearchX} title="Tidak ada invoice yang sesuai dengan filter/pencarian Anda." />
                        ) : (
                            <ul className="grid gap-panel-gap md:grid-cols-2 xl:grid-cols-3">
                                {filteredInvoices.map((invoice) => {
                                    const hasDp = Number(invoice.down_payment || 0) > 0;
                                    const failed = ['payment_failed', 'dp_payment_failed'].includes(invoice.status);
                                    const payable = ['unpaid', 'dp_paid', 'dp_payment_failed', 'payment_failed'].includes(invoice.status);
                                    const waiting = invoice.status === 'pending_verification' || invoice.status === 'pending_dp_verification';
                                    return (
                                        <li key={invoice.id}>
                                            <article aria-label={`Invoice ${invoice.invoice_number}`} className={cn('flex h-full flex-col gap-5 rounded-xl border bg-surface p-5', failed ? 'border-status-danger-line' : payable ? 'border-status-warning-line' : 'border-line')}>
                                                <div className="flex flex-wrap items-start justify-between gap-3">
                                                    <div className="min-w-0 space-y-1">
                                                        <p className="eyebrow text-ink-muted">No. Invoice</p>
                                                        <DocNumber value={invoice.invoice_number} className="text-heading-3" />
                                                    </div>
                                                    <StatusBadge domain="invoice" value={invoice.status} audience="customer" context={{ hasDownPayment: hasDp }} />
                                                </div>

                                                <dl className="grid grid-cols-2 gap-3 text-body-sm">
                                                    <div><dt className="text-caption text-ink-muted">No. PO</dt><dd><DocNumber value={invoice.job_sheet?.purchase_order?.po_number} placeholder="-" /></dd></div>
                                                    <div><dt className="text-caption text-ink-muted">Tanggal</dt><dd className="text-ink"><DateText value={invoice.date || invoice.created_at} /></dd></div>
                                                    <div className="col-span-2"><dt className="text-caption text-ink-muted">Metode Pembayaran</dt><dd className="text-ink">{getPaymentMethod(invoice) === 'COD' ? 'Cash on Delivery (COD)' : 'Transfer Bank'}</dd></div>
                                                </dl>

                                                <div className="space-y-1 rounded-lg bg-canvas p-4">
                                                    <p className="text-caption text-ink-muted">{hasDp ? (isDpPaymentStage(invoice) ? 'Tagihan Tahap 1 (DP)' : 'Tagihan Tahap 2 (Sisa)') : 'Total Tagihan'}</p>
                                                    <p className="text-display-lg text-ink"><Money value={dueAmount(invoice)} /></p>
                                                </div>

                                                {hasDp && (
                                                    <ol aria-label="Tahap pembayaran" className="space-y-2 text-body-sm">
                                                        {[
                                                            { done: ['dp_paid', 'pending_verification', 'paid'].includes(invoice.status), label: 'Tahap 1: Uang Muka (DP)', amount: invoice.down_payment, proof: invoice.dp_proof_path && proofLink(invoice.dp_proof_path, 'Bukti 1 (DP)') },
                                                            { done: invoice.status === 'paid', label: 'Tahap 2: Sisa Pelunasan', amount: invoice.grand_total || invoice.amount, proof: invoice.payment_proof_path && proofLink(invoice.payment_proof_path, 'Bukti 2 (Pelunasan)') },
                                                        ].map((step) => (
                                                            <li key={step.label} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line pb-2 last:border-0">
                                                                <span className="flex items-center gap-2 text-ink">
                                                                    {step.done ? <CheckCircle2 aria-hidden="true" className="size-4 text-status-success-dot" /> : <Circle aria-hidden="true" className="size-4 text-ink-subtle" />}
                                                                    {step.label}<span className="sr-only">{step.done ? ' (selesai)' : ' (belum)'}</span>
                                                                </span>
                                                                <Money value={step.amount} className="font-medium text-ink" />
                                                                {step.proof && <span className="w-full">{step.proof}</span>}
                                                            </li>
                                                        ))}
                                                    </ol>
                                                )}
                                                {!hasDp && invoice.payment_proof_path && proofLink(invoice.payment_proof_path, 'Bukti Pembayaran')}

                                                {failed && (
                                                    <p role="alert" className="flex items-start gap-2 rounded-lg border border-status-danger-line bg-status-danger-bg p-3 text-body-sm text-status-danger-fg">
                                                        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                                                        {invoice.status === 'dp_payment_failed'
                                                            ? 'Bukti pembayaran DP Anda ditolak. Silakan unggah ulang bukti DP yang valid.'
                                                            : 'Bukti pembayaran pelunasan Anda ditolak. Silakan unggah bukti yang valid.'}
                                                    </p>
                                                )}

                                                {waiting && (
                                                    <p role="status" className="flex items-center gap-2 rounded-lg border border-status-info-line bg-status-info-bg p-3 text-body-sm text-status-info-fg">
                                                        <Clock aria-hidden="true" className="size-4 shrink-0" />
                                                        {invoice.status === 'pending_dp_verification' ? 'Menunggu Verifikasi DP (Finance)' : 'Menunggu Verifikasi Pelunasan'}
                                                    </p>
                                                )}

                                                <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-4">
                                                    <a href={route('invoices.print', invoice.id)} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'flex-1')}>
                                                        <Printer aria-hidden="true" /> Cetak Invoice
                                                    </a>
                                                    {invoice.status === 'paid' && invoice.receipt && (
                                                        <a href={route('receipts.print', invoice.receipt.id)} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'flex-1')}>
                                                            <Receipt aria-hidden="true" /> Lihat Kuitansi Lunas
                                                        </a>
                                                    )}
                                                    {payable && (
                                                        <Button size="lg" variant={failed ? 'danger' : 'default'} className="h-11 w-full" onClick={() => openPaymentModal(invoice)}>
                                                            {invoice.status === 'dp_payment_failed'
                                                                ? 'Unggah Ulang Bukti DP'
                                                                : invoice.status === 'payment_failed'
                                                                    ? 'Unggah Ulang Bukti Pelunasan'
                                                                    : hasDp
                                                                        ? (isDpPaymentStage(invoice) ? '1. Bayar Uang Muka / DP' : '2. Bayar Sisa Pelunasan')
                                                                        : 'Bayar Sekarang'}
                                                        </Button>
                                                    )}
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

            <AlertDialog open={isPaymentModalOpen} onOpenChange={setIsPaymentModalOpen}>
                <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {Number(selectedInvoice?.down_payment || 0) > 0
                                ? (isDpPaymentStage(selectedInvoice)
                                    ? 'Tahap 1: Pembayaran Uang Muka (DP)'
                                    : 'Tahap 2: Pembayaran Sisa Pelunasan')
                                : 'Pembayaran Invoice'}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            Konfirmasi pembayaran untuk tagihan <strong className="font-medium text-ink">{selectedInvoice?.invoice_number}</strong> sebesar{' '}
                            <strong className="font-medium text-ink">Rp {dueAmount(selectedInvoice).toLocaleString('id-ID')}</strong>
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <form onSubmit={submitPayment} className="space-y-4">
                        <div className="flex items-center gap-3 rounded-lg border border-line bg-canvas p-3">
                            {data.payment_method_preference === 'Transfer' ? <CreditCard aria-hidden="true" className="size-5 text-signal" /> : <Banknote aria-hidden="true" className="size-5 text-signal" />}
                            <div>
                                <p className="text-caption text-ink-muted">Metode Pembayaran (Sesuai Pengajuan)</p>
                                <p className="font-medium text-ink">{data.payment_method_preference === 'Transfer' ? 'Transfer Bank' : 'Cash on Delivery (COD)'}</p>
                                <p className="text-caption text-ink-muted">Metode pembayaran ini mengikuti pilihan saat pengajuan layanan (RFQ)</p>
                            </div>
                        </div>

                        {data.payment_method_preference === 'Transfer' && (
                            <>
                                <div className="space-y-1 rounded-lg border border-status-info-line bg-status-info-bg p-3 text-body-sm text-status-info-fg">
                                    <p className="font-medium">Instruksi Transfer Bank BRI</p>
                                    <p className="numeric text-heading-3">04050 100177 8303</p>
                                    <p>Atas Nama: <strong className="font-medium">RPL 022 BLU Polman Bdg Utk Ops P2KR</strong></p>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="proof" className="text-body-sm font-medium text-ink">
                                        {Number(selectedInvoice?.down_payment || 0) > 0
                                            ? (isDpPaymentStage(selectedInvoice)
                                                ? 'Upload Bukti Transfer ke-1 (Uang Muka / DP) '
                                                : 'Upload Bukti Transfer ke-2 (Pelunasan Sisa) ')
                                            : 'Upload Bukti Transfer '}
                                        <span aria-hidden="true" className="text-status-danger-fg">*</span>
                                    </Label>
                                    <Input
                                        id="proof"
                                        type="file"
                                        aria-invalid={errors.payment_proof ? true : undefined}
                                        aria-describedby={['proof-hint', errors.payment_proof && 'payment_proof-error'].filter(Boolean).join(' ')}
                                        accept="image/png, image/jpeg, image/jpg, application/pdf"
                                        onChange={e => setData('payment_proof', e.target.files[0])}
                                        required
                                        className="h-11 py-2"
                                    />
                                    <p id="proof-hint" className="text-caption text-ink-muted">PNG, JPG, atau PDF, maksimal 10 MB.</p>
                                    {errors.payment_proof && <p id="payment_proof-error" role="alert" className="text-body-sm text-status-danger-fg">{errors.payment_proof}</p>}
                                </div>
                            </>
                        )}

                        {data.payment_method_preference === 'COD' && (
                            <p className="rounded-lg border border-line bg-canvas p-3 text-body-sm text-ink-secondary">
                                Pembayaran tunai akan dilakukan di tempat saat serah terima barang atau di loket operasional. Klik <strong className="font-medium text-ink">Konfirmasi COD</strong> untuk mencatatkan pembayaran.
                            </p>
                        )}

                        <p className="text-caption text-ink-muted">Status tagihan baru berubah setelah tim Finance memverifikasi pembayaran Anda.</p>

                        <AlertDialogFooter>
                            <Button type="button" variant="outline" size="lg" onClick={() => setIsPaymentModalOpen(false)}>Batal</Button>
                            <Button type="submit" size="lg" loading={processing}>
                                {!processing && (data.payment_method_preference === 'Transfer' ? <Receipt aria-hidden="true" /> : <Banknote aria-hidden="true" />)}
                                {data.payment_method_preference === 'Transfer'
                                    ? (Number(selectedInvoice?.down_payment || 0) > 0
                                        ? (isDpPaymentStage(selectedInvoice) ? 'Kirim Bukti DP' : 'Kirim Bukti Pelunasan')
                                        : 'Kirim Bukti Transfer')
                                    : (Number(selectedInvoice?.down_payment || 0) > 0
                                        ? (isDpPaymentStage(selectedInvoice) ? 'Konfirmasi COD (DP)' : 'Konfirmasi COD (Pelunasan)')
                                        : 'Konfirmasi COD')}
                            </Button>
                        </AlertDialogFooter>
                    </form>
                </AlertDialogContent>
            </AlertDialog>
        </CustomerLayout>
    );
}
