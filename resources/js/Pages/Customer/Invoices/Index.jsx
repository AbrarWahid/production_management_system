import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Receipt, CreditCard, Wallet, Banknote, Loader2, Info, CalendarDays, FileText, Printer, Search } from 'lucide-react';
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
        if (statusFilter === 'unpaid') matchesStatus = ['unpaid', 'payment_failed'].includes(invoice.status);
        if (statusFilter === 'pending_verification') matchesStatus = invoice.status === 'pending_verification';
        if (statusFilter === 'paid') matchesStatus = invoice.status === 'paid';

        return matchesSearch && matchesStatus;
    });
    
    const { data, setData, post, processing, reset, errors } = useForm({
        payment_method_preference: 'Transfer',
        payment_proof: null
    });

    const openPaymentModal = (invoice) => {
        setSelectedInvoice(invoice);
        setIsPaymentModalOpen(true);
        reset();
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

    const getStatusBadge = (status) => {
        switch(status) {
            case 'paid': return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 shrink-0">Lunas</span>;
            case 'pending_verification': return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 shrink-0">Menunggu Verifikasi</span>;
            case 'unpaid': return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800 shrink-0">Belum Dibayar</span>;
            case 'payment_failed': return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800 shrink-0">Pembayaran Ditolak</span>;
            default: return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-800 shrink-0">{status}</span>;
        }
    };

    return (
        <CustomerLayout>
            <Head title="Invoices" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {invoices.length === 0 ? (
                        <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                            <Receipt className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                            <p className="text-slate-500 font-medium text-base">Belum ada tagihan Invoice untuk Anda.</p>
                        </div>
                    ) : (
                        <>
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                                <h3 className="text-2xl font-bold text-slate-800 flex items-center shrink-0">
                                    <Receipt className="w-6 h-6 inline-block mr-3 text-primary" />
                                    Daftar Tagihan (Invoice)
                                </h3>
                                <div className="flex flex-col xl:flex-row items-center gap-3 w-full xl:w-auto">
                                    <div className="flex bg-slate-100 p-1 rounded-xl w-full sm:w-auto overflow-x-auto">
                                        {tabs.map(tab => (
                                            <button
                                                key={tab.id}
                                                onClick={() => setStatusFilter(tab.id)}
                                                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all shrink-0 ${
                                                    statusFilter === tab.id
                                                        ? 'bg-white text-primary shadow-sm'
                                                        : 'text-slate-500 hover:text-slate-700'
                                                }`}
                                            >
                                                {tab.label}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="relative w-full sm:w-64">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                        <Input
                                            type="search"
                                            placeholder="Cari No. Invoice / PO..."
                                            className="pl-10 h-11 bg-white rounded-xl border-slate-200"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                        />
                                    </div>
                                </div>
                            </div>

                            {filteredInvoices.length === 0 ? (
                                <div className="p-8 text-center bg-white rounded-2xl border border-slate-200">
                                    <p className="text-slate-500 font-medium">Tidak ada tagihan yang sesuai dengan filter/pencarian Anda.</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {filteredInvoices.map(invoice => (
                                        <div key={invoice.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden group">
                                            <div className="p-5 border-b border-slate-100 bg-slate-50/50">
                                                <div className="flex items-center justify-between gap-3 mb-3">
                                                    <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                                        <Receipt className="w-5 h-5" />
                                                    </div>
                                                    {getStatusBadge(invoice.status)}
                                                </div>
                                                <div>
                                                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-0.5">NO. INVOICE</p>
                                                    <p className="font-bold text-slate-900 text-base">{invoice.invoice_number}</p>
                                                </div>
                                            </div>
                                            <div className="p-5 space-y-4">
                                                <div className="grid grid-cols-2 gap-4">
                                                    <div>
                                                        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Ref PO</p>
                                                        <p className="font-medium text-slate-800 flex items-center gap-1.5 text-sm">
                                                            <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                                            {invoice.job_sheet?.purchase_order?.po_number || '-'}
                                                        </p>
                                                    </div>
                                                    <div>
                                                        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Tanggal Invoice</p>
                                                        <p className="font-medium text-slate-800 flex items-center gap-1.5 text-sm">
                                                            <CalendarDays className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                                            {new Date(invoice.date || invoice.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                                                        </p>
                                                    </div>
                                                </div>
                                                
                                                <div className="pt-4 border-t border-slate-100 flex items-end justify-between">
                                                    <p className="text-sm font-semibold text-slate-500 mb-1">Total Tagihan</p>
                                                    <p className="text-xl font-extrabold text-slate-900">
                                                        <span className="text-sm text-slate-400 font-medium mr-1">Rp</span>
                                                        {Number(invoice.grand_total || invoice.amount).toLocaleString('id-ID')}
                                                    </p>
                                                </div>
                                                
                                                {invoice.status === 'payment_failed' && (
                                                    <div className="mt-2 p-3 bg-red-50 text-red-700 text-xs font-medium rounded-xl border border-red-100 flex items-start gap-2">
                                                        <Info className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                                                        <span>Bukti pembayaran Anda sebelumnya ditolak. Silakan unggah bukti yang valid.</span>
                                                    </div>
                                                )}
                                                
                                                <div className="pt-2 flex flex-col gap-2">
                                                    <a 
                                                        href={route('invoices.print', invoice.id)} 
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="w-full flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 h-11 rounded-xl text-sm font-semibold transition-colors border border-slate-200"
                                                    >
                                                        <Printer className="w-4 h-4" /> Cetak Invoice
                                                    </a>
                                                    {(invoice.status === 'unpaid' || invoice.status === 'payment_failed') && (
                                                        <Button 
                                                            onClick={() => openPaymentModal(invoice)} 
                                                            className={`w-full rounded-xl shadow-sm transition-all h-11 font-semibold ${
                                                                invoice.status === 'payment_failed' 
                                                                    ? 'bg-red-600 hover:bg-red-700 text-white'
                                                                    : 'bg-primary hover:bg-primary/90 text-primary-foreground'
                                                            }`}
                                                        >
                                                            {invoice.status === 'payment_failed' ? 'Unggah Ulang Bukti' : 'Bayar Sekarang'}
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

                                                    {invoice.status === 'pending_verification' && (
                                                        <div className="w-full flex items-center justify-center gap-2 bg-slate-100 text-slate-500 h-11 rounded-xl text-sm font-semibold border border-slate-200">
                                                            <Loader2 className="w-4 h-4 animate-spin" /> Menunggu Verifikasi Finance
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
                <AlertDialogContent className="sm:max-w-[550px] rounded-2xl overflow-hidden p-0 border-none shadow-2xl">
                    <div className="bg-white border-b border-slate-100 px-6 py-8 text-slate-900 relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-4 opacity-5 text-slate-900 pointer-events-none">
                            <Wallet className="w-32 h-32" />
                        </div>
                        <AlertDialogHeader className="relative z-10">
                            <AlertDialogTitle className="text-2xl font-bold flex items-center gap-2">
                                Pembayaran Invoice
                            </AlertDialogTitle>
                            <AlertDialogDescription className="text-slate-500 text-sm mt-1">
                                Pilih metode pembayaran untuk tagihan <strong className="text-slate-900 font-semibold">{selectedInvoice?.invoice_number}</strong>
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                    </div>
                    
                    <form onSubmit={submitPayment} className="px-6 pb-6 pt-4 space-y-8 bg-white">
                        <div className="space-y-4">
                            <Label className="text-base font-bold text-slate-900">Metode Pembayaran</Label>
                            <RadioGroup 
                                value={data.payment_method_preference} 
                                onValueChange={(v) => setData('payment_method_preference', v)}
                                className="grid grid-cols-2 gap-4"
                            >
                                <div>
                                    <RadioGroupItem value="Transfer" id="Transfer" className="peer sr-only" />
                                    <Label
                                        htmlFor="Transfer"
                                        className="flex flex-col items-center justify-between rounded-xl border-2 border-slate-100 bg-slate-50/50 p-4 hover:bg-slate-50 hover:border-slate-200 peer-data-checked:border-primary peer-data-checked:bg-primary/5 peer-data-checked:text-primary cursor-pointer transition-all"
                                    >
                                        <CreditCard className="mb-3 h-7 w-7 text-slate-400 peer-data-checked:text-primary" />
                                        <span className="font-semibold text-sm">Transfer Bank</span>
                                    </Label>
                                </div>
                                <div>
                                    <RadioGroupItem value="COD" id="COD" className="peer sr-only" />
                                    <Label
                                        htmlFor="COD"
                                        className="flex flex-col items-center justify-between rounded-xl border-2 border-slate-100 bg-slate-50/50 p-4 hover:bg-slate-50 hover:border-slate-200 peer-data-checked:border-primary peer-data-checked:bg-primary/5 peer-data-checked:text-primary cursor-pointer transition-all"
                                    >
                                        <Banknote className="mb-3 h-7 w-7 text-slate-400 peer-data-checked:text-primary" />
                                        <span className="font-semibold text-sm">Cash on Delivery</span>
                                    </Label>
                                </div>
                            </RadioGroup>
                        </div>

                        {data.payment_method_preference === 'Transfer' && (
                            <div className="space-y-5 animate-in fade-in slide-in-from-top-2">
                                <div className="bg-primary/5 border border-primary/20 p-5 rounded-xl flex items-start gap-4">
                                    <Info className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                                    <div>
                                        <p className="font-semibold text-primary text-sm mb-1">Instruksi Transfer Bank BRI</p>
                                        <p className="font-mono bg-white px-3 py-1.5 rounded-lg border border-primary/20 inline-block my-2 font-bold text-lg text-slate-800 shadow-sm tracking-widest">
                                            04050 100177 8303
                                        </p>
                                        <p className="text-sm text-slate-600">Atas Nama: <strong className="font-bold text-slate-800">RPL 022 BLU Polman Bdg Utk Ops P2KR</strong></p>
                                    </div>
                                </div>
                                
                                <div className="space-y-3">
                                    <Label htmlFor="proof" className="font-semibold text-slate-700">Upload Bukti Transfer <span className="text-red-500">*</span></Label>
                                    <div className="relative">
                                        <Input
                                            id="proof"
                                            type="file"
                                            accept="image/png, image/jpeg, image/jpg, application/pdf"
                                            onChange={e => setData('payment_proof', e.target.files[0])}
                                            required
                                            className="h-11 p-0 w-full rounded-xl border-slate-200 bg-slate-50 shadow-sm cursor-pointer text-sm text-slate-600 file:h-11 file:cursor-pointer file:border-0 file:bg-primary file:text-primary-foreground file:text-sm file:font-semibold file:px-4 file:mr-4 file:rounded-l-xl file:rounded-r-none hover:file:bg-primary/90 transition-all"
                                        />
                                    </div>
                                    {errors.payment_proof && <p className="text-red-500 text-xs font-medium mt-1">{errors.payment_proof}</p>}
                                </div>
                            </div>
                        )}

                        {data.payment_method_preference === 'COD' && (
                            <div className="bg-slate-50 border border-slate-100 p-5 rounded-xl text-sm text-slate-600 leading-relaxed animate-in fade-in slide-in-from-top-2">
                                Pembayaran tunai akan dilakukan di tempat saat serah terima barang atau di loket operasional. Klik <strong className="text-slate-900">Konfirmasi COD</strong> untuk mencatatkan pesanan.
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
                                {data.payment_method_preference === 'Transfer' ? 'Kirim Bukti Transfer' : 'Konfirmasi COD'}
                            </Button>
                        </div>
                    </form>
                </AlertDialogContent>
            </AlertDialog>
        </CustomerLayout>
    );
}
