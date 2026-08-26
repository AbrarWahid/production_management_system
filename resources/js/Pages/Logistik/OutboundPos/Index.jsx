import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ShoppingCart, ArrowRight, Truck, CheckCircle2, Factory } from 'lucide-react';

export default function Index({ pendingJobSheets, outboundPos }) {
    const { auth } = usePage().props;
    const isKetuaLogistik = auth.user.role === 'ketua_logistik';
    const updateStatus = (id, newStatus) => {
        router.patch(route('logistik.outbound-pos.status', id), {
            status: newStatus
        }, {
            preserveScroll: true
        });
    };

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Manajemen Pengadaan (Purchaser)</h2>
            }
        >
            <Head title="Manajemen Pengadaan - Purchaser" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Antrean Eksekusi Outhouse */}
                    <Card className="border-none shadow-sm border-l-4 border-l-purple-500">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <ShoppingCart className="w-5 h-5 text-purple-600" />
                                Menunggu PO Vendor (Antrean Outhouse)
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {pendingJobSheets.length === 0 ? (
                                <div className="p-8 text-center text-slate-500 text-sm">
                                    Tidak ada antrean Job Sheet Outhouse.
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-100">
                                    {pendingJobSheets.map(js => (
                                        <div key={js.id} className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                                            <div>
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="font-semibold text-slate-900 text-lg">{js.job_sheet_number}</span>
                                                    <span className="text-slate-300">•</span>
                                                    <span className="text-sm font-medium text-slate-600">{js.purchaseOrder?.quotation?.inquiry?.customer?.name}</span>
                                                    <span className="text-xs px-2 py-0.5 rounded-full border bg-purple-50 text-purple-700 border-purple-200">
                                                        OUTHOUSE
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-2 text-sm text-slate-500">
                                                    <span>Proyek: {js.purchaseOrder?.quotation?.inquiry?.request_type}</span>
                                                </div>
                                            </div>
                                            <div className="shrink-0">
                                                {!isKetuaLogistik && (
                                                    <Link href={route('logistik.outbound-pos.create', js.id)}>
                                                        <Button className="w-full md:w-auto gap-2 bg-purple-600 hover:bg-purple-700">
                                                            Terbitkan Outbound PO <ArrowRight className="w-4 h-4" />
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

                    {/* Riwayat Outbound PO */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <Truck className="w-5 h-5 text-primary" />
                                Daftar Pesanan ke Vendor
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {outboundPos.length === 0 ? (
                                <div className="p-6 text-center text-slate-500 text-sm">
                                    Belum ada Outbound PO yang diterbitkan.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                                            <tr>
                                                <th className="px-6 py-4 font-semibold">Nomor PO Keluar</th>
                                                <th className="px-6 py-4 font-semibold">Vendor (Pihak Ke-3)</th>
                                                <th className="px-6 py-4 font-semibold">Referensi JS</th>
                                                <th className="px-6 py-4 font-semibold">Nilai (Rp)</th>
                                                <th className="px-6 py-4 font-semibold">Status</th>
                                                <th className="px-6 py-4 font-semibold">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {outboundPos.map((po) => (
                                                <tr key={po.id} className="hover:bg-slate-50/50 transition-colors">
                                                    <td className="px-6 py-4 font-bold text-primary">
                                                        {po.po_number}
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-900 font-medium flex items-center gap-2">
                                                        <Factory className="w-4 h-4 text-slate-400" />
                                                        {po.vendor?.name}
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-600">
                                                        {po.jobSheet?.job_sheet_number}
                                                    </td>
                                                    <td className="px-6 py-4 font-semibold">
                                                        {Number(po.amount).toLocaleString('id-ID')}
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                                                            po.status === 'completed' ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : 'bg-amber-100 text-amber-800 border-amber-200'
                                                        }`}>
                                                            {po.status === 'completed' ? 'Selesai Diterima' : 'Menunggu Vendor'}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        {po.status === 'pending' && !isKetuaLogistik && (
                                                            <Button 
                                                                size="sm" 
                                                                variant="outline"
                                                                className="text-emerald-600 border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700"
                                                                onClick={() => updateStatus(po.id, 'completed')}
                                                            >
                                                                <CheckCircle2 className="w-4 h-4 mr-2" />
                                                                Konfirmasi Terima Barang
                                                            </Button>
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
        </AuthenticatedLayout>
    );
}
