import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage, router } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Clock, CheckCircle2, ArrowRight, Trash2, Pencil } from 'lucide-react';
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

    const executeDelete = () => {
        if (inquiryToDelete) {
            router.delete(route('dpb.inquiries.destroy', inquiryToDelete), {
                onFinish: () => setInquiryToDelete(null)
            });
        }
    };

    const getStatusColor = (status) => {
        switch (status) {
            case 'pending': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
            case 'feasible_inhouse': return 'bg-blue-100 text-blue-800 border-blue-200';
            case 'feasible_outhouse': return 'bg-purple-100 text-purple-800 border-purple-200';
            case 'rejected': return 'bg-red-100 text-red-800 border-red-200';
            default: return 'bg-slate-100 text-slate-800 border-slate-200';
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
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                                    <tr>
                                        <th className="px-6 py-4 font-semibold">No. RFQ</th>
                                        <th className="px-6 py-4 font-semibold">Tipe Layanan</th>
                                        <th className="px-6 py-4 font-semibold">Ringkasan Pemesan</th>
                                        <th className="px-6 py-4 font-semibold">Status</th>
                                        <th className="px-6 py-4 font-semibold text-right">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {inquiries.length === 0 ? (
                                        <tr>
                                            <td colSpan="5" className="px-6 py-8 text-center text-slate-500">
                                                Belum ada inquiry yang masuk.
                                            </td>
                                        </tr>
                                    ) : inquiries.map((inquiry) => (
                                        <tr key={inquiry.id} className="hover:bg-slate-50/50 transition-colors">
                                            <td className="px-6 py-4 font-medium text-slate-900 whitespace-nowrap">
                                                {inquiry.document_number || <span className="text-slate-400 italic text-sm">Menunggu Draft</span>}
                                            </td>
                                            <td className="px-6 py-4 font-medium text-slate-900">
                                                {inquiry.request_type}
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="font-medium text-slate-900">{inquiry.customer?.name}</div>
                                                <div className="text-xs text-slate-500 max-w-[200px] truncate">{inquiry.description || '-'}</div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusColor(inquiry.feasibility_status)}`}>
                                                    {inquiry.feasibility_status === 'pending' && <Clock className="w-3 h-3 mr-1" />}
                                                    {inquiry.feasibility_status !== 'pending' && <CheckCircle2 className="w-3 h-3 mr-1" />}
                                                    {getStatusText(inquiry.feasibility_status)}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 flex items-center justify-end gap-2">
                                                {!isKetuaDpb && (
                                                    <Button 
                                                        variant="destructive" 
                                                        size="sm" 
                                                        className="gap-2 bg-red-600 hover:bg-red-700 text-white" 
                                                        onClick={() => setInquiryToDelete(inquiry.id)}
                                                    >
                                                        <Trash2 className="w-4 h-4" /> Hapus
                                                    </Button>
                                                )}
                                                <Link href={route('dpb.inquiries.show', inquiry.id)}>
                                                    <Button variant="outline" size="sm" className="gap-2 min-w-[105px]">
                                                        {isKetuaDpb ? (
                                                            <>Lihat <ArrowRight className="w-4 h-4" /></>
                                                        ) : inquiry.feasibility_status === 'pending' ? (
                                                            <>Review <ArrowRight className="w-4 h-4" /></>
                                                        ) : (
                                                            <><Pencil className="w-4 h-4" /> Edit</>
                                                      )}
                                                    </Button>
                                                </Link>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>

            <AlertDialog open={!!inquiryToDelete} onOpenChange={(open) => !open && setInquiryToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Hapus Inquiry Secara Permanen?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Tindakan ini tidak dapat dibatalkan. Data Inquiry dan riwayat permintaannya akan dihapus sepenuhnya dari server.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={executeDelete} className="bg-red-600 hover:bg-red-700 text-white">
                            Ya, Hapus
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
