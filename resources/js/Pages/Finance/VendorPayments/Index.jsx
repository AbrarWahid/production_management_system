import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm, usePage, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Truck, CheckCircle2, Factory, Loader2, Search, ArrowRight, Wallet, History } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useState } from 'react';

export default function Index({ vendorPayments }) {
    const { auth } = usePage().props;
    const isKetuaFinance = auth.user.role === 'ketua_finance';
    const { patch, processing } = useForm();
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedPayment, setSelectedPayment] = useState(null);

    const pendingPayments = vendorPayments.filter(payment => payment.payment_status === 'unpaid');
    const completedPayments = vendorPayments.filter(payment => payment.payment_status === 'paid');

    const filteredCompleted = completedPayments.filter(payment => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (payment.vendor?.name || '').toLowerCase().includes(q) ||
               (payment.po_number || '').toLowerCase().includes(q) ||
               (payment.job_sheet?.job_sheet_number || '').toLowerCase().includes(q);
    });

    const handleConfirmPay = () => {
        if (!selectedPayment) return;
        patch(route('finance.vendor-payments.pay', selectedPayment.id), {
            onSuccess: () => setSelectedPayment(null),
        });
    };

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-foreground leading-tight">Pembayaran Vendor</h2>
            }
        >
            <Head title="Pembayaran Vendor" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Antrean Pembayaran */}
                    <div className="space-y-4">
                        <h3 className="font-semibold text-lg text-slate-900 flex items-center gap-2">
                            <Wallet className="w-5 h-5 text-primary" />
                            Antrean Pembayaran
                        </h3>
                        <div className="space-y-4">
                            {pendingPayments.length === 0 ? (
                                <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                    <Truck className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                    <p className="text-slate-500 font-medium text-base">Belum ada Pembayaran Vendor yang perlu diproses.</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {pendingPayments.map(payment => (
                                        <div key={payment.id} className="group relative bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg hover:border-primary/40 transition-all duration-300 flex flex-col md:flex-row md:items-center justify-between gap-6 overflow-hidden">
                                            {/* Decorative Background Element */}
                                            <div className="absolute top-1/2 -translate-y-1/2 -right-10 w-32 h-32 bg-primary/5 rounded-full blur-2xl transition-all duration-500 group-hover:bg-primary/10 group-hover:scale-150 pointer-events-none" />
                                            
                                            <div className="relative z-10 flex-1">
                                                <div className="flex flex-wrap items-center gap-3 mb-2">
                                                    <span className="font-semibold text-slate-900">{payment.vendor?.name}</span>
                                                    <span className="text-slate-300 hidden sm:inline">•</span>
                                                    <span className="text-xs font-medium text-slate-400 bg-slate-50 px-2 py-1 rounded-md border border-slate-100">
                                                        PO Vendor: {payment.po_number}
                                                    </span>
                                                    <span className="text-slate-300 hidden sm:inline">•</span>
                                                    <span className="shrink-0 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider bg-orange-50 text-orange-700 border border-orange-200">
                                                        Belum Dibayar
                                                    </span>
                                                </div>
                                                
                                                <div className="flex flex-wrap items-center gap-4 text-sm text-slate-600 font-medium">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-slate-400">Terkait Job Sheet:</span>
                                                        <span className="text-slate-700">{payment.job_sheet?.job_sheet_number || '-'}</span>
                                                    </div>
                                                </div>
                                            </div>
                                            
                                            <div className="relative z-10 shrink-0 md:pl-6 md:border-l md:border-slate-100 flex items-center justify-end w-full md:w-auto gap-3">
                                                <div className="flex flex-col items-end mr-4">
                                                    <span className="text-xs text-slate-500 font-medium mb-0.5">Nilai Tagihan</span>
                                                    <span className="text-lg font-bold text-slate-900 tracking-tight">
                                                        Rp {Number(payment.amount).toLocaleString('id-ID')}
                                                    </span>
                                                </div>
                                                {!isKetuaFinance && (
                                                    <Button 
                                                        size="sm" 
                                                        disabled={processing}
                                                        onClick={() => setSelectedPayment(payment)}
                                                        className="w-full md:w-auto gap-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm hover:shadow-md h-10 px-6 transition-all hover:scale-105 active:scale-95"
                                                    >
                                                        {processing && selectedPayment?.id === payment.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                                                        Tandai Lunas
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Riwayat Pembayaran */}
                    <div className="space-y-4 pt-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <h3 className="font-semibold text-lg text-slate-900 flex items-center gap-2">
                                <History className="w-5 h-5 text-primary" />
                                Riwayat Pembayaran
                            </h3>
                            <div className="relative w-full sm:w-64">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                                <Input 
                                    type="search" 
                                    placeholder="Cari Vendor/PO..." 
                                    className="pl-9 bg-white" 
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                        </div>

                        {completedPayments.length === 0 ? (
                            <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                <History className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                <p className="text-slate-500 font-medium text-base">Belum ada riwayat pembayaran.</p>
                            </div>
                        ) : filteredCompleted.length === 0 ? (
                            <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                <p className="text-slate-500 font-medium text-base">Tidak ditemukan riwayat pembayaran untuk pencarian tersebut.</p>
                            </div>
                        ) : (
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                                <div className="overflow-x-auto">
                                    <Table className="w-full caption-bottom text-sm min-w-3xl">
                                        <TableHeader className="bg-slate-50/50">
                                            <TableRow>
                                                <TableHead className="font-semibold text-slate-600">Vendor</TableHead>
                                                <TableHead className="font-semibold text-slate-600">No. PO Keluar</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Terkait Job Sheet</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Nilai Tagihan</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Status Pembayaran</TableHead>
                                                <TableHead className="font-semibold text-slate-600 text-right">Aksi</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredCompleted.map((payment) => (
                                                <TableRow key={payment.id}>
                                                    <TableCell className="font-bold text-primary">
                                                        {payment.vendor?.name}
                                                    </TableCell>
                                                    <TableCell className="text-slate-600 font-medium">
                                                        {payment.po_number}
                                                    </TableCell>
                                                    <TableCell className="text-slate-500">
                                                        {payment.job_sheet?.job_sheet_number}
                                                    </TableCell>
                                                    <TableCell className="text-slate-900 font-bold">
                                                        Rp {Number(payment.amount).toLocaleString('id-ID')}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge className="bg-teal-400/10 text-teal-500 hover:bg-teal-400/20 border-transparent shadow-none font-medium">
                                                            Lunas
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right flex items-center justify-end gap-3 h-[60px]">
                                                        <span className="text-sm text-slate-400 italic flex items-center justify-end gap-1">
                                                            <CheckCircle2 className="w-4 h-4 text-teal-500" /> Selesai
                                                        </span>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <AlertDialog open={!!selectedPayment} onOpenChange={(open) => !open && setSelectedPayment(null)}>
                <AlertDialogContent className="sm:max-w-md rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl text-slate-900">Konfirmasi Pelunasan Vendor</AlertDialogTitle>
                        <AlertDialogDescription className="text-base leading-relaxed text-slate-600 mt-2">
                            Apakah Anda yakin ingin menandai tagihan vendor berikut sebagai <strong>Lunas</strong>?
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    {selectedPayment && (
                        <div className="my-2 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-sm">
                            <div className="flex justify-between items-center gap-4">
                                <span className="text-slate-500">Nama Vendor</span>
                                <span className="font-semibold text-slate-900 text-right">{selectedPayment.vendor?.name || '-'}</span>
                            </div>
                            <div className="flex justify-between items-center gap-4">
                                <span className="text-slate-500">Nomor PO Vendor</span>
                                <span className="font-mono font-medium text-slate-700">{selectedPayment.po_number || '-'}</span>
                            </div>
                            <div className="flex justify-between items-center gap-4">
                                <span className="text-slate-500">Terkait Job Sheet</span>
                                <span className="font-mono font-medium text-slate-700">{selectedPayment.job_sheet?.job_sheet_number || '-'}</span>
                            </div>
                            <div className="pt-2.5 border-t border-slate-200 flex justify-between items-center gap-4">
                                <span className="font-medium text-slate-600">Nominal Tagihan</span>
                                <span className="text-base font-bold text-primary">
                                    Rp {Number(selectedPayment.amount || 0).toLocaleString('id-ID')}
                                </span>
                            </div>
                        </div>
                    )}

                    <AlertDialogFooter className="mt-4">
                        <AlertDialogCancel disabled={processing} className="rounded-xl h-11 px-6 font-semibold">
                            Batal
                        </AlertDialogCancel>
                        <Button
                            onClick={handleConfirmPay}
                            disabled={processing}
                            className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl h-11 px-6 font-semibold gap-2"
                        >
                            {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                            Ya, Tandai Lunas
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
