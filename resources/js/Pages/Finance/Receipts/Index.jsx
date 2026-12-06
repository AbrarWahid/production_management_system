import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { ReceiptText, ArrowRight, CheckCircle2, User, FileText, Paperclip, Printer, Search, XCircle } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useState } from 'react';

export default function Index({ pendingInvoices, receipts }) {
    const { auth } = usePage().props;
    const isKetuaFinance = auth.user.role === 'ketua_finance';
    const [searchQuery, setSearchQuery] = useState('');

    const filteredReceipts = receipts.filter(rec => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (rec.invoice?.invoice_number || '').toLowerCase().includes(q) ||
               (rec.received_from || '').toLowerCase().includes(q);
    });

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Kuitansi</h2>
            }
        >
            <Head title="Kuitansi - Finance" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Antrean Kuitansi (Invoice yang belum ada kuitansinya) */}
                    <div className="space-y-4">
                        <h3 className="font-semibold text-lg text-slate-900 flex items-center gap-2">
                            <FileText className="w-5 h-5 text-primary" />
                            Antrean Kuitansi
                        </h3>
                        <div className="space-y-4">
                            {pendingInvoices.length === 0 ? (
                                <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                    <FileText className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                    <p className="text-slate-500 font-medium text-base">Belum ada Pembayaran yang perlu diproses.</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {pendingInvoices.map(inv => (
                                        <div key={inv.id} className="group relative bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg hover:border-primary/40 transition-all duration-300 flex flex-col md:flex-row md:items-center justify-between gap-6 overflow-hidden">
                                            {/* Decorative Background Element */}
                                            <div className="absolute top-1/2 -translate-y-1/2 -right-10 w-32 h-32 bg-primary/5 rounded-full blur-2xl transition-all duration-500 group-hover:bg-primary/10 group-hover:scale-150 pointer-events-none" />
                                            
                                            <div className="relative z-10 flex-1">
                                                <div className="flex flex-wrap items-center gap-3 mb-2">
                                                    <span className="font-semibold text-slate-900">{inv.job_sheet?.purchase_order?.quotation?.inquiry?.customer?.name}</span>
                                                    <span className="text-slate-300 hidden sm:inline">•</span>
                                                    <span className="text-xs font-medium text-slate-400 bg-slate-50 px-2 py-1 rounded-md border border-slate-100">
                                                        Ref Invoice: {inv.invoice_number}
                                                    </span>
                                                    <span className="text-slate-300 hidden sm:inline">•</span>
                                                    <span className="shrink-0 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider bg-orange-50 text-orange-700 border border-orange-200">
                                                        {Number(inv.down_payment || 0) > 0
                                                            ? `DP: Rp ${Number(inv.down_payment).toLocaleString('id-ID')} • Sisa: Rp ${Number(inv.grand_total).toLocaleString('id-ID')}`
                                                            : `Tagihan: Rp ${Number(inv.grand_total).toLocaleString('id-ID')}`}
                                                    </span>
                                                    {inv.status === 'pending_dp_verification' && (
                                                        <>
                                                            <span className="text-slate-300 hidden sm:inline">•</span>
                                                            <span className="shrink-0 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">
                                                                Verifikasi Bukti DP
                                                            </span>
                                                        </>
                                                    )}
                                                    {inv.status === 'dp_paid' && (
                                                        <>
                                                            <span className="text-slate-300 hidden sm:inline">•</span>
                                                            <span className="shrink-0 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                DP Lunas (Menunggu Pelunasan)
                                                            </span>
                                                        </>
                                                    )}
                                                    {inv.status === 'pending_verification' && (
                                                        <>
                                                            <span className="text-slate-300 hidden sm:inline">•</span>
                                                            <span className="shrink-0 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200">
                                                                Pengecekan Pelunasan
                                                            </span>
                                                        </>
                                                    )}
                                                </div>
                                                
                                                <h4 className="text-lg font-bold text-slate-900 mb-1 leading-tight group-hover:text-primary transition-colors">
                                                    {inv.job_sheet?.purchase_order?.quotation?.inquiry?.request_type}
                                                </h4>
                                                
                                                <p className="text-sm text-slate-500 leading-relaxed flex flex-wrap items-center gap-y-1">
                                                    <span>Ref DO: {inv.job_sheet?.delivery_order?.do_number} | PO: {inv.job_sheet?.purchase_order?.po_number}</span>
                                                    {inv.payment_method_preference && (
                                                        <span className="ml-2 px-2 py-0.5 bg-slate-100 rounded text-slate-600 font-medium text-xs">Opsi: {inv.payment_method_preference}</span>
                                                    )}
                                                    {inv.dp_proof_path && (
                                                        <a href={`/storage/${inv.dp_proof_path}`} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-900 underline">
                                                            <Paperclip className="w-3 h-3" /> Bukti 1 (DP)
                                                        </a>
                                                    )}
                                                    {inv.payment_proof_path && (
                                                        <a href={`/storage/${inv.payment_proof_path}`} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 underline">
                                                            <Paperclip className="w-3 h-3" /> {inv.dp_proof_path ? 'Bukti 2 (Pelunasan)' : 'Bukti Transfer'}
                                                        </a>
                                                    )}
                                                </p>
                                            </div>
                                            
                                            <div className="relative z-10 shrink-0 md:pl-6 md:border-l md:border-slate-100 flex items-center justify-end w-full md:w-auto gap-2">
                                                {!isKetuaFinance && inv.status === 'pending_dp_verification' ? (
                                                    <>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => router.post(route('finance.receipts.reject', inv.id))}
                                                            className="gap-1.5 rounded-xl border-red-200 text-red-600 hover:bg-red-50 h-10 px-4"
                                                        >
                                                            <XCircle className="w-4 h-4" /> Tolak DP
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            onClick={() => router.post(route('finance.receipts.approve-dp', inv.id))}
                                                            className="gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm h-10 px-5"
                                                        >
                                                            <CheckCircle2 className="w-4 h-4" /> Verifikasi DP
                                                        </Button>
                                                    </>
                                                ) : !isKetuaFinance && inv.status === 'pending_verification' ? (
                                                    <Link href={route('finance.receipts.create', inv.id)} className="w-full md:w-auto">
                                                        <Button size="sm" className="w-full md:w-auto gap-2 rounded-xl bg-slate-900 hover:bg-primary shadow-sm hover:shadow-md h-10 px-6 transition-all hover:scale-105 active:scale-95 text-white">
                                                            Buat Kuitansi <ArrowRight className="w-4 h-4" />
                                                        </Button>
                                                    </Link>
                                                ) : (
                                                    !isKetuaFinance && (
                                                        <span className="px-3 py-1.5 rounded-full text-xs font-medium bg-slate-100 text-slate-500 border border-slate-200">
                                                            {inv.status === 'dp_paid' ? 'Menunggu Pelunasan Customer' : 'Menunggu Customer'}
                                                        </span>
                                                    )
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Riwayat Kuitansi */}
                    <div className="space-y-4 pt-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <h3 className="font-semibold text-lg text-slate-900 flex items-center gap-2">
                                <ReceiptText className="w-5 h-5 text-primary" />
                                Riwayat Kuitansi
                            </h3>
                            <div className="relative w-full sm:w-64">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                                <Input 
                                    type="search" 
                                    placeholder="Cari Kuitansi..." 
                                    className="pl-9 bg-white" 
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                        </div>

                        {receipts.length === 0 ? (
                            <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                <FileText className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                <p className="text-slate-500 font-medium text-base">Belum ada kuitansi yang diterbitkan.</p>
                            </div>
                        ) : filteredReceipts.length === 0 ? (
                            <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                <p className="text-slate-500 font-medium text-base">Tidak ditemukan riwayat kuitansi untuk pencarian tersebut.</p>
                            </div>
                        ) : (
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                                <div className="overflow-x-auto">
                                    <Table className="w-full caption-bottom text-sm min-w-3xl">
                                        <TableHeader className="bg-slate-50/50">
                                            <TableRow>
                                                <TableHead className="font-semibold text-slate-600">Tujuan (Customer)</TableHead>
                                                <TableHead className="font-semibold text-slate-600">No Invoice</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Tgl Diterbitkan</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Nominal Diterima</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Metode</TableHead>
                                                <TableHead className="font-semibold text-slate-600 text-right">Aksi</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredReceipts.map((rec) => (
                                                <TableRow key={rec.id}>
                                                    <TableCell className="font-bold text-primary">
                                                        {rec.received_from}
                                                    </TableCell>
                                                    <TableCell className="text-slate-600 font-semibold">
                                                        {rec.invoice?.invoice_number}
                                                    </TableCell>
                                                    <TableCell className="text-slate-500">
                                                        {new Date(rec.created_at).toLocaleDateString('id-ID')}
                                                    </TableCell>
                                                    <TableCell className="text-slate-900 font-bold">
                                                        Rp {Number(rec.amount).toLocaleString('id-ID')}
                                                    </TableCell>
                                                    <TableCell className="text-slate-500">
                                                        <Badge className="bg-blue-400/10 text-blue-500 hover:bg-blue-400/20 border-transparent shadow-none font-medium">
                                                            {rec.payment_method}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right flex items-center justify-end gap-3 h-[60px]">
                                                        <a href={route('receipts.print', rec.id)} target="_blank" rel="noreferrer">
                                                            <Printer className="w-4 h-4 cursor-pointer text-slate-400 hover:text-blue-600 transition-colors inline-block" title="Cetak Kuitansi" />
                                                        </a>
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
        </AuthenticatedLayout>
    );
}
