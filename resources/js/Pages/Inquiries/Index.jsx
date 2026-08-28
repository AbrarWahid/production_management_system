import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { PlusCircle, Search, Clock, FileText, CheckCircle2, Pencil } from 'lucide-react';

export default function Index({ inquiries }) {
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

    const hasActiveInquiry = inquiries.some(inq => inq.feasibility_status === 'pending');

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">List Inquiry</h2>
                    <Link href={route('inquiries.create')}>
                        <Button size="sm" className="gap-2">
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
                        <div className="flex flex-col items-center justify-center p-12 bg-white rounded-xl border border-slate-200 shadow-sm">
                            <div className="w-16 h-16 bg-slate-50 flex items-center justify-center rounded-full mb-4">
                                <FileText className="w-8 h-8 text-slate-400" />
                            </div>
                            <h3 className="text-lg font-semibold text-slate-900">Belum ada Inquiry</h3>
                            <p className="text-slate-500 mt-2 mb-6 text-center max-w-md">
                                Anda belum membuat permintaan penawaran (Inquiry) apa pun. Klik tombol di bawah untuk membuat Inquiry baru.
                            </p>
                            <Link href={route('inquiries.create')}>
                                <Button>Buat Inquiry Baru</Button>
                            </Link>
                        </div>
                    ) : (
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm text-left">
                                    <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                                        <tr>
                                            <th className="px-6 py-4 font-semibold">No Rfq</th>
                                            <th className="px-6 py-4 font-semibold">Tipe Layanan</th>
                                            <th className="px-6 py-4 font-semibold">Ringkasan Pemesanan</th>
                                            <th className="px-6 py-4 font-semibold">Status</th>
                                            <th className="px-6 py-4 font-semibold">Tanggal Dibuat</th>
                                            {hasActiveInquiry && (
                                                <th className="px-6 py-4 font-semibold text-right">Aksi</th>
                                            )}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {inquiries.map((inquiry) => (
                                            <tr key={inquiry.id} className="hover:bg-slate-50/50 transition-colors">
                                                <td className="px-6 py-4 font-medium text-slate-900 whitespace-nowrap">
                                                    {inquiry.document_number || <span className="text-slate-400 italic text-sm">Menunggu Draft</span>}
                                                </td>
                                                <td className="px-6 py-4 font-medium text-slate-900">
                                                    {inquiry.request_type}
                                                </td>
                                                <td className="px-6 py-4 text-slate-600 max-w-md truncate">
                                                    {inquiry.description || '-'}
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusColor(inquiry.feasibility_status)}`}>
                                                        {inquiry.feasibility_status === 'pending' && <Clock className="w-3 h-3 mr-1" />}
                                                        {inquiry.feasibility_status !== 'pending' && <CheckCircle2 className="w-3 h-3 mr-1" />}
                                                        {getStatusText(inquiry.feasibility_status)}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 text-slate-500">
                                                    {new Date(inquiry.created_at).toLocaleDateString('id-ID', {
                                                        day: 'numeric', month: 'short', year: 'numeric'
                                                    })}
                                                </td>
                                                {hasActiveInquiry && (
                                                    <td className="px-6 py-4 text-right">
                                                        {inquiry.feasibility_status === 'pending' && (
                                                            <Link href={route('inquiries.edit', inquiry.id)}>
                                                                <Button variant="outline" size="sm" className="gap-2 text-blue-600 hover:text-blue-700">
                                                                    <Pencil className="w-4 h-4" /> Edit
                                                                </Button>
                                                            </Link>
                                                        )}
                                                    </td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                </div>
            </div>
        </AuthenticatedLayout>
    );
}
