import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FileText, ArrowRight, CheckCircle2, Clock, XCircle } from 'lucide-react';

export default function Index({ quotations }) {
    const getStatusColor = (status) => {
        switch (status) {
            case 'pending_customer_approval': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
            case 'approved': return 'bg-green-100 text-green-800 border-green-200';
            case 'rejected': return 'bg-red-100 text-red-800 border-red-200';
            default: return 'bg-slate-100 text-slate-800 border-slate-200';
        }
    };

    const getStatusText = (status) => {
        switch (status) {
            case 'pending_customer_approval': return 'Menunggu Persetujuan Anda';
            case 'approved': return 'Disetujui (Menunggu PO)';
            case 'rejected': return 'Ditolak';
            default: return status;
        }
    };

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Penawaran Harga (Quotation)</h2>
            }
        >
            <Head title="Quotations" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <FileText className="w-5 h-5 text-primary" />
                                Kotak Masuk Penawaran
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {quotations.length === 0 ? (
                                <div className="p-12 text-center flex flex-col items-center">
                                    <div className="w-16 h-16 bg-slate-50 flex items-center justify-center rounded-full mb-4">
                                        <FileText className="w-8 h-8 text-slate-400" />
                                    </div>
                                    <h3 className="text-lg font-semibold text-slate-900 mb-2">Belum ada Quotation</h3>
                                    <p className="text-slate-500 text-sm max-w-sm">
                                        Saat ini belum ada penawaran harga dari pihak POLMAN terkait Inquiry Anda.
                                    </p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                                            <tr>
                                                <th className="px-6 py-4 font-semibold">Tipe Layanan</th>
                                                <th className="px-6 py-4 font-semibold">Total Penawaran</th>
                                                <th className="px-6 py-4 font-semibold">Status</th>
                                                <th className="px-6 py-4 font-semibold">Tanggal</th>
                                                <th className="px-6 py-4 font-semibold text-right">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {quotations.map((quote) => (
                                                <tr key={quote.id} className="hover:bg-slate-50/50 transition-colors">
                                                    <td className="px-6 py-4 font-medium text-slate-900">
                                                        {quote.inquiry?.request_type}
                                                    </td>
                                                    <td className="px-6 py-4 font-semibold text-slate-900">
                                                        Rp {Number(quote.total_amount).toLocaleString('id-ID')}
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusColor(quote.status)}`}>
                                                            {quote.status === 'pending_customer_approval' && <Clock className="w-3 h-3 mr-1" />}
                                                            {quote.status === 'approved' && <CheckCircle2 className="w-3 h-3 mr-1" />}
                                                            {quote.status === 'rejected' && <XCircle className="w-3 h-3 mr-1" />}
                                                            {getStatusText(quote.status)}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-500">
                                                        {new Date(quote.created_at).toLocaleDateString('id-ID')}
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        <Link href={route('quotations.show', quote.id)}>
                                                            <Button variant="outline" size="sm" className="gap-2">
                                                                Lihat Detail <ArrowRight className="w-4 h-4" />
                                                            </Button>
                                                        </Link>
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
        </AuthenticatedLayout>
    );
}
