import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { PlusCircle, Search, Clock, FileText, CheckCircle2, Pencil } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

import { useState } from 'react';

export default function Index({ inquiries }) {
    const [searchQuery, setSearchQuery] = useState('');

    const filteredInquiries = inquiries.filter(inquiry => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (inquiry.document_number || '').toLowerCase().includes(q) ||
               (inquiry.request_type || '').toLowerCase().includes(q);
    });
    const getStatusColor = (status) => {
        switch (status) {
            case 'pending': return 'bg-orange-400/10 text-orange-500 hover:bg-orange-400/20 border-transparent';
            case 'feasible_inhouse': return 'bg-teal-400/10 text-teal-500 hover:bg-teal-400/20 border-transparent';
            case 'feasible_outhouse': return 'bg-purple-400/10 text-purple-500 hover:bg-purple-400/20 border-transparent';
            case 'rejected': return 'bg-red-500/10 text-red-500 hover:bg-red-500/20 border-transparent';
            default: return 'bg-slate-100 text-slate-800 border-transparent';
        }
    };

    const getStatusText = (status) => {
        switch (status) {
            case 'pending': return 'Pending Approval';
            case 'feasible_inhouse': return 'Approved (Inhouse)';
            case 'feasible_outhouse': return 'Approved (Outhouse)';
            case 'rejected': return 'Rejected';
            default: return status;
        }
    };

    const hasActiveInquiry = inquiries.some(inq => inq.feasibility_status === 'pending');

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">List Inquiry</h2>
                    <Link href={route('inquiries.create')}>
                        <Button className="h-10 px-5 gap-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm hover:shadow-md transition-all font-semibold">
                            <PlusCircle className="w-4 h-4" />
                            Create Inquiry
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title="Inquiries" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    
                    {inquiries.length === 0 ? (
                        <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                            <FileText className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                            <p className="text-slate-500 font-medium text-base mb-6">Belum ada riwayat Inquiry / RFQ.</p>
                            <Link href={route('inquiries.create')}>
                                <Button className="h-11 px-6 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground shadow-md hover:shadow-lg transition-all gap-2 font-semibold mx-auto">
                                    <PlusCircle className="w-4 h-4" />
                                    Buat Inquiry Baru
                                </Button>
                            </Link>
                        </div>
                    ) : (
                        <>
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-lg font-bold text-slate-800">
                                    <FileText className="w-5 h-5 inline-block mr-2 text-primary" />
                                    Daftar Inquiry / RFQ
                                </h3>
                                <div className="relative w-full sm:w-64">
                                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                                    <Input
                                        type="search"
                                        placeholder="Cari No. RFQ..."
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
                                                <TableHead className="font-semibold text-slate-600 w-[15%]">No Rfq</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[20%]">Tipe Layanan</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[25%]">Ringkasan Pemesanan</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[15%]">Status</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[15%]">Tanggal Dibuat</TableHead>
                                                <TableHead className="font-semibold text-slate-600 text-right w-[10%]">Aksi</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredInquiries.map((inquiry) => (
                                                <TableRow key={inquiry.id}>
                                                    <TableCell className="font-bold text-primary">
                                                        {inquiry.document_number || <span className="text-slate-400 italic text-sm font-normal">Menunggu Draft</span>}
                                                    </TableCell>
                                                    <TableCell className="text-slate-600">
                                                        {inquiry.request_type}
                                                    </TableCell>
                                                    <TableCell className="text-slate-600">
                                                        <div className="max-w-[200px] truncate">
                                                            {inquiry.description || '-'}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge className={`${getStatusColor(inquiry.feasibility_status)} shadow-none font-medium`}>
                                                            {getStatusText(inquiry.feasibility_status)}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-slate-500">
                                                        {new Date(inquiry.created_at).toLocaleDateString('id-ID', {
                                                            day: 'numeric', month: 'short', year: 'numeric'
                                                        })}
                                                    </TableCell>
                                                    <TableCell className="text-right flex items-center justify-end gap-3 h-[60px]">
                                                        {inquiry.feasibility_status === 'pending' && (
                                                            <Link href={route('inquiries.edit', inquiry.id)}>
                                                                <Pencil className="w-4 h-4 cursor-pointer text-slate-400 hover:text-blue-600 transition-colors inline-block" title="Edit" />
                                                            </Link>
                                                        )}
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
