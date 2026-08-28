import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Receipt, CreditCard, Wallet, Banknote, Loader2, Info } from 'lucide-react';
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
            case 'paid': return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">Lunas</span>;
            case 'pending_verification': return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">Menunggu Verifikasi</span>;
            case 'unpaid': return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">Belum Dibayar</span>;
            case 'payment_failed': return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">Pembayaran Gagal / Ditolak</span>;
            default: return <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-800">{status}</span>;
        }
    };

    return (
        <AuthenticatedLayout
            header={<h2 className="font-semibold text-xl text-slate-800 leading-tight">List Invoices</h2>}
        >
            <Head title="Invoices" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-6">
                            <CardTitle className="text-xl text-slate-900 flex items-center gap-2">
                                <Receipt className="w-5 h-5 text-primary" />
                                List Data Invoices
                            </CardTitle>
                            <CardDescription>
                                Kelola dan lakukan pembayaran untuk invoice pesanan Anda yang telah selesai diproduksi.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-6">
                            {invoices.length === 0 ? (
                                <div className="text-center py-12 text-slate-500">
                                    Belum ada tagihan untuk Anda.
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {invoices.map(invoice => (
                                        <Card key={invoice.id} className="overflow-hidden border-slate-200">
                                            <div className="bg-slate-50 p-4 border-b border-slate-100 flex justify-between items-start">
                                                <div>
                                                    <p className="text-xs font-semibold text-slate-500 uppercase">NO. INVOICE</p>
                                                    <p className="font-bold text-slate-900">{invoice.invoice_number}</p>
                                                </div>
                                                {getStatusBadge(invoice.status)}
                                            </div>
                                            <CardContent className="p-4 space-y-4">
                                                <div>
                                                    <p className="text-sm text-slate-500">Ref PO</p>
                                                    <p className="font-medium text-slate-900">{invoice.job_sheet?.purchase_order?.po_number}</p>
                                                </div>
                                                <div>
                                                    <p className="text-sm text-slate-500">Jatuh Tempo</p>
                                                    <p className="font-medium text-slate-900">
                                                        {invoice.due_date ? new Date(invoice.due_date).toLocaleDateString('id-ID') : '-'}
                                                    </p>
                                                </div>
                                                <div className="pt-2 border-t border-slate-100">
                                                    <p className="text-sm text-slate-500 mb-1">Total Tagihan</p>
                                                    <p className="text-xl font-bold text-primary">
                                                        Rp {Number(invoice.grand_total || invoice.amount).toLocaleString('id-ID')}
                                                    </p>
                                                </div>
                                                
                                                {invoice.status === 'payment_failed' && (
                                                    <div className="mt-4 p-3 bg-red-50 text-red-800 text-xs rounded-md border border-red-100">
                                                        Bukti pembayaran Anda sebelumnya ditolak. Silakan unggah bukti yang valid.
                                                    </div>
                                                )}
                                                
                                                {(invoice.status === 'unpaid' || invoice.status === 'payment_failed') && (
                                                    <Button 
                                                        onClick={() => openPaymentModal(invoice)} 
                                                        className="w-full mt-4 bg-slate-900 hover:bg-slate-800"
                                                    >
                                                        {invoice.status === 'payment_failed' ? 'Unggah Ulang Bukti' : 'Bayar Sekarang'}
                                                    </Button>
                                                )}
                                                
                                                {invoice.status === 'paid' && invoice.receipt && (
                                                    <a 
                                                        href={route('receipts.print', invoice.receipt.id)} 
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="w-full mt-4 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white py-2 px-4 rounded-md text-sm font-medium transition-colors"
                                                    >
                                                        <Receipt className="w-4 h-4" /> Lihat Kuitansi Lunas
                                                    </a>
                                                )}
                                            </CardContent>
                                        </Card>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* Payment Modal */}
            <AlertDialog open={isPaymentModalOpen} onOpenChange={setIsPaymentModalOpen}>
                <AlertDialogContent className="sm:max-w-[500px]">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Konfirmasi Pembayaran</AlertDialogTitle>
                        <AlertDialogDescription>
                            Pilih metode pembayaran untuk tagihan {selectedInvoice?.invoice_number}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    
                    <form onSubmit={submitPayment} className="space-y-6 py-4">
                        <div className="space-y-3">
                            <Label className="text-base">Metode Pembayaran</Label>
                            <RadioGroup 
                                value={data.payment_method_preference} 
                                onValueChange={(v) => setData('payment_method_preference', v)}
                                className="grid grid-cols-2 gap-4"
                            >
                                <div>
                                    <RadioGroupItem value="Transfer" id="Transfer" className="peer sr-only" />
                                    <Label
                                        htmlFor="Transfer"
                                        className="flex flex-col items-center justify-between rounded-md border-2 border-slate-200 bg-transparent p-4 hover:bg-slate-50 peer-data-checked:border-blue-600 peer-data-checked:bg-blue-50 peer-data-checked:text-blue-700 cursor-pointer transition-colors"
                                    >
                                        <CreditCard className="mb-2 h-6 w-6 text-slate-700 peer-data-checked:text-blue-700" />
                                        Transfer Bank
                                    </Label>
                                </div>
                                <div>
                                    <RadioGroupItem value="COD" id="COD" className="peer sr-only" />
                                    <Label
                                        htmlFor="COD"
                                        className="flex flex-col items-center justify-between rounded-md border-2 border-slate-200 bg-transparent p-4 hover:bg-slate-50 peer-data-checked:border-emerald-600 peer-data-checked:bg-emerald-50 peer-data-checked:text-emerald-700 cursor-pointer transition-colors"
                                    >
                                        <Banknote className="mb-2 h-6 w-6 text-slate-700 peer-data-checked:text-emerald-700" />
                                        Cash on Delivery (COD)
                                    </Label>
                                </div>
                            </RadioGroup>
                        </div>

                        {data.payment_method_preference === 'Transfer' && (
                            <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                                <div className="bg-blue-50 text-blue-900 p-4 rounded-lg flex items-start gap-3 text-sm">
                                    <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                                    <div>
                                        <p className="font-semibold mb-1">Instruksi Transfer Bank BRI</p>
                                        <p className="font-mono bg-white px-2 py-1 rounded border border-blue-100 inline-block my-1 font-bold text-base">
                                            04050 100177 8303
                                        </p>
                                        <p>Atas Nama: <strong>RPL 022 BLU Polman Bdg Utk Ops P2KR</strong></p>
                                    </div>
                                </div>
                                
                                <div className="space-y-2">
                                    <Label htmlFor="proof">Upload Bukti Transfer <span className="text-red-500">*</span></Label>
                                    <Input
                                        id="proof"
                                        type="file"
                                        accept="image/png, image/jpeg, image/jpg, application/pdf"
                                        onChange={e => setData('payment_proof', e.target.files[0])}
                                        required
                                    />
                                    {errors.payment_proof && <p className="text-red-500 text-sm mt-1">{errors.payment_proof}</p>}
                                </div>
                            </div>
                        )}

                        {data.payment_method_preference === 'COD' && (
                            <div className="bg-slate-50 p-4 rounded-lg text-sm text-slate-600 animate-in fade-in slide-in-from-top-2">
                                Pembayaran tunai akan dilakukan di tempat saat serah terima barang atau di loket operasional. Klik <strong>Konfirmasi COD</strong> untuk mencatatkan pesanan.
                            </div>
                        )}

                        <AlertDialogFooter>
                            <Button type="button" variant="outline" onClick={() => setIsPaymentModalOpen(false)}>
                                Batal
                            </Button>
                            <Button 
                                type="submit" 
                                disabled={processing} 
                                className={`text-white transition-colors ${
                                    data.payment_method_preference === 'Transfer' 
                                        ? 'bg-blue-600 hover:bg-blue-700' 
                                        : 'bg-emerald-600 hover:bg-emerald-700'
                                }`}
                            >
                                {processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {data.payment_method_preference === 'Transfer' ? 'Kirim Bukti Transfer' : 'Konfirmasi COD'}
                            </Button>
                        </AlertDialogFooter>
                    </form>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
