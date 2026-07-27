import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, router } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Banknote, FileSignature, CheckCircle2, AlertCircle, Clock } from 'lucide-react';

export default function Index({ readyToInvoice, unpaidInvoices, paidInvoices }) {
    const markAsPaid = (id) => {
        router.patch(route('finance.invoices.pay', id), {}, {
            preserveScroll: true
        });
    };

    const formatCurrency = (amount) => {
        return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' }).format(amount);
    };

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Dashboard Keuangan (Finance)</h2>
            }
        >
            <Head title="Manajemen Keuangan - Finance" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Antrean Invoicing */}
                    <Card className="border-none shadow-sm border-l-4 border-l-blue-500">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <FileSignature className="w-5 h-5 text-blue-600" />
                                Antrean Penerbitan Invoice (Dari Produksi Selesai)
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {readyToInvoice.length === 0 ? (
                                <div className="p-8 text-center text-slate-500 text-sm">
                                    Belum ada pesanan yang siap ditagih.
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-100">
                                    {readyToInvoice.map(js => (
                                        <div key={js.id} className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                                            <div>
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="font-semibold text-slate-900 text-lg">JS: {js.job_sheet_number}</span>
                                                    <span className="text-slate-300">•</span>
                                                    <span className="text-sm font-medium text-slate-600">{js.purchaseOrder?.quotation?.inquiry?.customer?.name}</span>
                                                    <span className="text-xs px-2 py-0.5 rounded-full border bg-blue-50 text-blue-700 border-blue-200">
                                                        SIAP DITAGIH
                                                    </span>
                                                </div>
                                                <div className="text-sm text-slate-500">
                                                    Nilai PO: <span className="font-semibold text-slate-700">{formatCurrency(js.purchaseOrder?.quotation?.grand_total)}</span>
                                                </div>
                                            </div>
                                            <div className="shrink-0">
                                                <Link href={route('finance.invoices.create', js.id)}>
                                                    <Button className="w-full md:w-auto gap-2 bg-blue-600 hover:bg-blue-700">
                                                        Terbitkan Invoice <Banknote className="w-4 h-4" />
                                                    </Button>
                                                </Link>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        {/* Tagihan Belum Lunas */}
                        <Card className="border-none shadow-sm">
                            <CardHeader className="bg-amber-50/50 border-b border-amber-100 pb-4">
                                <CardTitle className="text-lg text-amber-900 flex items-center gap-2">
                                    <Clock className="w-5 h-5 text-amber-600" />
                                    Piutang Belum Lunas (Unpaid)
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-0">
                                {unpaidInvoices.length === 0 ? (
                                    <div className="p-6 text-center text-slate-500 text-sm">
                                        Tidak ada piutang berjalan.
                                    </div>
                                ) : (
                                    <div className="divide-y divide-slate-100">
                                        {unpaidInvoices.map((inv) => (
                                            <div key={inv.id} className="p-5 hover:bg-slate-50/50">
                                                <div className="flex justify-between items-start mb-2">
                                                    <div>
                                                        <p className="font-bold text-slate-900 text-lg">{inv.invoice_number}</p>
                                                        <p className="text-sm text-slate-600">{inv.jobSheet?.purchaseOrder?.quotation?.inquiry?.customer?.name}</p>
                                                    </div>
                                                    <span className="bg-amber-100 text-amber-800 text-xs px-2 py-1 rounded font-medium border border-amber-200">
                                                        UNPAID
                                                    </span>
                                                </div>
                                                <div className="mb-4">
                                                    <p className="text-sm text-slate-500">Jatuh Tempo: {inv.due_date}</p>
                                                    <p className="text-xl font-bold text-amber-700 mt-1">{formatCurrency(inv.amount)}</p>
                                                </div>
                                                <Button 
                                                    size="sm" 
                                                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
                                                    onClick={() => markAsPaid(inv.id)}
                                                >
                                                    <CheckCircle2 className="w-4 h-4" /> Konfirmasi Pelunasan
                                                </Button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Tagihan Sudah Lunas */}
                        <Card className="border-none shadow-sm">
                            <CardHeader className="bg-emerald-50/50 border-b border-emerald-100 pb-4">
                                <CardTitle className="text-lg text-emerald-900 flex items-center gap-2">
                                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                                    Riwayat Lunas (Paid)
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-0">
                                {paidInvoices.length === 0 ? (
                                    <div className="p-6 text-center text-slate-500 text-sm">
                                        Belum ada riwayat pelunasan.
                                    </div>
                                ) : (
                                    <div className="divide-y divide-slate-100">
                                        {paidInvoices.map((inv) => (
                                            <div key={inv.id} className="p-5 bg-emerald-50/10">
                                                <div className="flex justify-between items-center mb-2">
                                                    <p className="font-bold text-slate-700">{inv.invoice_number}</p>
                                                    <span className="bg-emerald-100 text-emerald-800 text-xs px-2 py-1 rounded font-medium border border-emerald-200">
                                                        PAID
                                                    </span>
                                                </div>
                                                <p className="text-sm text-slate-600 mb-1">{inv.jobSheet?.purchaseOrder?.quotation?.inquiry?.customer?.name}</p>
                                                <p className="text-lg font-bold text-emerald-700">{formatCurrency(inv.amount)}</p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>

                </div>
            </div>
        </AuthenticatedLayout>
    );
}
