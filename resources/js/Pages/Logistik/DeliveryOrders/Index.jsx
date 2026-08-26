import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Truck, ArrowRight, CheckCircle2, User, FileText, Printer } from 'lucide-react';

export default function Index({ pendingJobSheets, completedDos }) {
    const { auth } = usePage().props;
    const isKetuaLogistik = auth.user.role === 'ketua_logistik';

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Pengiriman (Delivery Orders)</h2>
            }
        >
            <Head title="Pengiriman (DO) - Logistik" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Daftar Job Sheet yang belum di DO */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <FileText className="w-5 h-5 text-primary" />
                                Siap Kirim (Antrean DO)
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {pendingJobSheets.length === 0 ? (
                                <div className="p-6 text-center text-slate-500 text-sm">
                                    Tidak ada Job Sheet yang siap untuk dikirim.
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-100">
                                    {pendingJobSheets.map(job => (
                                        <div key={job.id} className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                                            <div>
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="font-semibold text-slate-900">{job.purchase_order?.quotation?.inquiry?.customer?.name}</span>
                                                    <span className="text-slate-300">•</span>
                                                    <span className="text-sm font-medium text-slate-600">No. SPK: {job.job_sheet_number}</span>
                                                    <span className="text-slate-300">•</span>
                                                    <span className="text-sm text-slate-500">Ref PO: {job.purchase_order?.po_number}</span>
                                                </div>
                                                <p className="text-sm text-slate-500 max-w-2xl truncate">Tipe Pengerjaan: {job.execution_type}</p>
                                            </div>
                                            <div className="shrink-0">
                                                {!isKetuaLogistik && (
                                                    <Link href={route('logistik.delivery-orders.create', job.id)}>
                                                        <Button className="w-full md:w-auto gap-2 bg-primary hover:bg-primary/90 text-white">
                                                            Buat Delivery Order <ArrowRight className="w-4 h-4" />
                                                        </Button>
                                                    </Link>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Riwayat DO */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <Truck className="w-5 h-5 text-primary" />
                                Riwayat Delivery Order
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {completedDos.length === 0 ? (
                                <div className="p-6 text-center text-slate-500 text-sm">
                                    Belum ada Delivery Order yang pernah diterbitkan.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                                            <tr>
                                                <th className="px-6 py-4 font-semibold">Tujuan (Customer)</th>
                                                <th className="px-6 py-4 font-semibold">No DO</th>
                                                <th className="px-6 py-4 font-semibold">No SPK (Ref)</th>
                                                <th className="px-6 py-4 font-semibold">Tanggal Kirim</th>
                                                <th className="px-6 py-4 font-semibold">Status</th>
                                                <th className="px-6 py-4 font-semibold text-right">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {completedDos.map((doItem) => (
                                                <tr key={doItem.id} className="hover:bg-slate-50/50 transition-colors">
                                                    <td className="px-6 py-4 font-medium text-slate-900 flex items-center gap-2">
                                                        <User className="w-4 h-4 text-slate-400" />
                                                        {doItem.job_sheet?.purchase_order?.quotation?.inquiry?.customer?.name}
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-600 font-semibold">
                                                        {doItem.do_number}
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-500">
                                                        {doItem.job_sheet?.job_sheet_number}
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-500">
                                                        {new Date(doItem.delivery_date).toLocaleDateString('id-ID')}
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border bg-green-100 text-green-800 border-green-200 gap-1">
                                                            <CheckCircle2 className="w-3 h-3" /> {doItem.status}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        <a href={route('delivery-orders.print', doItem.id)} target="_blank" rel="noreferrer">
                                                            <Button size="sm" variant="outline" className="gap-2 border-blue-200 text-blue-700 hover:bg-blue-50">
                                                                <Printer className="w-4 h-4" /> Cetak DO
                                                            </Button>
                                                        </a>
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
