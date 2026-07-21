import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head } from '@inertiajs/react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Award, FileText } from 'lucide-react';

export default function Index({ purchaseOrders }) {
    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Purchase Orders (PO)</h2>
            }
        >
            <Head title="Purchase Orders" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <Award className="w-5 h-5 text-primary" />
                                Riwayat Purchase Order Anda
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {purchaseOrders.length === 0 ? (
                                <div className="p-12 text-center flex flex-col items-center">
                                    <div className="w-16 h-16 bg-slate-50 flex items-center justify-center rounded-full mb-4">
                                        <FileText className="w-8 h-8 text-slate-400" />
                                    </div>
                                    <h3 className="text-lg font-semibold text-slate-900 mb-2">Belum ada PO</h3>
                                    <p className="text-slate-500 text-sm max-w-sm">
                                        Anda belum menerbitkan Purchase Order apa pun ke pihak POLMAN.
                                    </p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                                            <tr>
                                                <th className="px-6 py-4 font-semibold">Nomor PO</th>
                                                <th className="px-6 py-4 font-semibold">Terkait Proyek</th>
                                                <th className="px-6 py-4 font-semibold">Total Nilai Kontrak</th>
                                                <th className="px-6 py-4 font-semibold">Tanggal Terbit</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {purchaseOrders.map((po) => (
                                                <tr key={po.id} className="hover:bg-slate-50/50 transition-colors">
                                                    <td className="px-6 py-4 font-bold text-primary">
                                                        {po.po_number}
                                                    </td>
                                                    <td className="px-6 py-4 font-medium text-slate-900">
                                                        {po.quotation?.inquiry?.request_type}
                                                    </td>
                                                    <td className="px-6 py-4 font-semibold text-slate-900">
                                                        Rp {Number(po.quotation?.total_amount).toLocaleString('id-ID')}
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-500">
                                                        {new Date(po.issued_date).toLocaleDateString('id-ID')}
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
