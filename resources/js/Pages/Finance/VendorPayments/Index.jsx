import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm, usePage } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Truck, CheckCircle2, Factory, Loader2, Search } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useState } from 'react';

export default function Index({ vendorPayments }) {
    const { auth } = usePage().props;
    const isKetuaFinance = auth.user.role === 'ketua_finance';
    const { patch, processing } = useForm();
    const [searchQuery, setSearchQuery] = useState('');

    const filteredPayments = vendorPayments.filter(payment => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (payment.vendor?.name || '').toLowerCase().includes(q) ||
               (payment.po_number || '').toLowerCase().includes(q) ||
               (payment.job_sheet?.job_sheet_number || '').toLowerCase().includes(q);
    });

    const handlePay = (id) => {
        if (confirm('Tandai tagihan vendor ini sebagai lunas?')) {
            patch(route('finance.vendor-payments.pay', id));
        }
    };

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-foreground leading-tight">Pembayaran Vendor (Outhouse)</h2>
            }
        >
            <Head title="Pembayaran Vendor" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    <div className="mb-6 bg-primary text-primary-foreground rounded-xl p-6 shadow-lg">
                        <h3 className="text-xl font-bold flex items-center gap-2 mb-1">
                            <Factory className="w-6 h-6 opacity-80" /> Tagihan Subkontraktor
                        </h3>
                        <p className="text-primary-foreground/80 text-sm">
                            Kelola pembayaran ke pihak ketiga (Vendor). Hanya tagihan untuk barang yang sudah diterima (Received) oleh logistik yang muncul di sini.
                        </p>
                    </div>

                    <div className="space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <h3 className="font-semibold text-lg text-slate-900 flex items-center gap-2">
                                <Truck className="w-5 h-5 text-primary" />
                                Daftar Tagihan Aktif
                            </h3>
                            <div className="relative w-full sm:w-64">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                                <Input 
                                    type="search" 
                                    placeholder="Cari Vendor/PO..." 
                                    className="pl-9 bg-white" 
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                        </div>

                        {vendorPayments.length === 0 ? (
                            <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                <Factory className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                <p className="text-slate-500 font-medium text-base">Belum ada tagihan pembayaran vendor.</p>
                            </div>
                        ) : filteredPayments.length === 0 ? (
                            <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                <p className="text-slate-500 font-medium text-base">Tidak ditemukan tagihan vendor untuk pencarian tersebut.</p>
                            </div>
                        ) : (
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                                <div className="overflow-x-auto">
                                    <Table className="w-full caption-bottom text-sm min-w-3xl">
                                        <TableHeader className="bg-slate-50/50">
                                            <TableRow>
                                                <TableHead className="font-semibold text-slate-600">Vendor</TableHead>
                                                <TableHead className="font-semibold text-slate-600">No. PO Keluar</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Terkait Job Sheet</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Nilai Tagihan</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Status Pembayaran</TableHead>
                                                <TableHead className="font-semibold text-slate-600 text-right">Aksi</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredPayments.map((payment) => (
                                                <TableRow key={payment.id}>
                                                    <TableCell className="font-bold text-primary">
                                                        {payment.vendor?.name}
                                                    </TableCell>
                                                    <TableCell className="text-slate-600 font-medium">
                                                        {payment.po_number}
                                                    </TableCell>
                                                    <TableCell className="text-slate-500">
                                                        {payment.job_sheet?.job_sheet_number}
                                                    </TableCell>
                                                    <TableCell className="text-slate-900 font-bold">
                                                        Rp {Number(payment.amount).toLocaleString('id-ID')}
                                                    </TableCell>
                                                    <TableCell>
                                                        {payment.payment_status === 'paid' ? (
                                                            <Badge className="bg-teal-400/10 text-teal-500 hover:bg-teal-400/20 border-transparent shadow-none font-medium">
                                                                Lunas
                                                            </Badge>
                                                        ) : (
                                                            <Badge className="bg-orange-400/10 text-orange-500 hover:bg-orange-400/20 border-transparent shadow-none font-medium">
                                                                Belum Dibayar
                                                            </Badge>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-right flex items-center justify-end gap-3 h-[60px]">
                                                        {payment.payment_status === 'unpaid' ? (
                                                            !isKetuaFinance ? (
                                                                <>
                                                                    {processing ? (
                                                                        <Loader2 className="w-5 h-5 text-slate-400 animate-spin" />
                                                                    ) : (
                                                                        <CheckCircle2 
                                                                            className="w-5 h-5 cursor-pointer text-slate-400 hover:text-emerald-600 transition-colors inline-block" 
                                                                            title="Tandai Lunas"
                                                                            onClick={() => handlePay(payment.id)}
                                                                        />
                                                                    )}
                                                                </>
                                                            ) : (
                                                                <span className="text-sm text-orange-500 italic">Menunggu</span>
                                                            )
                                                        ) : (
                                                            <span className="text-sm text-slate-400 italic flex items-center justify-end gap-1">
                                                                <CheckCircle2 className="w-4 h-4 text-teal-500" /> Selesai
                                                            </span>
                                                        )}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
