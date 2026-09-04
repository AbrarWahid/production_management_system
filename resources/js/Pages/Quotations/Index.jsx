import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { FileText, ArrowRight, CheckCircle2, Clock, XCircle, Search, Eye } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

import { useState } from 'react';

export default function Index({ quotations }) {
    const [searchQuery, setSearchQuery] = useState('');

    const filteredQuotations = quotations.filter(quote => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (quote.inquiry?.request_type || '').toLowerCase().includes(q) ||
               (quote.status || '').toLowerCase().includes(q);
    });
    const getStatusColor = (status) => {
        switch (status) {
            case 'pending_customer_approval': return 'bg-orange-400/10 text-orange-500 hover:bg-orange-400/20 border-transparent';
            case 'approved': return 'bg-teal-400/10 text-teal-500 hover:bg-teal-400/20 border-transparent';
            case 'rejected': return 'bg-red-500/10 text-red-500 hover:bg-red-500/20 border-transparent';
            default: return 'bg-slate-100 text-slate-800 border-transparent';
        }
    };

    const getStatusText = (status) => {
        switch (status) {
            case 'pending_customer_approval': return 'Menunggu Persetujuan Anda';
            case 'approved': return 'Disetujui';
            case 'rejected': return 'Ditolak';
            default: return status;
        }
    };

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">List Quotation</h2>
            }
        >
            <Head title="Quotations" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {quotations.length === 0 ? (
                        <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                            <FileText className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                            <p className="text-slate-500 font-medium text-base">Belum ada riwayat Quotation.</p>
                        </div>
                    ) : (
                        <>
                            <div className="flex items-center justify-between">
                                <div className="relative w-64">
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

                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                                <div className="overflow-x-auto">
                                    <Table className="w-full caption-bottom text-sm min-w-3xl">
                                        <TableHeader className="bg-slate-50/50">
                                            <TableRow>
                                                <TableHead className="font-semibold text-slate-600 w-[25%]">Tipe Layanan</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[25%]">Total Penawaran</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[20%]">Status</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[20%]">Tanggal</TableHead>
                                                <TableHead className="font-semibold text-slate-600 text-right w-[10%]">Aksi</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredQuotations.map((quote) => (
                                                <TableRow key={quote.id}>
                                                    <TableCell className="font-bold text-primary">
                                                        {quote.inquiry?.request_type}
                                                    </TableCell>
                                                    <TableCell className="font-semibold text-slate-900">
                                                        Rp {Number(quote.total_amount).toLocaleString('id-ID')}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge className={`${getStatusColor(quote.status)} shadow-none font-medium`}>
                                                            {getStatusText(quote.status)}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-slate-500">
                                                        {new Date(quote.created_at).toLocaleDateString('id-ID')}
                                                    </TableCell>
                                                    <TableCell className="text-right flex items-center justify-end gap-3 h-[60px]">
                                                        <Link href={route('quotations.show', quote.id)}>
                                                            <Eye className="w-4 h-4 cursor-pointer text-slate-400 hover:text-blue-600 transition-colors inline-block" title="Lihat Detail" />
                                                        </Link>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
