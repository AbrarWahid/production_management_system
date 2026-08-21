import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage, router } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Calculator, ArrowRight, Building2, User, Pencil, Trash2 } from 'lucide-react';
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
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Kalkulasi & Quotation (UPM Planner)</h2>
            }
        >
            <Head title="Kalkulasi & Quotation - UPM" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Daftar Inquiry yang Butuh Quotation */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <Calculator className="w-5 h-5 text-primary" />
                                Butuh Kalkulasi (Antrean Quotation)
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {inquiries.length === 0 ? (
                                <div className="p-6 text-center text-slate-500 text-sm">
                                    Tidak ada antrean proyek yang perlu dihitung.
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-100">
                                    {inquiries.map(inquiry => (
                                        <div key={inquiry.id} className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                                            <div>
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="font-semibold text-slate-900">{inquiry.customer?.name}</span>
                                                    <span className="text-slate-300">•</span>
                                                    <span className="text-sm font-medium text-slate-600">{inquiry.request_type}</span>
                                                    <span className={`text-xs px-2 py-0.5 rounded-full border ${inquiry.feasibility_status === 'feasible_inhouse' ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-purple-50 text-purple-700 border-purple-200'}`}>
                                                        {inquiry.feasibility_status === 'feasible_inhouse' ? 'Inhouse' : 'Outhouse'}
                                                    </span>
                                                </div>
                                                <p className="text-sm text-slate-500 max-w-2xl truncate">{inquiry.description}</p>
                                            </div>
                                            <div className="shrink-0">
                                                <Link href={route('dpb.quotations.create', inquiry.id)}>
                                                    <Button className="w-full md:w-auto gap-2">
                                                        Kalkulasi Biaya <ArrowRight className="w-4 h-4" />
                                                    </Button>
                                                </Link>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Riwayat Quotation yang Sudah Dibuat */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <Building2 className="w-5 h-5 text-primary" />
                                Riwayat Quotation yang Dikirim
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {quotations.length === 0 ? (
                                <div className="p-6 text-center text-slate-500 text-sm">
                                    Belum ada quotation yang pernah dibuat.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                                            <tr>
                                                <th className="px-6 py-4 font-semibold">Tujuan (Customer)</th>
                                                <th className="px-6 py-4 font-semibold">Proyek</th>
                                                <th className="px-6 py-4 font-semibold">Total Harga</th>
                                                <th className="px-6 py-4 font-semibold">Status</th>
                                                <th className="px-6 py-4 font-semibold">Tanggal</th>
                                                <th className="px-6 py-4 font-semibold text-right">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {quotations.map((quote) => (
                                                <tr key={quote.id} className="hover:bg-slate-50/50 transition-colors">
                                                    <td className="px-6 py-4 font-medium text-slate-900 flex items-center gap-2">
                                                        <User className="w-4 h-4 text-slate-400" />
                                                        {quote.inquiry?.customer?.name}
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-600">
                                                        {quote.inquiry?.request_type}
                                                    </td>
                                                    <td className="px-6 py-4 font-semibold text-slate-900">
                                                        Rp {Number(quote.total_amount).toLocaleString('id-ID')}
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                                                            quote.status === 'approved' ? 'bg-green-100 text-green-800 border-green-200' :
                                                            quote.status === 'rejected' ? 'bg-red-100 text-red-800 border-red-200' :
                                                            'bg-yellow-100 text-yellow-800 border-yellow-200'
                                                        }`}>
                                                            {quote.status === 'approved' ? 'Disetujui' : quote.status === 'rejected' ? 'Ditolak' : 'Pending Approval'}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-500">
                                                        {new Date(quote.created_at).toLocaleDateString('id-ID')}
                                                    </td>
                                                    <td className="px-6 py-4 text-right flex items-center justify-end gap-2">
                                                        {quote.status === 'pending_customer_approval' && (
                                                            <>
                                                                <Link href={route('dpb.quotations.edit', quote.id)}>
                                                                    <Button variant="outline" size="sm" className="gap-2 text-blue-600 hover:text-blue-700">
                                                                        <Pencil className="w-4 h-4" /> Edit
                                                                    </Button>
                                                                </Link>
                                                                {isKetuaDpb && (
                                                                    <Button 
                                                                        variant="destructive" 
                                                                        size="sm" 
                                                                        className="gap-2 bg-red-600 hover:bg-red-700 text-white" 
                                                                        onClick={() => setQuoteToDelete(quote.id)}
                                                                    >
                                                                        <Trash2 className="w-4 h-4" /> Hapus
                                                                    </Button>
                                                                )}
                                                            </>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                </div>
            </div>

            <AlertDialog open={!!quoteToDelete} onOpenChange={(open) => !open && setQuoteToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Hapus Quotation Secara Permanen?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Tindakan ini tidak dapat dibatalkan. Data Quotation akan dihapus sepenuhnya dari server. (Inquiry tidak akan terhapus).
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
