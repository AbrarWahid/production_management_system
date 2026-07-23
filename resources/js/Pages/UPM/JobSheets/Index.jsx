import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LayoutDashboard, ArrowRight, ClipboardList, CheckCircle2 } from 'lucide-react';

export default function Index({ pendingPOs, jobSheets }) {
    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Registrasi Job Sheet (UPM Planner)</h2>
            }
        >
            <Head title="Registrasi Job Sheet - UPM" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Antrean PO dari Customer */}
                    <Card className="border-none shadow-sm border-l-4 border-l-emerald-500">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <LayoutDashboard className="w-5 h-5 text-emerald-600" />
                                Menunggu Registrasi (PO Baru Masuk)
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {pendingPOs.length === 0 ? (
                                <div className="p-8 text-center text-slate-500 text-sm">
                                    Tidak ada antrean Purchase Order baru dari Klien.
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-100">
                                    {pendingPOs.map(po => (
                                        <div key={po.id} className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                                            <div>
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="font-semibold text-slate-900 text-lg">{po.po_number}</span>
                                                    <span className="text-slate-300">•</span>
                                                    <span className="text-sm font-medium text-slate-600">{po.quotation?.inquiry?.customer?.name}</span>
                                                </div>
                                                <div className="flex items-center gap-2 text-sm text-slate-500">
                                                    <span>Proyek: {po.quotation?.inquiry?.request_type}</span>
                                                    <span>-</span>
                                                    <span>Tgl Terbit: {new Date(po.issued_date).toLocaleDateString('id-ID')}</span>
                                                </div>
                                            </div>
                                            <div className="shrink-0">
                                                <Link href={route('upm.job-sheets.create', po.id)}>
                                                    <Button className="w-full md:w-auto gap-2 bg-emerald-600 hover:bg-emerald-700">
                                                        Terbitkan Job Sheet <ArrowRight className="w-4 h-4" />
                                                    </Button>
                                                </Link>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Riwayat Job Sheet */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <ClipboardList className="w-5 h-5 text-primary" />
                                Riwayat Job Sheet Diterbitkan
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {jobSheets.length === 0 ? (
                                <div className="p-6 text-center text-slate-500 text-sm">
                                    Belum ada Job Sheet yang diregistrasi.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                                            <tr>
                                                <th className="px-6 py-4 font-semibold">Nomor Job Sheet</th>
                                                <th className="px-6 py-4 font-semibold">Terkait PO</th>
                                                <th className="px-6 py-4 font-semibold">Tipe Eksekusi</th>
                                                <th className="px-6 py-4 font-semibold">Status</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {jobSheets.map((js) => (
                                                <tr key={js.id} className="hover:bg-slate-50/50 transition-colors">
                                                    <td className="px-6 py-4 font-bold text-primary">
                                                        {js.job_sheet_number}
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-600">
                                                        {js.purchaseOrder?.po_number}
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${js.execution_type === 'inhouse' ? 'bg-blue-100 text-blue-800 border-blue-200' : 'bg-purple-100 text-purple-800 border-purple-200'}`}>
                                                            {js.execution_type.toUpperCase()}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border bg-yellow-100 text-yellow-800 border-yellow-200">
                                                            Pending
                                                        </span>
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
