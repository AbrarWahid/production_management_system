import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Receipt, ArrowRight, CheckCircle2, User, FileText, Printer, Search } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useState } from 'react';

export default function Index({ pendingInvoices, completedInvoices }) {
    const { auth } = usePage().props;
    const isKetuaFinance = auth.user.role === 'ketua_finance';
    const [searchQuery, setSearchQuery] = useState('');

    const filteredInvoices = completedInvoices.filter(inv => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (inv.invoice_number || '').toLowerCase().includes(q) ||
               (inv.job_sheet?.purchase_order?.quotation?.inquiry?.customer?.name || '').toLowerCase().includes(q) ||
               (inv.job_sheet?.delivery_order?.do_number || '').toLowerCase().includes(q);
    });

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Invoicing (Penagihan)</h2>
            }
        >
            <Head title="Invoicing - Finance" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Antrean Invoice (Job Sheet yang sudah di-DO) */}
                    <div className="space-y-4">
                        <h3 className="font-semibold text-lg text-slate-900 flex items-center gap-2">
                            <FileText className="w-5 h-5 text-primary" />
                            Antrean Penagihan (Siap Buat Invoice)
                        </h3>
                        <div className="space-y-4">
                            {pendingInvoices.length === 0 ? (
                                <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                    <FileText className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                    <p className="text-slate-500 font-medium text-base">Hore! Tidak ada antrean penagihan (Invoice).</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {pendingInvoices.map(job => (
                                        <div key={job.id} className="group relative bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg hover:border-primary/40 transition-all duration-300 flex flex-col md:flex-row md:items-center justify-between gap-6 overflow-hidden">
                                            {/* Decorative Background Element */}
                                            <div className="absolute top-1/2 -translate-y-1/2 -right-10 w-32 h-32 bg-primary/5 rounded-full blur-2xl transition-all duration-500 group-hover:bg-primary/10 group-hover:scale-150 pointer-events-none" />
                                            
                                            <div className="relative z-10 flex-1">
                                                <div className="flex flex-wrap items-center gap-3 mb-2">
                                                    <span className="font-semibold text-slate-900">{job.purchase_order?.quotation?.inquiry?.customer?.name}</span>
                                                    <span className="text-slate-300 hidden sm:inline">•</span>
                                                    <span className="text-xs font-medium text-slate-400 bg-slate-50 px-2 py-1 rounded-md border border-slate-100">
                                                        Ref DO: {job.delivery_order?.do_number}
                                                    </span>
                                                    <span className="text-slate-300 hidden sm:inline">•</span>
                                                    <span className="text-xs font-medium text-slate-400 bg-slate-50 px-2 py-1 rounded-md border border-slate-100">
                                                        Ref PO: {job.purchase_order?.po_number}
                                                    </span>
                                                </div>
                                                
                                                <h4 className="text-lg font-bold text-slate-900 mb-1 leading-tight group-hover:text-primary transition-colors">
                                                    {job.purchase_order?.quotation?.inquiry?.request_type}
                                                </h4>
                                                
                                                <p className="text-sm text-slate-500 line-clamp-1 leading-relaxed">
                                                    {job.purchase_order?.quotation?.inquiry?.description || 'Tidak ada deskripsi spesifik yang diberikan.'}
                                                </p>
                                            </div>
                                            
                                            <div className="relative z-10 shrink-0 md:pl-6 md:border-l md:border-slate-100 flex items-center justify-end w-full md:w-auto gap-3">
                                                <a href={route('delivery-orders.print', job.delivery_order?.id)} target="_blank" rel="noreferrer" className="w-10 h-10 flex items-center justify-center rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 hover:border-slate-300 transition-all">
                                                    <Printer className="w-4 h-4 text-slate-500" title="Lihat DO" />
                                                </a>
                                                {!isKetuaFinance && (
                                                    <Link href={route('finance.invoices.create', job.id)} className="w-full md:w-auto">
                                                        <Button size="sm" className="w-full md:w-auto gap-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm hover:shadow-md h-10 px-6 transition-all hover:scale-105 active:scale-95">
                                                            Buat Invoice <ArrowRight className="w-4 h-4" />
                                                        </Button>
                                                    </Link>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Riwayat Invoices */}
                    <div className="space-y-4 pt-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <h3 className="font-semibold text-lg text-slate-900 flex items-center gap-2">
                                <Receipt className="w-5 h-5 text-primary" />
                                Riwayat Invoice Diterbitkan
                            </h3>
                            <div className="relative w-full sm:w-64">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                                <Input 
                                    type="search" 
                                    placeholder="Cari No. Invoice/Customer..." 
                                    className="pl-9 bg-white" 
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                        </div>

                        {completedInvoices.length === 0 ? (
                            <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                <FileText className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                <p className="text-slate-500 font-medium text-base">Belum ada riwayat Invoice yang diterbitkan.</p>
                            </div>
                        ) : filteredInvoices.length === 0 ? (
                            <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                <p className="text-slate-500 font-medium text-base">Tidak ditemukan riwayat Invoice untuk pencarian tersebut.</p>
                            </div>
                        ) : (
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                                <div className="overflow-x-auto">
                                    <Table className="w-full caption-bottom text-sm min-w-3xl">
                                        <TableHeader className="bg-slate-50/50">
                                            <TableRow>
                                                <TableHead className="font-semibold text-slate-600">Tujuan (Customer)</TableHead>
                                                <TableHead className="font-semibold text-slate-600">No Invoice</TableHead>
                                                <TableHead className="font-semibold text-slate-600">No DO (Ref)</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Grand Total</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Status</TableHead>
                                                <TableHead className="font-semibold text-slate-600 text-right">Aksi</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredInvoices.map((inv) => (
                                                <TableRow key={inv.id}>
                                                    <TableCell className="font-bold text-primary">
                                                        {inv.job_sheet?.purchase_order?.quotation?.inquiry?.customer?.name}
                                                    </TableCell>
                                                    <TableCell className="text-slate-600 font-semibold">
                                                        {inv.invoice_number}
                                                    </TableCell>
                                                    <TableCell className="text-slate-500">
                                                        {inv.job_sheet?.delivery_order?.do_number}
                                                    </TableCell>
                                                    <TableCell className="text-slate-900 font-bold">
                                                        Rp {Number(inv.grand_total).toLocaleString('id-ID')}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge className={`${
                                                            inv.status === 'paid' ? 'bg-teal-400/10 text-teal-500 hover:bg-teal-400/20 border-transparent' : 'bg-orange-400/10 text-orange-500 hover:bg-orange-400/20 border-transparent'
                                                        } shadow-none font-medium`}>
                                                            {inv.status === 'paid' ? 'Lunas' : 'Belum Lunas'}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right flex items-center justify-end gap-3 h-[60px]">
                                                        <a href={route('invoices.print', inv.id)} target="_blank" rel="noreferrer">
                                                            <Printer className="w-4 h-4 cursor-pointer text-slate-400 hover:text-blue-600 transition-colors inline-block" title="Cetak Invoice" />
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
