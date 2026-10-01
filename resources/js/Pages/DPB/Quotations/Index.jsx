import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage, router } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Calculator, ArrowRight, Building2, User, Pencil, Trash2, Search, Printer } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useState } from 'react';

export default function Index({ inquiries, quotations }) {
    const { auth } = usePage().props;
    const isKetuaDpb = auth.user.role === 'ketua_dpb';
    const [quoteToDelete, setQuoteToDelete] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');

    const filteredQuotations = quotations.filter(quote => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (quote.inquiry?.customer?.name || '').toLowerCase().includes(q) ||
               (quote.inquiry?.request_type || '').toLowerCase().includes(q) ||
               (quote.status || '').toLowerCase().includes(q);
    });

    const executeDelete = () => {
        if (quoteToDelete) {
            router.delete(route('dpb.quotations.destroy', quoteToDelete), {
                onFinish: () => setQuoteToDelete(null)
            });
        }
    };
    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Quotation</h2>
            }
        >
            <Head title="Quotation - DPB" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Daftar Inquiry yang Butuh Quotation */}
                    <div className="space-y-4">
                        <h3 className="font-semibold text-lg text-slate-900 flex items-center gap-2">
                            <Calculator className="w-5 h-5 text-primary" />
                            Quotation Queue
                        </h3>
                        <div className="w-full">
                            {inquiries.length === 0 ? (
                                <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                    <Calculator className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                    <p className="text-slate-500 font-medium text-base">Hore! Tidak ada antrean proyek yang perlu dihitung.</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {inquiries.map(inquiry => (
                                        <div key={inquiry.id} className="group relative bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg hover:border-primary/40 transition-all duration-300 flex flex-col md:flex-row md:items-center justify-between gap-6 overflow-hidden">
                                            {/* Decorative Background Element */}
                                            <div className="absolute top-1/2 -translate-y-1/2 -right-10 w-32 h-32 bg-primary/5 rounded-full blur-2xl transition-all duration-500 group-hover:bg-primary/10 group-hover:scale-150 pointer-events-none" />
                                            
                                            <div className="relative z-10 flex-1">
                                                <div className="flex flex-wrap items-center gap-3 mb-2">
                                                    <span className="font-semibold text-slate-900">{inquiry.customer?.name}</span>
                                                    <span className="text-slate-300 hidden sm:inline">•</span>
                                                    <span className={`shrink-0 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                                                        inquiry.feasibility_status === 'feasible_inhouse' 
                                                            ? 'bg-blue-50 text-blue-700 border border-blue-200' 
                                                            : 'bg-purple-50 text-purple-700 border border-purple-200'
                                                    }`}>
                                                        {inquiry.feasibility_status === 'feasible_inhouse' ? 'Inhouse' : 'Outhouse'}
                                                    </span>
                                                    <span className="text-slate-300 hidden sm:inline">•</span>
                                                    <span className="text-xs font-medium text-slate-400 bg-slate-50 px-2 py-1 rounded-md border border-slate-100">
                                                        Ref: {inquiry.document_number}
                                                    </span>
                                                </div>
                                                
                                                <h4 className="text-lg font-bold text-slate-900 mb-1 leading-tight group-hover:text-primary transition-colors">{inquiry.request_type}</h4>
                                                
                                                <p className="text-sm text-slate-500 line-clamp-1 leading-relaxed">
                                                    {inquiry.description || 'Tidak ada deskripsi spesifik yang diberikan.'}
                                                </p>
                                            </div>
                                            
                                            <div className="relative z-10 shrink-0 md:pl-6 md:border-l md:border-slate-100 flex items-center justify-end w-full md:w-auto">
                                                {!isKetuaDpb && (
                                                    <Link href={route('dpb.quotations.create', inquiry.id)} className="w-full md:w-auto">
                                                        <Button size="sm" className="w-full md:w-auto gap-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm hover:shadow-md h-10 px-6 transition-all hover:scale-105 active:scale-95">
                                                            Kalkulasi <ArrowRight className="w-4 h-4" />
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

                    {/* Riwayat Quotation yang Sudah Dibuat */}
                    <div className="space-y-4 pt-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <h3 className="font-semibold text-lg text-slate-900 flex items-center gap-2">
                                <Building2 className="w-5 h-5 text-primary" />
                                Quotation History
                            </h3>
                            <div className="relative w-full sm:w-64">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                                <Input 
                                    type="search" 
                                    placeholder="Cari Quotation..." 
                                    className="pl-9 bg-white" 
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                        </div>

                        {quotations.length === 0 ? (
                            <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                <Calculator className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                <p className="text-slate-500 font-medium text-base">Belum ada riwayat Quotation.</p>
                            </div>
                        ) : (
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                                <div className="overflow-x-auto">
                                    <Table className="w-full caption-bottom text-sm min-w-3xl">
                                        <TableHeader className="bg-slate-50/50">
                                            <TableRow>
                                                <TableHead className="font-semibold text-slate-600 w-[20%]">Tujuan (Customer)</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[20%]">Proyek</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[20%]">Total Harga</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[15%]">Status</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[15%]">Tanggal</TableHead>
                                                <TableHead className="font-semibold text-slate-600 text-right w-[10%]">Aksi</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredQuotations.map((quote) => (
                                                <TableRow key={quote.id}>
                                                    <TableCell className="font-bold text-primary">
                                                        <p className="text-sm font-bold text-primary">{quote.inquiry?.customer?.name}</p>
                                                    </TableCell>
                                                    <TableCell className="text-slate-600">
                                                        {quote.inquiry?.request_type}
                                                    </TableCell>
                                                    <TableCell className="font-semibold text-slate-900">
                                                        Rp {Number(quote.total_amount).toLocaleString('id-ID')}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge className={`${
                                                            quote.status === 'approved' ? 'bg-teal-400/10 text-teal-500 hover:bg-teal-400/20 border-transparent' :
                                                            quote.status === 'rejected' ? 'bg-red-500/10 text-red-500 hover:bg-red-500/20 border-transparent' :
                                                            'bg-orange-400/10 text-orange-500 hover:bg-orange-400/20 border-transparent'
                                                        } shadow-none font-medium`}>
                                                            {quote.status === 'approved' ? 'Disetujui' : quote.status === 'rejected' ? 'Ditolak' : 'Pending Approval'}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-slate-500">
                                                        {new Date(quote.created_at).toLocaleDateString('id-ID')}
                                                    </TableCell>
                                                    <TableCell className="text-right flex items-center justify-end gap-3 h-[60px]">
                                                        {quote.status === 'pending_customer_approval' && !isKetuaDpb && (
                                                            <>
                                                                <Link href={route('dpb.quotations.edit', quote.id)}>
                                                                    <Pencil className="w-4 h-4 cursor-pointer text-slate-400 hover:text-blue-600 transition-colors inline-block" title="Edit" />
                                                                </Link>
                                                                <Trash2 
                                                                    className="w-4 h-4 cursor-pointer text-slate-400 hover:text-red-500 transition-colors inline-block" 
                                                                    title="Hapus"
                                                                    onClick={() => setQuoteToDelete(quote.id)}
                                                                />
                                                            </>
                                                        )}
                                                        <a href={route('dpb.quotations.print', quote.id)} target="_blank" rel="noopener noreferrer">
                                                            <Printer className="w-4 h-4 cursor-pointer text-slate-400 hover:text-primary transition-colors inline-block" title="Print" />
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

            <AlertDialog open={!!quoteToDelete} onOpenChange={(open) => !open && setQuoteToDelete(null)}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">Hapus Quotation Secara Permanen?</AlertDialogTitle>
                        <AlertDialogDescription className="text-base leading-relaxed text-slate-600 mt-2">
                            Tindakan ini tidak dapat dibatalkan. Data Quotation akan dihapus sepenuhnya dari server. (Inquiry tidak akan terhapus).
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6">
                        <AlertDialogCancel className="rounded-xl h-11 px-6 font-semibold">Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={executeDelete} className="rounded-xl h-11 px-6 font-semibold bg-red-600 hover:bg-red-700 text-white">
                            Ya, Hapus
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
