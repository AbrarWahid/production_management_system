import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ReceiptText, ArrowRight, CheckCircle2, User, FileText, Paperclip, Printer } from 'lucide-react';

export default function Index({ pendingInvoices, receipts }) {
    const { auth } = usePage().props;
    const isKetuaFinance = auth.user.role === 'ketua_finance';

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Kuitansi (Receipt)</h2>
            }
        >
            <Head title="Kuitansi - Finance" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Antrean Kuitansi (Invoice yang belum ada kuitansinya) */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <FileText className="w-5 h-5 text-primary" />
                                Menunggu Pembayaran (Belum Ada Kuitansi)
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {pendingInvoices.length === 0 ? (
                                <div className="p-6 text-center text-slate-500 text-sm">
                                    Tidak ada antrean invoice yang butuh kuitansi.
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-100">
                                    {pendingInvoices.map(inv => (
                                        <div key={inv.id} className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                                            <div>
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="font-semibold text-slate-900">{inv.job_sheet?.purchase_order?.quotation?.inquiry?.customer?.name}</span>
                                                    <span className="text-slate-300">•</span>
                                                    <span className="text-sm font-medium text-slate-600">No. Invoice: {inv.invoice_number}</span>
                                                    <span className="text-slate-300">•</span>
                                                    <span className="text-sm text-slate-500">Tagihan: Rp {Number(inv.grand_total).toLocaleString('id-ID')}</span>
                                                    
                                                    {inv.status === 'pending_verification' && (
                                                        <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 uppercase">
                                                            Pengecekan Pembayaran
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-sm text-slate-500">
                                                    Ref DO: {inv.job_sheet?.delivery_order?.do_number} | 
                                                    PO: {inv.job_sheet?.purchase_order?.po_number}
                                                    {inv.payment_method_preference && (
                                                        <span className="ml-2 px-2 py-0.5 bg-slate-100 rounded text-slate-600 font-medium text-xs">
                                                            Opsi Customer: {inv.payment_method_preference}
                                                        </span>
                                                    )}
                                                    {inv.payment_proof_path && (
                                                        <a 
                                                            href={`/storage/${inv.payment_proof_path}`} 
                                                            target="_blank" 
                                                            rel="noreferrer"
                                                            className="ml-2 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 underline"
                                                        >
                                                            <Paperclip className="w-3 h-3" />
                                                            Lihat Bukti Transfer
                                                        </a>
                                                    )}
                                                </p>
                                            </div>
                                            <div className="shrink-0">
                                                {!isKetuaFinance && inv.status === 'pending_verification' ? (
                                                    <Link href={route('finance.receipts.create', inv.id)}>
                                                        <Button className="w-full md:w-auto gap-2 bg-primary hover:bg-primary/90 text-white">
                                                            Buat Kuitansi <ArrowRight className="w-4 h-4" />
                                                        </Button>
                                                    </Link>
                                                ) : (
                                                    !isKetuaFinance && (
                                                        <span className="px-3 py-1.5 rounded-full text-xs font-medium bg-slate-100 text-slate-500 border border-slate-200">
                                                            Menunggu Customer
                                                        </span>
                                                    )
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Riwayat Kuitansi */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
                            <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                <ReceiptText className="w-5 h-5 text-primary" />
                                Riwayat Kuitansi Diterbitkan (Lunas)
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {receipts.length === 0 ? (
                                <div className="p-6 text-center text-slate-500 text-sm">
                                    Belum ada kuitansi yang diterbitkan.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                                            <tr>
                                                <th className="px-6 py-4 font-semibold">Tujuan (Customer)</th>
                                                <th className="px-6 py-4 font-semibold">No Invoice</th>
                                                <th className="px-6 py-4 font-semibold">Tgl Diterbitkan</th>
                                                <th className="px-6 py-4 font-semibold">Nominal Diterima</th>
                                                <th className="px-6 py-4 font-semibold">Metode</th>
                                                <th className="px-6 py-4 font-semibold text-right">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {receipts.map((rec) => (
                                                <tr key={rec.id} className="hover:bg-slate-50/50 transition-colors">
                                                    <td className="px-6 py-4 font-medium text-slate-900 flex items-center gap-2">
                                                        <User className="w-4 h-4 text-slate-400" />
                                                        {rec.received_from}
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-600 font-semibold">
                                                        {rec.invoice?.invoice_number}
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-500">
                                                        {new Date(rec.created_at).toLocaleDateString('id-ID')}
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-900 font-bold">
                                                        Rp {Number(rec.amount).toLocaleString('id-ID')}
                                                    </td>
                                                    <td className="px-6 py-4 text-slate-500">
                                                        {rec.payment_method}
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        <a href={route('receipts.print', rec.id)} target="_blank" rel="noreferrer">
                                                            <Button size="sm" variant="outline" className="gap-2 border-blue-200 text-blue-700 hover:bg-blue-50">
                                                                <Printer className="w-4 h-4" /> Cetak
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
