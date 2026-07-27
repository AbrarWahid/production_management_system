import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, ArrowRight, Loader2, Banknote, Calendar } from 'lucide-react';

export default function Create({ jobSheet, suggestedAmount }) {
    const { data, setData, post, processing, errors } = useForm({
        invoice_number: '',
        amount: suggestedAmount || 0,
        due_date: ''
    });

    const submit = (e) => {
        e.preventDefault();
        post(route('finance.invoices.store', jobSheet.id));
    };

    const formatCurrency = (amount) => {
        return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' }).format(amount);
    };

    const inquiry = jobSheet.purchaseOrder?.quotation?.inquiry;

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Terbitkan Invoice & DO</h2>
                    <Link href={route('finance.invoices.index')}>
                        <Button variant="outline" size="sm" className="gap-2">
                            <ArrowLeft className="w-4 h-4" />
                            Batal
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title="Terbitkan Invoice" />

            <div className="py-8">
                <div className="max-w-3xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {/* Ringkasan Job Sheet Selesai */}
                    <Card className="border-none shadow-sm bg-blue-900 text-white">
                        <CardContent className="p-6">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div>
                                    <p className="text-blue-300 text-sm font-medium mb-1">REFERENSI PRODUKSI SELESAI</p>
                                    <h3 className="text-xl font-semibold mb-1">JS: {jobSheet.job_sheet_number}</h3>
                                    <p className="text-blue-200 text-sm">
                                        Klien: <span className="font-bold">{inquiry?.customer?.name}</span> | Eksekusi: {jobSheet.execution_type.toUpperCase()}
                                    </p>
                                </div>
                                <div className="shrink-0 text-right">
                                    <p className="text-blue-300 text-sm font-medium mb-1">Total Kesepakatan (PO)</p>
                                    <p className="text-2xl font-bold text-emerald-400">{formatCurrency(suggestedAmount)}</p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Form Input Invoice */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-6">
                            <CardTitle className="text-xl text-slate-900 flex items-center gap-2">
                                <Banknote className="w-5 h-5 text-blue-600" />
                                Detail Penagihan
                            </CardTitle>
                            <CardDescription>
                                Masukkan rincian Invoice yang akan diterbitkan ke pelanggan. Nominal default ditarik otomatis dari PO.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-8">
                            <form onSubmit={submit} className="space-y-6">
                                
                                <div className="space-y-3">
                                    <Label htmlFor="invoice_number" className="text-sm font-semibold text-slate-700">Nomor Invoice <span className="text-red-500">*</span></Label>
                                    <Input
                                        id="invoice_number"
                                        type="text"
                                        className="h-12 text-lg font-medium"
                                        placeholder="Contoh: INV/2026/08/001"
                                        value={data.invoice_number}
                                        onChange={(e) => setData('invoice_number', e.target.value)}
                                        required
                                    />
                                    {errors.invoice_number && <p className="text-sm text-red-500 font-medium">{errors.invoice_number}</p>}
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-3">
                                        <Label htmlFor="amount" className="text-sm font-semibold text-slate-700">Nominal Tagihan (Rp) <span className="text-red-500">*</span></Label>
                                        <Input
                                            id="amount"
                                            type="number"
                                            className="h-12"
                                            value={data.amount}
                                            onChange={(e) => setData('amount', e.target.value)}
                                            required
                                            min="0"
                                        />
                                        {errors.amount && <p className="text-sm text-red-500 font-medium">{errors.amount}</p>}
                                    </div>

                                    <div className="space-y-3">
                                        <Label htmlFor="due_date" className="text-sm font-semibold text-slate-700">Jatuh Tempo <span className="text-red-500">*</span></Label>
                                        <div className="relative">
                                            <Input
                                                id="due_date"
                                                type="date"
                                                className="h-12 pl-10"
                                                value={data.due_date}
                                                onChange={(e) => setData('due_date', e.target.value)}
                                                required
                                            />
                                            <Calendar className="absolute left-3 top-3.5 w-5 h-5 text-slate-400 pointer-events-none" />
                                        </div>
                                        {errors.due_date && <p className="text-sm text-red-500 font-medium">{errors.due_date}</p>}
                                    </div>
                                </div>

                                <div className="pt-6 border-t border-slate-100 flex justify-end">
                                    <Button type="submit" disabled={processing} className="min-w-[160px] gap-2 h-11 text-base bg-blue-600 hover:bg-blue-700">
                                        {processing ? (
                                            <>
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                Memproses...
                                            </>
                                        ) : (
                                            <>
                                                Kirim Tagihan <ArrowRight className="w-5 h-5" />
                                            </>
                                        )}
                                    </Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
