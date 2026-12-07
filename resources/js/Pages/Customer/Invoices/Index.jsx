import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Receipt, CreditCard, Wallet, Banknote, Loader2, Info, CalendarDays, FileText, Printer, Search, CheckCircle2, Paperclip } from 'lucide-react';
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogFooter,
} from "@/components/ui/alert-dialog";
import { useState } from 'react';
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Input } from "@/components/ui/input";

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

    const getStatusBadge = (status, invoice) => {
        const hasDp = Number(invoice?.down_payment || 0) > 0;
        switch(status) {
            case 'paid': return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 shrink-0">Lunas</span>;
            case 'pending_dp_verification': return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 shrink-0">Verifikasi DP</span>;
            case 'dp_paid': return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800 shrink-0">DP Lunas • Sisa Pelunasan</span>;
            case 'pending_verification': return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 shrink-0">Menunggu Verifikasi</span>;
            case 'unpaid': return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800 shrink-0">{hasDp ? 'Tahap 1: Bayar DP' : 'Belum Dibayar'}</span>;
            case 'dp_payment_failed': return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800 shrink-0">Bukti DP Ditolak</span>;
            case 'payment_failed': return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800 shrink-0">Pembayaran Ditolak</span>;
            default: return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-surface-sunken text-ink shrink-0">{status}</span>;
        }
    };

    return (
        <CustomerLayout>
            <Head title="Invoices" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {invoices.length === 0 ? (
                        <div className="p-10 text-center bg-surface rounded-lg border-2 border-line border-dashed">
                            <Receipt className="w-12 h-12 text-ink-subtle mx-auto mb-4" />
                            <p className="text-ink-muted font-medium text-base">Belum ada tagihan Invoice untuk Anda.</p>
                        </div>
                    ) : (
                        <>
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                                <h3 className="text-2xl font-bold text-ink flex items-center shrink-0">
                                    <Receipt className="w-6 h-6 inline-block mr-3 text-primary" />
                                    Daftar Tagihan (Invoice)
                                </h3>
                                <div className="flex flex-col xl:flex-row items-center gap-3 w-full xl:w-auto">
                                    <div className="flex flex-wrap bg-surface-sunken p-1 rounded-xl w-full xl:w-auto">
                                        {tabs.map(tab => (
                                            <button
                                                key={tab.id}
                                                onClick={() => setStatusFilter(tab.id)}
                                                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all shrink-0 ${
                                                    statusFilter === tab.id
                                                        ? 'bg-surface text-primary shadow-sm'
                                                        : 'text-ink-muted hover:text-ink-secondary'
                                                }`}
                                            >
                                                {tab.label}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="relative w-full sm:w-64">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
                                        <Input
                                            type="search"
                                            placeholder="Cari No. Invoice / PO..."
                                            className="pl-10 h-11 bg-surface rounded-xl border-line"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                        />
                                    </div>
                                </div>
                            </div>

                            {filteredInvoices.length === 0 ? (
                                <div className="p-8 text-center bg-surface rounded-lg border border-line">
                                    <p className="text-ink-muted font-medium">Tidak ada tagihan yang sesuai dengan filter/pencarian Anda.</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {filteredInvoices.map(invoice => (
                                        <div key={invoice.id} className="bg-surface rounded-lg border border-line shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden group">
                                            <div className="p-5 border-b border-line bg-canvas">
                                                <div className="flex items-center justify-between gap-3 mb-3">
                                                    <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                                        <Receipt className="w-5 h-5" />
                                                    </div>
                                                    {getStatusBadge(invoice.status, invoice)}
                                                </div>
                                                <div>
                                                    <p className="text-xs font-bold text-ink-muted uppercase tracking-wider mb-0.5">NO. INVOICE</p>
                                                    <p className="font-bold text-ink text-base">{invoice.invoice_number}</p>
                                                </div>
                                            </div>
                                            <div className="p-5 space-y-4">
                                                <div className="grid grid-cols-2 gap-4">
                                                    <div>
                                                        <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1">Ref PO</p>
                                                        <p className="font-medium text-ink flex items-center gap-1.5 text-sm">
                                                            <FileText className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                                                            {invoice.job_sheet?.purchase_order?.po_number || '-'}
                                                        </p>
                                                    </div>
                                                    <div>
                                                        <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1">Tanggal Invoice</p>
                                                        <p className="font-medium text-ink flex items-center gap-1.5 text-sm">
                                                            <CalendarDays className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                                                            {new Date(invoice.date || invoice.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                                                        </p>
                                                    </div>
                                                </div>

                                                {Number(invoice.down_payment || 0) > 0 && (
                                                    <div className="p-3.5 rounded-xl bg-canvas border border-slate-200/80 space-y-2 text-xs">
                                                        <div className="flex items-center justify-between">
                                                            <span className="font-semibold text-ink-secondary flex items-center gap-1.5">
                                                                {['dp_paid', 'pending_verification', 'paid'].includes(invoice.status) ? (
                                                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                                                ) : (
                                                                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                                                                )}
                                                                Tahap 1: Uang Muka (DP)
                                                            </span>
                                                            <span className="font-bold text-ink">
                                                                Rp {Number(invoice.down_payment).toLocaleString('id-ID')}
                                                            </span>
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <span className="font-semibold text-ink-secondary flex items-center gap-1.5">
                                                                {invoice.status === 'paid' ? (
                                                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                                                ) : (
                                                                    <span className="w-2 h-2 rounded-full bg-slate-300 shrink-0" />
                                                                )}
                                                                Tahap 2: Sisa Pelunasan
                                                            </span>
                                                            <span className="font-bold text-primary">
                                                                Rp {Number(invoice.grand_total || invoice.amount).toLocaleString('id-ID')}
                                                            </span>
                                                        </div>
                                                        {(invoice.dp_proof_path || invoice.payment_proof_path) && (
                                                            <div className="pt-2 border-t border-line flex flex-wrap gap-2">
                                                                {invoice.dp_proof_path && (
                                                                    <a
                                                                        href={`/storage/${invoice.dp_proof_path}`}
                                                                        target="_blank"
                                                                        rel="noreferrer"
                                                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-status-info-fg hover:underline"
                                                                    >
                                                                        <Paperclip className="w-3 h-3" /> Bukti 1 (DP)
                                                                    </a>
                                                                )}
                                                                {invoice.payment_proof_path && (
                                                                    <a
                                                                        href={`/storage/${invoice.payment_proof_path}`}
                                                                        target="_blank"
                                                                        rel="noreferrer"
                                                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 hover:underline"
                                                                    >
                                                                        <Paperclip className="w-3 h-3" /> Bukti 2 (Pelunasan)
                                                                    </a>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                                
                                                <div className="pt-4 border-t border-line flex items-end justify-between">
                                                    <p className="text-sm font-semibold text-ink-muted mb-1">
                                                        {Number(invoice.down_payment || 0) > 0
                                                            ? (isDpPaymentStage(invoice) ? 'Tagihan Tahap 1 (DP)' : 'Tagihan Tahap 2 (Sisa)')
                                                            : 'Total Tagihan'}
                                                    </p>
                                                    <p className="text-xl font-extrabold text-ink">
                                                        <span className="text-sm text-ink-muted font-medium mr-1">Rp</span>
                                                        {Number(
                                                            isDpPaymentStage(invoice)
                                                                ? invoice.down_payment
                                                                : (invoice.grand_total || invoice.amount)
                                                        ).toLocaleString('id-ID')}
                                                    </p>
                                                </div>
                                                
                                                {(invoice.status === 'payment_failed' || invoice.status === 'dp_payment_failed') && (
                                                    <div className="mt-2 p-3 bg-status-danger-bg text-status-danger-fg text-xs font-medium rounded-xl border border-red-100 flex items-start gap-2">
                                                        <Info className="w-4 h-4 text-status-danger-fg shrink-0 mt-0.5" />
                                                        <span>
                                                            {invoice.status === 'dp_payment_failed'
                                                                ? 'Bukti pembayaran DP Anda ditolak. Silakan unggah ulang bukti DP yang valid.'
                                                                : 'Bukti pembayaran pelunasan Anda ditolak. Silakan unggah bukti yang valid.'}
                                                        </span>
                                                    </div>
                                                )}
                                                
                                                <div className="pt-2 flex flex-col gap-2">
                                                    <a 
                                                        href={route('invoices.print', invoice.id)} 
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="w-full flex items-center justify-center gap-2 bg-surface-sunken hover:bg-line text-ink-secondary h-11 rounded-xl text-sm font-semibold transition-colors border border-line"
                                                    >
                                                        <Printer className="w-4 h-4" /> Cetak Invoice
                                                    </a>
                                                    {(['unpaid', 'dp_paid', 'dp_payment_failed', 'payment_failed'].includes(invoice.status)) && (
                                                        <Button 
                                                            onClick={() => openPaymentModal(invoice)} 
                                                            className={`w-full rounded-xl shadow-sm transition-all h-11 font-semibold ${
                                                                ['payment_failed', 'dp_payment_failed'].includes(invoice.status)
                                                                    ? 'bg-red-600 hover:bg-red-700 text-white'
                                                                    : 'bg-primary hover:bg-primary/90 text-primary-foreground'
                                                            }`}
                                                        >
                                                            {invoice.status === 'dp_payment_failed'
                                                                ? 'Unggah Ulang Bukti DP'
                                                                : invoice.status === 'payment_failed'
                                                                    ? 'Unggah Ulang Bukti Pelunasan'
                                                                    : Number(invoice.down_payment || 0) > 0
                                                                        ? (isDpPaymentStage(invoice) ? '1. Bayar Uang Muka / DP' : '2. Bayar Sisa Pelunasan')
                                                                        : 'Bayar Sekarang'}
                                                        </Button>
                                                    )}
                                                    
                                                    {invoice.status === 'paid' && invoice.receipt && (
                                                        <a 
                                                            href={route('receipts.print', invoice.receipt.id)} 
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="w-full flex items-center justify-center gap-2 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 h-11 rounded-xl text-sm font-semibold transition-colors shadow-sm"
                                                        >
                                                            <Receipt className="w-4 h-4" /> Lihat Kuitansi Lunas
                                                        </a>
                                                    )}

                                                    {(invoice.status === 'pending_verification' || invoice.status === 'pending_dp_verification') && (
                                                        <div className="w-full flex items-center justify-center gap-2 bg-surface-sunken text-ink-muted h-11 rounded-xl text-sm font-semibold border border-line">
                                                            <Loader2 className="w-4 h-4 animate-spin" />
                                                            {invoice.status === 'pending_dp_verification'
                                                                ? 'Menunggu Verifikasi DP (Finance)'
                                                                : 'Menunggu Verifikasi Pelunasan'}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>

            <AlertDialog open={isPaymentModalOpen} onOpenChange={setIsPaymentModalOpen}>
                <AlertDialogContent className="sm:max-w-[550px] rounded-lg overflow-hidden p-0 border-none shadow-2xl">
                    <div className="bg-surface border-b border-line px-6 py-8 text-ink relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-4 opacity-5 text-ink pointer-events-none">
                            <Wallet className="w-32 h-32" />
                        </div>
                        <AlertDialogHeader className="relative z-10">
                            <AlertDialogTitle className="text-2xl font-bold flex items-center gap-2">
                                {Number(selectedInvoice?.down_payment || 0) > 0
                                    ? (isDpPaymentStage(selectedInvoice)
                                        ? 'Tahap 1: Pembayaran Uang Muka (DP)'
                                        : 'Tahap 2: Pembayaran Sisa Pelunasan')
                                    : 'Pembayaran Invoice'}
                            </AlertDialogTitle>
                            <AlertDialogDescription className="text-ink-muted text-sm mt-1">
                                Konfirmasi pembayaran untuk tagihan <strong className="text-ink font-semibold">{selectedInvoice?.invoice_number}</strong> sebesar{' '}
                                <strong className="text-primary font-bold">
                                    Rp {Number(
                                        isDpPaymentStage(selectedInvoice)
                                            ? selectedInvoice?.down_payment
                                            : (selectedInvoice?.grand_total || selectedInvoice?.amount || 0)
                                    ).toLocaleString('id-ID')}
                                </strong>
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                    </div>
                    
                    <form onSubmit={submitPayment} className="px-6 pb-6 pt-4 space-y-6 bg-surface">
                        <div className="space-y-2.5">
                            <Label className="text-sm font-bold text-ink-secondary uppercase tracking-wider">Metode Pembayaran (Sesuai Pengajuan)</Label>
                            <div className="flex items-center gap-3.5 rounded-xl border-2 border-primary/20 bg-primary/5 p-4 text-primary">
                                {data.payment_method_preference === 'Transfer' ? (
                                    <CreditCard className="h-6 w-6 text-primary shrink-0" />
                                ) : (
                                    <Banknote className="h-6 w-6 text-primary shrink-0" />
                                )}
                                <div>
                                    <p className="font-bold text-ink text-base">
                                        {data.payment_method_preference === 'Transfer' ? 'Transfer Bank' : 'Cash on Delivery (COD)'}
                                    </p>
                                    <p className="text-xs text-ink-muted">
                                        Metode pembayaran ini mengikuti pilihan saat pengajuan layanan (RFQ)
                                    </p>
                                </div>
                            </div>
                        </div>

                        {data.payment_method_preference === 'Transfer' && (
                            <div className="space-y-5 animate-in fade-in slide-in-from-top-2">
                                <div className="bg-primary/5 border border-primary/20 p-5 rounded-xl flex items-start gap-4">
                                    <Info className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                                    <div>
                                        <p className="font-semibold text-primary text-sm mb-1">Instruksi Transfer Bank BRI</p>
                                        <p className="font-mono bg-surface px-3 py-1.5 rounded-lg border border-primary/20 inline-block my-2 font-bold text-lg text-ink shadow-sm tracking-widest">
                                            04050 100177 8303
                                        </p>
                                        <p className="text-sm text-ink-secondary">Atas Nama: <strong className="font-bold text-ink">RPL 022 BLU Polman Bdg Utk Ops P2KR</strong></p>
                                    </div>
                                </div>
                                
                                <div className="space-y-3">
                                    <Label htmlFor="proof" className="font-semibold text-ink-secondary">
                                        {Number(selectedInvoice?.down_payment || 0) > 0
                                            ? (isDpPaymentStage(selectedInvoice)
                                                ? 'Upload Bukti Transfer ke-1 (Uang Muka / DP) '
                                                : 'Upload Bukti Transfer ke-2 (Pelunasan Sisa) ')
                                            : 'Upload Bukti Transfer '}
                                        <span className="text-status-danger-fg">*</span>
                                    </Label>
                                    <div className="relative">
                                        <Input
                                            id="proof"
                                            type="file"
                                            aria-invalid={errors.payment_proof ? true : undefined}
                                            aria-describedby={errors.payment_proof ? 'payment_proof-error' : undefined}
                                            accept="image/png, image/jpeg, image/jpg, application/pdf"
                                            onChange={e => setData('payment_proof', e.target.files[0])}
                                            required
                                            className="h-11 p-0 w-full rounded-xl border-line bg-canvas shadow-sm cursor-pointer text-sm text-ink-secondary file:h-11 file:cursor-pointer file:border-0 file:bg-primary file:text-primary-foreground file:text-sm file:font-semibold file:px-4 file:mr-4 file:rounded-l-xl file:rounded-r-none hover:file:bg-primary/90 transition-all"
                                        />
                                    </div>
                                    {errors.payment_proof && <p id="payment_proof-error" role="alert" className="text-status-danger-fg text-xs font-medium mt-1">{errors.payment_proof}</p>}
                                </div>
                            </div>
                        )}

                        {data.payment_method_preference === 'COD' && (
                            <div className="bg-canvas border border-line p-5 rounded-xl text-sm text-ink-secondary leading-relaxed animate-in fade-in slide-in-from-top-2">
                                Pembayaran tunai akan dilakukan di tempat saat serah terima barang atau di loket operasional. Klik <strong className="text-ink">Konfirmasi COD</strong> untuk mencatatkan pembayaran.
                            </div>
                        )}

                        <div className="pt-2 flex justify-end gap-3">
                            <Button type="button" variant="outline" className="h-11 px-6 rounded-xl font-semibold" onClick={() => setIsPaymentModalOpen(false)}>
                                Batal
                            </Button>
                            <Button 
                                type="submit" 
                                disabled={processing} 
                                className="h-11 px-6 rounded-xl font-semibold text-primary-foreground bg-primary hover:bg-primary/90 hover:shadow-primary/20 shadow-md transition-all hover:scale-[1.02] active:scale-95 flex items-center"
                            >
                                {processing ? (
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                ) : data.payment_method_preference === 'Transfer' ? (
                                    <Receipt className="mr-2 h-4 w-4" />
                                ) : (
                                    <Banknote className="mr-2 h-4 w-4" />
                                )}
                                {data.payment_method_preference === 'Transfer'
                                    ? (Number(selectedInvoice?.down_payment || 0) > 0
                                        ? (isDpPaymentStage(selectedInvoice) ? 'Kirim Bukti DP' : 'Kirim Bukti Pelunasan')
                                        : 'Kirim Bukti Transfer')
                                    : (Number(selectedInvoice?.down_payment || 0) > 0
                                        ? (isDpPaymentStage(selectedInvoice) ? 'Konfirmasi COD (DP)' : 'Konfirmasi COD (Pelunasan)')
                                        : 'Konfirmasi COD')}
                            </Button>
                        </div>
                    </form>
                </AlertDialogContent>
            </AlertDialog>
        </CustomerLayout>
    );
}
