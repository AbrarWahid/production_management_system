import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { FieldLabel } from '@/components/ui/field';
import { ArrowLeft, Loader2, Receipt, Calculator, Save, FileText, Banknote, MapPin, CalendarDays, ClipboardList, Calendar as CalendarIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useState, useEffect } from 'react';

export default function Create({ jobSheet, generatedInvoiceNumber }) {
    const customer = jobSheet.purchase_order?.quotation?.inquiry?.customer;
    const customerName = customer?.name || '-';
    const customerPhone = customer?.phone || '-';
    const poNumber = jobSheet.purchase_order?.po_number || '-';
    const doNumber = jobSheet.delivery_order?.do_number || '-';
    const paymentTerms = jobSheet.purchase_order?.quotation?.payment_terms || '-';
    
    // Automatically pull products from Quotation
    const initialProducts = jobSheet.purchase_order?.quotation?.products || [];
    const initialSubTotal = initialProducts.reduce((acc, curr) => acc + (Number(curr.total_price) || 0), 0);

    // Extract DP percentage from payment_terms (e.g., "DP 50%", "DP50%", "Uang Muka 30%", "50%")
    const extractDpPercentage = (termsText) => {
        if (!termsText || termsText === '-') return 0;
        const dpMatch = String(termsText).match(/(?:dp|down\s*payment|uang\s*muka)\s*[:=-]?\s*(\d+(?:[.,]\d+)?)\s*%?/i);
        if (dpMatch) {
            const pct = parseFloat(dpMatch[1].replace(',', '.'));
            return pct > 0 && pct < 100 ? pct : 0;
        }
        const pctMatch = String(termsText).match(/(\d+(?:[.,]\d+)?)\s*%/);
        if (pctMatch) {
            const pct = parseFloat(pctMatch[1].replace(',', '.'));
            return pct > 0 && pct < 100 ? pct : 0;
        }
        return 0;
    };

    const dpPercentage = extractDpPercentage(paymentTerms);
    const initialDownPayment = dpPercentage > 0 ? Math.round(initialSubTotal * (dpPercentage / 100)) : 0;
    
    const today = new Date().toISOString().split('T')[0];
    const inquiry = jobSheet.purchase_order?.quotation?.inquiry;
    const defaultInvoiceDate = jobSheet.delivery_order?.delivery_date
        || inquiry?.target_delivery
        || inquiry?.details?.target_delivery
        || inquiry?.details?.tanggal_pelaksanaan
        || jobSheet.delivery_date
        || today;

    const { data, setData, post, processing, errors } = useForm({
        address: customer?.address || '',
        invoice_number: generatedInvoiceNumber || '',
        up: '',
        date: defaultInvoiceDate,
        products: initialProducts,
        sub_total: initialSubTotal,
        down_payment: initialDownPayment,
        discount: 0,
        dpp: 0,
        tax_ppn: 0,
        shipping_cost: 0,
        grand_total: 0,
        remarks: jobSheet.purchase_order?.quotation?.notes || ''
    });

    // Kalkulasi Real-time
    useEffect(() => {
        // Sub Total dari total_price tiap produk
        const subTotal = data.products.reduce((acc, curr) => acc + (Number(curr.total_price) || 0), 0);
        
        // DP & Diskon & Ongkir dari input
        const dp = Number(data.down_payment) || 0;
        const diskon = Number(data.discount) || 0;
        const ongkir = Number(data.shipping_cost) || 0;

        // DPP = (Sub Total - Uang Muka) * 11/12
        const calculatedDpp = (subTotal - dp) * (11 / 12);
        const dpp = calculatedDpp > 0 ? calculatedDpp : 0; // hindari minus

        // PPN = DPP * 12%
        const ppn = dpp * 0.12;

        // Grand Total = sub total - uang muka + diskon + ppn + ongkir (Sesuai rumus pengguna)
        const grandTotal = subTotal - dp + diskon + ppn + ongkir;

        setData(prevData => ({
            ...prevData,
            sub_total: subTotal,
            dpp: parseFloat(dpp.toFixed(2)),
            tax_ppn: parseFloat(ppn.toFixed(2)),
            grand_total: parseFloat(grandTotal.toFixed(2))
        }));

    }, [data.products, data.down_payment, data.discount, data.shipping_cost]);

    const [isConfirming, setIsConfirming] = useState(false);

    const submit = (e) => {
        if (e) e.preventDefault();
        post(route('finance.invoices.store', jobSheet.id), {
            onFinish: () => setIsConfirming(false)
        });
    };

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Terbitkan Invoice</h2>
                    <Link href={route('finance.invoices.index')}>
                        <Button variant="outline" size="sm" className="gap-2">
                            <ArrowLeft className="w-4 h-4" />
                            Kembali
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title="Buat Invoice" />

            <div className="py-8">
                <div className="max-w-6xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Header Referensi Invoice (Premium Light Card) */}
                    <div className="bg-white rounded-3xl p-8 sm:p-10 relative overflow-hidden border border-slate-200 shadow-sm">
                        <div className="absolute top-0 right-0 p-8 opacity-5 text-slate-900 pointer-events-none">
                            <Receipt className="w-64 h-64" />
                        </div>
                        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div>
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600 mb-4 shadow-sm">
                                    <span className="w-2 h-2 rounded-full bg-primary animate-pulse shadow-sm shadow-primary/50"></span>
                                    Pembuatan Penagihan
                                </div>
                                <h3 className="text-4xl font-extrabold mb-3 tracking-tight text-slate-900">{data.invoice_number}</h3>
                                <p className="text-slate-500 text-base font-medium max-w-xl">Customer: <span className="text-slate-900">{customerName}</span> &nbsp;&bull;&nbsp; SPK: <span className="text-slate-900">{jobSheet.job_sheet_number}</span></p>
                            </div>
                            <div className="shrink-0 text-left md:text-right border-t md:border-t-0 md:border-l border-slate-200 pt-4 md:pt-0 md:pl-8 flex flex-col gap-3">
                                <div>
                                    <p className="text-slate-500 text-xs font-semibold tracking-wider uppercase mb-1">Ref PO Customer</p>
                                    <span className="inline-flex items-center px-4 py-1.5 rounded-xl text-sm font-bold shadow-sm bg-primary/10 text-primary border border-primary/20">
                                        {poNumber}
                                    </span>
                                </div>
                                <div>
                                    <p className="text-slate-500 text-xs font-semibold tracking-wider uppercase mb-1">Ref DO Logistik</p>
                                    <span className="inline-flex items-center px-4 py-1.5 rounded-xl text-sm font-bold shadow-sm bg-primary/10 text-primary border border-primary/20">
                                        {doNumber}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <form onSubmit={submit} className="space-y-8">
                        
                        {/* Informasi Dokumen & Customer */}
                        <Card className="border-none shadow-sm rounded-2xl overflow-hidden">
                            <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-5">
                                <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                    <MapPin className="w-5 h-5 text-primary" />
                                    Informasi Penagihan & Dokumen
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-8">
                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
                                    <div className="lg:col-span-12 space-y-8">
                                        
                                        {/* Tanggal Invoice */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Tanggal Invoice <span className="text-red-500">*</span></FieldLabel>
                                                <p className="text-sm text-slate-500">Tanggal penagihan resmi yang akan tertera pada dokumen.</p>
                                            </div>
                                            <div className="lg:col-span-8">
                                                <div className="relative">
                                                    <Popover>
                                                        <PopoverTrigger asChild>
                                                            <Button
                                                                variant={"outline"}
                                                                className={cn(
                                                                    "w-full text-base rounded-xl border-slate-200 justify-start text-left font-normal bg-white hover:bg-slate-50 h-12 shadow-sm",
                                                                    !data.date && "text-muted-foreground"
                                                                )}
                                                            >
                                                                <CalendarIcon className="mr-2 h-5 w-5 text-slate-400" />
                                                                {data.date ? format(new Date(data.date), "PPP") : <span>Pilih Tanggal</span>}
                                                            </Button>
                                                        </PopoverTrigger>
                                                        <PopoverContent className="w-auto p-0 rounded-xl" align="start">
                                                            <Calendar
                                                                mode="single"
                                                                selected={data.date ? new Date(data.date) : undefined}
                                                                onSelect={(date) => setData('date', date ? format(date, 'yyyy-MM-dd') : '')}
                                                                initialFocus
                                                            />
                                                        </PopoverContent>
                                                    </Popover>
                                                </div>
                                                {errors.date && <p className="text-sm text-red-500 font-medium mt-2">{errors.date}</p>}
                                            </div>
                                        </div>
                                        
                                        <div className="border-t border-slate-100" />
                                        
                                        {/* Alamat Penagihan */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Alamat Penagihan <span className="text-red-500">*</span></FieldLabel>
                                                <p className="text-sm text-slate-500">Alamat tujuan untuk penagihan. Secara default mengikuti alamat Customer.</p>
                                            </div>
                                            <div className="lg:col-span-8">
                                                <Textarea
                                                    value={data.address}
                                                    onChange={e => setData('address', e.target.value)}
                                                    placeholder="Alamat lengkap customer..."
                                                    className="w-full text-base rounded-xl border-slate-200 focus:ring-primary focus:border-primary bg-white px-4 py-3 shadow-sm min-h-[100px]"
                                                />
                                                {errors.address && <p className="text-sm text-red-500 font-medium mt-2">{errors.address}</p>}
                                            </div>
                                        </div>

                                        <div className="border-t border-slate-100" />

                                        {/* UP (Untuk Perhatian) */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Untuk Perhatian (UP)</FieldLabel>
                                                <p className="text-sm text-slate-500">Ditujukan kepada divisi/orang tertentu di pihak customer.</p>
                                            </div>
                                            <div className="lg:col-span-8">
                                                <Input
                                                    value={data.up}
                                                    onChange={e => setData('up', e.target.value)}
                                                    placeholder="Contoh: Bapak/Ibu Direktur Keuangan, Divisi Finance"
                                                    className="w-full text-base rounded-xl border-slate-200 focus:ring-primary focus:border-primary bg-white h-12 px-4 shadow-sm"
                                                />
                                                {errors.up && <p className="text-sm text-red-500 font-medium mt-2">{errors.up}</p>}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Rincian Produk */}
                        <Card className="border-none shadow-sm rounded-2xl overflow-hidden">
                            <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-5">
                                <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                    <ClipboardList className="w-5 h-5 text-primary" />
                                    Rincian Produk (Dari Quotation)
                                </CardTitle>
                                <CardDescription>Data produk ditarik secara otomatis dari penawaran dan tidak dapat diubah di sini.</CardDescription>
                            </CardHeader>
                            <CardContent className="p-0">
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left whitespace-nowrap">
                                        <thead className="text-xs text-slate-500 bg-slate-50/80 uppercase border-b border-slate-100">
                                            <tr>
                                                <th className="px-6 py-4 font-semibold tracking-wider w-16">No</th>
                                                <th className="px-6 py-4 font-semibold tracking-wider">Nama Produk/Layanan</th>
                                                <th className="px-6 py-4 font-semibold tracking-wider text-right w-32">Qty</th>
                                                <th className="px-6 py-4 font-semibold tracking-wider text-right w-48">Harga Satuan (Rp)</th>
                                                <th className="px-6 py-4 font-semibold tracking-wider text-right w-48">Total (Rp)</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {data.products.map((product, index) => (
                                                <tr key={index} className="group hover:bg-slate-50/30 transition-colors">
                                                    <td className="px-6 py-4 text-slate-500">{index + 1}</td>
                                                    <td className="px-6 py-4 font-semibold text-slate-900">{product.name}</td>
                                                    <td className="px-6 py-4 text-right font-medium">{product.quantity}</td>
                                                    <td className="px-6 py-4 text-right text-slate-600">Rp {Number(product.unit_price).toLocaleString('id-ID')}</td>
                                                    <td className="px-6 py-4 text-right font-bold text-slate-900">
                                                        Rp {Number(product.total_price).toLocaleString('id-ID')}
                                                    </td>
                                                </tr>
                                            ))}
                                            {data.products.length === 0 && (
                                                <tr>
                                                    <td colSpan="5" className="px-6 py-8 text-center text-slate-500">
                                                        Tidak ada produk di dalam Quotation.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Kalkulasi & Keterangan */}
                        <Card className="border-none shadow-sm rounded-2xl overflow-hidden">
                            <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-5">
                                <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                    <Calculator className="w-5 h-5 text-primary" />
                                    Kalkulasi Penagihan
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-8">
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
                                    
                                    <div className="space-y-8">
                                        <div className="space-y-4">
                                            <div className="space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Term of Payment</FieldLabel>
                                            </div>
                                            <Textarea
                                                value={paymentTerms}
                                                className="w-full text-base rounded-xl border-slate-200 bg-slate-50 px-4 py-3 shadow-none min-h-[80px]"
                                                readOnly
                                            />
                                        </div>
                                        <div className="space-y-4">
                                            <div className="space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Remarks (Keterangan Tambahan)</FieldLabel>
                                            </div>
                                            <Textarea
                                                value={data.remarks}
                                                onChange={e => setData('remarks', e.target.value)}
                                                placeholder="Catatan tambahan (Bisa dari PO)..."
                                                className="w-full text-base rounded-xl border-slate-200 focus:ring-primary focus:border-primary bg-white px-4 py-3 shadow-sm min-h-[100px]"
                                            />
                                            {errors.remarks && <p className="text-sm text-red-500 font-medium mt-2">{errors.remarks}</p>}
                                        </div>
                                    </div>

                                    <div className="bg-slate-50 p-8 rounded-2xl border border-slate-200 space-y-6">
                                        <div className="flex items-center justify-between text-base">
                                            <span className="text-slate-500 font-semibold">Sub Total</span>
                                            <span className="font-bold text-slate-900">Rp {Number(data.sub_total).toLocaleString('id-ID')}</span>
                                        </div>
                                        
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <div className="flex items-center gap-2">
                                                <span className="text-slate-500 font-semibold">Uang Muka / DP</span>
                                                {dpPercentage > 0 && (
                                                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                                                        Otomatis {dpPercentage}%
                                                    </span>
                                                )}
                                            </div>
                                            <div className="relative w-full sm:w-48">
                                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                                    <span className="text-slate-400 font-medium">Rp</span>
                                                </div>
                                                <Input
                                                    type="number"
                                                    value={data.down_payment}
                                                    onChange={e => setData('down_payment', e.target.value)}
                                                    className="w-full pl-9 h-10 text-right bg-white rounded-xl shadow-sm border-slate-200 font-semibold focus:border-primary focus:ring-primary"
                                                />
                                            </div>
                                        </div>

                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <span className="text-slate-500 font-semibold">Diskon</span>
                                            <div className="relative w-full sm:w-48">
                                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                                    <span className="text-slate-400 font-medium">Rp</span>
                                                </div>
                                                <Input
                                                    type="number"
                                                    value={data.discount}
                                                    onChange={e => setData('discount', e.target.value)}
                                                    className="w-full pl-9 h-10 text-right bg-white rounded-xl shadow-sm border-slate-200 font-semibold focus:border-primary focus:ring-primary"
                                                />
                                            </div>
                                        </div>

                                        <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-base">
                                            <span className="text-slate-600 font-bold">DPP (11/12)</span>
                                            <span className="font-bold text-slate-800">Rp {Number(data.dpp).toLocaleString('id-ID')}</span>
                                        </div>
                                        
                                        <div className="flex items-center justify-between text-base">
                                            <span className="text-slate-600 font-bold">PPN (12%)</span>
                                            <span className="font-bold text-slate-800">Rp {Number(data.tax_ppn).toLocaleString('id-ID')}</span>
                                        </div>

                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <span className="text-slate-500 font-semibold">Biaya Pengiriman</span>
                                            <div className="relative w-full sm:w-48">
                                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                                    <span className="text-slate-400 font-medium">Rp</span>
                                                </div>
                                                <Input
                                                    type="number"
                                                    value={data.shipping_cost}
                                                    onChange={e => setData('shipping_cost', e.target.value)}
                                                    className="w-full pl-9 h-10 text-right bg-white rounded-xl shadow-sm border-slate-200 font-semibold focus:border-primary focus:ring-primary"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Grand Total Action Bar */}
                        <div className="mt-8 p-6 lg:p-8 bg-white shadow-xl shadow-slate-200/50 rounded-2xl border border-slate-100 flex flex-col md:flex-row items-center justify-between gap-8 sticky bottom-8 z-20">
                            <div className="flex items-center gap-5 w-full md:w-auto">
                                <div className="p-4 bg-primary/10 text-primary rounded-2xl shadow-inner shrink-0">
                                    <Banknote className="w-8 h-8" />
                                </div>
                                <div>
                                    <p className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-1">Grand Total</p>
                                    <p className="text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight">
                                        <span className="text-slate-300 text-2xl mr-1">Rp</span> 
                                        {Number(data.grand_total).toLocaleString('id-ID')}
                                    </p>
                                </div>
                            </div>
                            <Button 
                                type="button" 
                                onClick={() => setIsConfirming(true)}
                                disabled={processing} 
                                className="w-full md:w-auto h-14 px-10 text-base font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl shadow-md transition-all hover:scale-[1.02] active:scale-95"
                            >
                                {processing ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Save className="w-5 h-5 mr-2" />}
                                Terbitkan Invoice
                            </Button>
                        </div>
                    </form>
                </div>
            </div>

            <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">Konfirmasi Pembuatan Invoice</AlertDialogTitle>
                        <AlertDialogDescription className="text-base leading-relaxed text-slate-600 mt-2">
                            Pastikan rincian pajak (DPP, PPN) dan nominal diskon sudah sesuai. Invoice dengan nomor <strong>{data.invoice_number}</strong> akan diterbitkan dengan nilai Grand Total <strong>Rp {Number(data.grand_total).toLocaleString('id-ID')}</strong>.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6">
                        <AlertDialogCancel disabled={processing} className="rounded-xl h-11 px-6 font-semibold">Cek Kembali</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="rounded-xl h-11 px-6 font-semibold bg-primary hover:bg-primary/90 text-primary-foreground">
                            Ya, Simpan Invoice
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
