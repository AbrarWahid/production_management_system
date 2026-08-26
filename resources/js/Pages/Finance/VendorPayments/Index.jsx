import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm, usePage } from '@inertiajs/react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Truck, CheckCircle2, Factory, Loader2 } from 'lucide-react';

export default function Index({ vendorPayments }) {
    const { auth } = usePage().props;
    const isKetuaFinance = auth.user.role === 'ketua_finance';
    const { patch, processing } = useForm();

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

                    <Card className="border-border shadow-sm bg-card text-card-foreground">
                        <CardHeader className="bg-muted/30 border-b border-border pb-4">
                            <CardTitle className="text-lg flex items-center gap-2">
                                <Truck className="w-5 h-5 text-primary" />
                                Daftar Tagihan Aktif
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {vendorPayments.length === 0 ? (
                                <div className="p-12 text-center flex flex-col items-center">
                                    <div className="w-16 h-16 bg-muted flex items-center justify-center rounded-full mb-4">
                                        <CheckCircle2 className="w-8 h-8 text-muted-foreground" />
                                    </div>
                                    <h3 className="text-lg font-semibold mb-2">Belum ada tagihan</h3>
                                    <p className="text-muted-foreground text-sm max-w-sm">
                                        Semua pesanan vendor telah dibayar, atau belum ada pesanan Outhouse yang selesai.
                                    </p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                        <thead className="text-xs text-muted-foreground uppercase bg-muted/50 border-b border-border">
                                            <tr>
                                                <th className="px-6 py-4 font-semibold">Vendor</th>
                                                <th className="px-6 py-4 font-semibold">No. PO Keluar</th>
                                                <th className="px-6 py-4 font-semibold">Terkait Job Sheet</th>
                                                <th className="px-6 py-4 font-semibold">Nilai Tagihan</th>
                                                <th className="px-6 py-4 font-semibold">Status Pembayaran</th>
                                                <th className="px-6 py-4 font-semibold text-right">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border">
                                            {vendorPayments.map((payment) => (
                                                <tr key={payment.id} className="hover:bg-muted/20 transition-colors">
                                                    <td className="px-6 py-4 font-bold text-primary">
                                                        {payment.vendor?.name}
                                                    </td>
                                                    <td className="px-6 py-4 font-medium">
                                                        {payment.po_number}
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded">
                                                            {payment.job_sheet?.job_sheet_number}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 font-bold text-lg">
                                                        Rp {Number(payment.amount).toLocaleString('id-ID')}
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        {payment.payment_status === 'paid' ? (
                                                            <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 hover:bg-emerald-200">
                                                                Lunas
                                                            </Badge>
                                                        ) : (
                                                            <Badge variant="outline" className="text-amber-600 border-amber-200 bg-amber-50">
                                                                Belum Dibayar
                                                            </Badge>
                                                        )}
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        {payment.payment_status === 'unpaid' ? (
                                                            !isKetuaFinance ? (
                                                                <Button 
                                                                    size="sm" 
                                                                    onClick={() => handlePay(payment.id)}
                                                                    disabled={processing}
                                                                    className="gap-2"
                                                                >
                                                                    Tandai Lunas
                                                                </Button>
                                                            ) : (
                                                                <span className="text-sm text-amber-600 italic">Menunggu Pembayaran</span>
                                                            )
                                                        ) : (
                                                            <span className="text-sm text-muted-foreground italic flex items-center justify-end gap-1">
                                                                <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Selesai
                                                            </span>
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
