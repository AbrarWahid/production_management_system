import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage, router } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Clock, CheckCircle2, Trash2, Pencil, Eye, Search, FileText } from 'lucide-react';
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

export default function Index({ inquiries }) {
    const { auth } = usePage().props;
    const isKetuaDpb = auth.user.role === 'ketua_dpb';
    const [inquiryToDelete, setInquiryToDelete] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');

    const filteredInquiries = inquiries.filter(inquiry => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (inquiry.document_number || '').toLowerCase().includes(q) ||
               (inquiry.customer?.name || '').toLowerCase().includes(q) ||
               (inquiry.request_type || '').toLowerCase().includes(q);
    });

    const executeDelete = () => {
        if (inquiryToDelete) {
            router.delete(route('dpb.inquiries.destroy', inquiryToDelete), {
                onFinish: () => setInquiryToDelete(null)
            });
        }
    };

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

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">List Data Inquiry</h2>
            }
        >
            <Head title="List Data Inquiry - DPB" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    <div className="flex items-center justify-between">
                        <div className="relative w-64">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                            <Input
                                type="search"
                                placeholder="Cari No. RFQ atau Pemesan..."
                                className="pl-9 bg-white"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </div>
                    
                    {inquiries.length === 0 ? (
                        <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                            <FileText className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                            <p className="text-slate-500 font-medium text-base">Belum ada riwayat Inquiry yang masuk.</p>
                        </div>
                    ) : (
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="overflow-x-auto">
                            <Table className="w-full caption-bottom text-sm min-w-3xl">
                                <TableHeader className="bg-slate-50/50">
                                    <TableRow>
                                        <TableHead className="font-semibold text-slate-600 w-[20%]">No. RFQ</TableHead>
                                        <TableHead className="font-semibold text-slate-600 w-[20%]">Tipe Layanan</TableHead>
                                        <TableHead className="font-semibold text-slate-600 w-[25%]">Ringkasan Pemesan</TableHead>
                                        <TableHead className="font-semibold text-slate-600 w-[20%]">Status</TableHead>
                                        <TableHead className="font-semibold text-slate-600 text-right w-[15%]">Aksi</TableHead>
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
                                            <TableCell>
                                                <div>
                                                    <p className="text-sm font-medium text-slate-900">{inquiry.customer?.name}</p>
                                                    <p className="text-xs text-slate-500 max-w-[200px] truncate">{inquiry.description || '-'}</p>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <Badge className={`${getStatusColor(inquiry.feasibility_status)} shadow-none font-medium`}>
                                                    {getStatusText(inquiry.feasibility_status)}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right flex items-center justify-end gap-3 h-[60px]">
                                                {!isKetuaDpb && (
                                                    <Trash2 
                                                        className="w-4 h-4 cursor-pointer text-slate-400 hover:text-red-500 transition-colors" 
                                                        onClick={() => setInquiryToDelete(inquiry.id)}
                                                        title="Hapus"
                                                    />
                                                )}
                                                <Link href={route('dpb.inquiries.show', inquiry.id)}>
                                                    {isKetuaDpb || inquiry.feasibility_status === 'pending' ? (
                                                        <Eye className="w-4 h-4 cursor-pointer text-slate-400 hover:text-slate-800 transition-colors" title="Lihat" />
                                                    ) : (
                                                        <Pencil className="w-4 h-4 cursor-pointer text-slate-400 hover:text-slate-800 transition-colors" title="Edit" />
                                                    )}
                                                </Link>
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

            <AlertDialog open={!!inquiryToDelete} onOpenChange={(open) => !open && setInquiryToDelete(null)}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">Hapus Inquiry Secara Permanen?</AlertDialogTitle>
                        <AlertDialogDescription className="text-base leading-relaxed text-slate-600 mt-2">
                            Tindakan ini tidak dapat dibatalkan. Data Inquiry dan riwayat permintaannya akan dihapus sepenuhnya dari server.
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
