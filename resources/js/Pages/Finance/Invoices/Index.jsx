import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Receipt, ArrowRight, CheckCircle2, User, FileText, Printer } from 'lucide-react';

export default function Index({ pendingInvoices, completedInvoices }) {
    const { auth } = usePage().props;
    const isKetuaFinance = auth.user.role === 'ketua_finance';

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Invoicing (Penagihan)</h2>
            }
        >
            <Head title="Invoicing - Finance" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Antrean Invoice (Job Sheet yang sudah di-DO) */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <FileText className="w-5 h-5 text-primary" />
                                Antrean Penagihan (Siap Buat Invoice)
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {pendingInvoices.length === 0 ? (
                                <div className="p-6 text-center text-slate-500 text-sm">
                                    Tidak ada antrean penagihan.
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-100">
                                    {pendingInvoices.map(job => (
                                        <div key={job.id} className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                                            <div>
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="font-semibold text-slate-900">{job.purchase_order?.quotation?.inquiry?.customer?.name}</span>
                                                    <span className="text-slate-300">•</span>
                                                    <span className="text-sm font-medium text-slate-600">No. DO: {job.delivery_order?.do_number}</span>
                                                    <span className="text-slate-300">•</span>
                                                    <span className="text-sm text-slate-500">Ref PO: {job.purchase_order?.po_number}</span>
                                                </div>
                                                <p className="text-sm text-slate-500 max-w-2xl truncate">Proyek: {job.purchase_order?.quotation?.inquiry?.request_type}</p>
                                            </div>
                                            <div className="shrink-0 flex gap-2">
                                                <a href={route('delivery-orders.print', job.delivery_order?.id)} target="_blank" rel="noreferrer">
                                                    <Button variant="outline" className="w-full md:w-auto gap-2 border-slate-200 text-slate-700 hover:bg-slate-50">
                                                        <Printer className="w-4 h-4" /> Lihat DO
                                                    </Button>
                                                </a>
                                                {!isKetuaFinance && (
                                                    <Link href={route('finance.invoices.create', job.id)}>
                                                        <Button className="w-full md:w-auto gap-2 bg-primary hover:bg-primary/90 text-white">
                                                            Buat Invoice <ArrowRight className="w-4 h-4" />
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

                    {/* Riwayat Invoices */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <Receipt className="w-5 h-5 text-primary" />
                                Riwayat Invoice Diterbitkan
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {completedInvoices.length === 0 ? (
                                <div className="p-6 text-center text-slate-500 text-sm">
                                    Belum ada Invoice yang diterbitkan.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                                            <tr>
                                                <th className="px-6 py-4 font-semibold">Tujuan (Customer)</th>
                                                <th className="px-6 py-4 font-semibold">No Invoice</th>
                                                <th className="px-6 py-4 font-semibold">No DO (Ref)</th>
                                                <th className="px-6 py-4 font-semibold">Grand Total</th>
                                                <th className="px-6 py-4 font-semibold">Status</th>
                                                <th className="px-6 py-4 font-semibold text-right">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {completedInvoices.map((inv) => (
                                                <tr key={inv.id} className="hover:bg-slate-50/50 transition-colors">
                                                    <td className="px-6 py-4 font-medium text-slate-900 flex items-center gap-2">
                                                        <User className="w-4 h-4 text-slate-400" />
                                                        {inv.job_sheet?.purchase_order?.quotation?.inquiry?.customer?.name}
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-600 font-semibold">
                                                        {inv.invoice_number}
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-500">
                                                        {inv.job_sheet?.delivery_order?.do_number}
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-900 font-bold">
                                                        Rp {Number(inv.grand_total).toLocaleString('id-ID')}
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border gap-1 ${
                                                            inv.status === 'paid' ? 'bg-green-100 text-green-800 border-green-200' : 'bg-yellow-100 text-yellow-800 border-yellow-200'
                                                        }`}>
                                                            {inv.status === 'paid' ? <CheckCircle2 className="w-3 h-3" /> : null}
                                                            {inv.status === 'paid' ? 'Lunas' : 'Belum Lunas'}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        <a href={route('delivery-orders.print', inv.job_sheet?.delivery_order?.id)} target="_blank" rel="noreferrer">
                                                            <Button size="sm" variant="outline" className="gap-2 border-slate-200 text-slate-700 hover:bg-slate-50">
                                                                <Printer className="w-4 h-4" /> Lihat DO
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
