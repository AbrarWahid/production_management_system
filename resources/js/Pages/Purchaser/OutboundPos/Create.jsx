import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, ArrowRight, Loader2, Factory, Truck } from 'lucide-react';

export default function Create({ jobSheet, vendors }) {
    const { data, setData, post, processing, errors } = useForm({
        vendor_id: '',
        po_number: '',
        amount: ''
    });

    const submit = (e) => {
        e.preventDefault();
        post(route('purchaser.outbound-pos.store', jobSheet.id));
    };

    const inquiry = jobSheet.purchaseOrder?.quotation?.inquiry;

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Terbitkan Outbound PO</h2>
                    <Link href={route('purchaser.outbound-pos.index')}>
                        <Button variant="outline" size="sm" className="gap-2">
                            <ArrowLeft className="w-4 h-4" />
                            Batal
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title="Terbitkan PO Vendor" />

            <div className="py-8">
                <div className="max-w-3xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {/* Ringkasan Job Sheet Outhouse */}
                    <Card className="border-none shadow-sm bg-purple-900 text-white">
                        <CardContent className="p-6">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div>
                                    <p className="text-purple-300 text-sm font-medium mb-1">REFERENSI JOB SHEET (OUTHOUSE)</p>
                                    <h3 className="text-xl font-semibold mb-1">JS: {jobSheet.job_sheet_number}</h3>
                                    <p className="text-purple-200 text-sm">
                                        Proyek: {inquiry?.request_type} | Klien: {inquiry?.customer?.name}
                                    </p>
                                </div>
                                <div className="shrink-0 text-right">
                                    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-purple-500/30 text-purple-200 border border-purple-500/50">
                                        MENUNGGU VENDOR
                                    </span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Form Input PO Keluar */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-6">
                            <CardTitle className="text-xl text-slate-900 flex items-center gap-2">
                                <Truck className="w-5 h-5 text-purple-600" />
                                Detail Purchase Order (Ke Pihak ke-3)
                            </CardTitle>
                            <CardDescription>
                                Pilih vendor yang akan mengeksekusi pesanan ini dan masukkan Nomor Surat Outbound PO resmi dari institusi Anda.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-8">
                            <form onSubmit={submit} className="space-y-6">
                                
                                <div className="space-y-3">
                                    <Label htmlFor="vendor_id" className="text-sm font-semibold text-slate-700">Pilih Vendor / Subkontraktor <span className="text-red-500">*</span></Label>
                                    <div className="relative">
                                        <select
                                            id="vendor_id"
                                            className="w-full h-12 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                                            value={data.vendor_id}
                                            onChange={(e) => setData('vendor_id', e.target.value)}
                                            required
                                        >
                                            <option value="" disabled>-- Pilih Vendor --</option>
                                            {vendors.map(vendor => (
                                                <option key={vendor.id} value={vendor.id}>
                                                    {vendor.name}
                                                </option>
                                            ))}
                                        </select>
                                        <Factory className="absolute right-3 top-3.5 w-5 h-5 text-slate-400 pointer-events-none" />
                                    </div>
                                    {errors.vendor_id && <p className="text-sm text-red-500 font-medium">{errors.vendor_id}</p>}
                                </div>

                                <div className="space-y-3">
                                    <Label htmlFor="po_number" className="text-sm font-semibold text-slate-700">Nomor Seri Outbound PO <span className="text-red-500">*</span></Label>
                                    <Input
                                        id="po_number"
                                        type="text"
                                        className="h-12 text-lg font-medium"
                                        placeholder="Contoh: PO-OUT/2026/001"
                                        value={data.po_number}
                                        onChange={(e) => setData('po_number', e.target.value)}
                                        required
                                    />
                                    {errors.po_number && <p className="text-sm text-red-500 font-medium">{errors.po_number}</p>}
                                </div>

                                <div className="space-y-3">
                                    <Label htmlFor="amount" className="text-sm font-semibold text-slate-700">Total Nilai Tagihan Vendor (Rp) <span className="text-red-500">*</span></Label>
                                    <Input
                                        id="amount"
                                        type="number"
                                        min="0"
                                        step="1"
                                        className="h-12 text-lg font-medium"
                                        placeholder="Contoh: 15000000"
                                        value={data.amount}
                                        onChange={(e) => setData('amount', e.target.value)}
                                        required
                                    />
                                    <p className="text-xs text-slate-500">Nilai ini akan diteruskan ke bagian Finance untuk pelunasan ke Vendor.</p>
                                    {errors.amount && <p className="text-sm text-red-500 font-medium">{errors.amount}</p>}
                                </div>

                                <div className="pt-6 border-t border-slate-100 flex justify-end">
                                    <Button type="submit" disabled={processing} className="min-w-[160px] gap-2 h-11 text-base bg-purple-600 hover:bg-purple-700">
                                        {processing ? (
                                            <>
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                Memproses...
                                            </>
                                        ) : (
                                            <>
                                                Kirim ke Vendor <ArrowRight className="w-5 h-5" />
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
