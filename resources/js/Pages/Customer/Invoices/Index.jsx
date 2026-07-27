import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head } from '@inertiajs/react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { History, Banknote, Clock, CheckCircle2 } from 'lucide-react';

export default function Index({ invoices }) {
    const formatCurrency = (amount) => {
        return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' }).format(amount);
    };

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Riwayat Tagihan</h2>
            }
        >
            <Head title="Riwayat Tagihan - Customer" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <History className="w-5 h-5 text-blue-600" />
                                Daftar Invoice Anda
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {invoices.length === 0 ? (
                                <div className="p-8 text-center text-slate-500">
                                    Belum ada tagihan yang diterbitkan untuk pesanan Anda.
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-100">
                                    {invoices.map(inv => (
                                        <div key={inv.id} className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50 transition-colors">
                                            <div>
                                                <div className="flex items-center gap-2 mb-2">
                                                    <span className="font-bold text-lg text-slate-900 flex items-center gap-2">
                                                        <Banknote className="w-5 h-5 text-slate-400" />
                                                        {inv.invoice_number}
                                                    </span>
                                                    {inv.status === 'paid' ? (
                                                        <span className="text-xs px-2.5 py-1 rounded-full font-medium bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                                                            <CheckCircle2 className="w-3.5 h-3.5" /> LUNAS
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs px-2.5 py-1 rounded-full font-medium bg-amber-100 text-amber-700 border border-amber-200 flex items-center gap-1">
                                                            <Clock className="w-3.5 h-3.5" /> MENUNGGU PEMBAYARAN
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-sm text-slate-600 space-y-1">
                                                    <p>Referensi JS: <span className="font-medium text-slate-900">{inv.jobSheet?.job_sheet_number}</span></p>
                                                    <p>Jatuh Tempo: <span className="font-medium">{inv.due_date}</span></p>
                                                </div>
                                            </div>
                                            <div className="shrink-0 text-right">
                                                <p className="text-sm text-slate-500 mb-1">Total Tagihan</p>
                                                <p className="text-2xl font-bold text-slate-900">{formatCurrency(inv.amount)}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
