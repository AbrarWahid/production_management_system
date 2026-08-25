import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Loader2, Receipt, Calculator, Save } from 'lucide-react';
import { Field, FieldLabel, FieldGroup, FieldError } from '@/components/ui/field';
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
import { useState, useEffect, useMemo } from 'react';

export default function Create({ jobSheet, generatedInvoiceNumber }) {
    const customer = jobSheet.purchase_order?.quotation?.inquiry?.customer;
    const customerName = customer?.name || '-';
    const customerPhone = customer?.phone || '-';
    const poNumber = jobSheet.purchase_order?.po_number || '-';
    const doNumber = jobSheet.delivery_order?.do_number || '-';
    const paymentTerms = jobSheet.purchase_order?.quotation?.payment_terms || '-';
    
    // Automatically pull products from Quotation
    const initialProducts = jobSheet.purchase_order?.quotation?.products || [];
    
    const today = new Date().toISOString().split('T')[0];

    const { data, setData, post, processing, errors } = useForm({
        address: customer?.address || '',
        invoice_number: generatedInvoiceNumber || '',
        up: '',
        date: today,
        products: initialProducts,
        sub_total: 0,
        down_payment: 0,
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
                <div className="max-w-5xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-6">
                            <CardTitle className="text-xl text-slate-900 flex items-center gap-2">
                                <Receipt className="w-5 h-5 text-primary" />
                                Form Invoicing (Penagihan)
                            </CardTitle>
                            <CardDescription>
                                Buat tagihan resmi untuk customer berdasarkan Surat Jalan (DO) yang telah terkirim.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-8">
                            <form onSubmit={submit} className="space-y-8">
                                
                                {/* Header Invoice (Customer Info) */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                    <div className="space-y-4">
                                        <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider border-b pb-2">Informasi Tagihan Ke</h3>
                                        
                                        <Field>
                                            <FieldLabel>Nama Pemesan</FieldLabel>
                                            <Input value={customerName} className="bg-slate-50 font-medium" readOnly />
                                        </Field>

                                        <Field>
                                            <FieldLabel>No Telp</FieldLabel>
                                            <Input value={customerPhone} className="bg-slate-50" readOnly />
                                        </Field>

                                        <Field>
                                            <FieldLabel htmlFor="address">Alamat Penagihan <span className="text-red-500">*</span></FieldLabel>
                                            <Textarea
                                                id="address"
                                                value={data.address}
                                                onChange={e => setData('address', e.target.value)}
                                                placeholder="Alamat lengkap customer..."
                                                rows={3}
                                            />
                                            <FieldError>{errors.address}</FieldError>
                                        </Field>

                                        <Field>
                                            <FieldLabel htmlFor="up">UP (Untuk Perhatian)</FieldLabel>
                                            <Input
                                                id="up"
                                                value={data.up}
                                                onChange={e => setData('up', e.target.value)}
                                                placeholder="Contoh: Bapak/Ibu Direktur Keuangan"
                                            />
                                            <FieldError>{errors.up}</FieldError>
                                        </Field>
                                    </div>

                                    <div className="space-y-4">
                                        <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider border-b pb-2">Detail Dokumen</h3>
                                        
                                        <Field>
                                            <FieldLabel>No Invoice <span className="text-red-500">*</span></FieldLabel>
                                            <Input value={data.invoice_number} className="bg-slate-50 font-bold" readOnly />
                                        </Field>

                                        <Field>
                                            <FieldLabel htmlFor="date">Tanggal Invoice <span className="text-red-500">*</span></FieldLabel>
                                            <Input
                                                id="date"
                                                type="date"
                                                value={data.date}
                                                onChange={e => setData('date', e.target.value)}
                                            />
                                            <FieldError>{errors.date}</FieldError>
                                        </Field>

                                        <Field>
                                            <FieldLabel>Your Order No (No PO)</FieldLabel>
                                            <Input value={poNumber} className="bg-slate-50" readOnly />
                                        </Field>
                                        
                                        <Field>
                                            <FieldLabel>Our Ref (No SPK)</FieldLabel>
                                            <Input value={jobSheet.job_sheet_number} className="bg-slate-50" readOnly />
                                        </Field>

                                        <Field>
                                            <FieldLabel>No DO</FieldLabel>
                                            <Input value={doNumber} className="bg-slate-50" readOnly />
                                        </Field>

                                        <Field>
                                            <FieldLabel>Term of Payment</FieldLabel>
                                            <Input value={paymentTerms} className="bg-slate-50 text-slate-600" readOnly />
                                        </Field>
                                    </div>
                                </div>

                                {/* Daftar Produk */}
                                <div className="space-y-4 pt-4">
                                    <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider border-b pb-2">Rincian Produk (Dari Quotation)</h3>
                                    
                                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                                        <table className="w-full text-sm text-left">
                                            <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                                                <tr>
                                                    <th className="px-4 py-3 font-semibold w-12">No</th>
                                                    <th className="px-4 py-3 font-semibold">Description</th>
                                                    <th className="px-4 py-3 font-semibold text-right">Qty</th>
                                                    <th className="px-4 py-3 font-semibold text-right">Unit Price</th>
                                                    <th className="px-4 py-3 font-semibold text-right">Total</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {data.products.map((product, index) => (
                                                    <tr key={index}>
                                                        <td className="px-4 py-3 text-slate-500">{index + 1}</td>
                                                        <td className="px-4 py-3 font-medium text-slate-900">{product.name}</td>
                                                        <td className="px-4 py-3 text-right">{product.quantity}</td>
                                                        <td className="px-4 py-3 text-right">Rp {Number(product.unit_price).toLocaleString('id-ID')}</td>
                                                        <td className="px-4 py-3 text-right font-medium text-slate-900">
                                                            Rp {Number(product.total_price).toLocaleString('id-ID')}
                                                        </td>
                                                    </tr>
                                                ))}
                                                {data.products.length === 0 && (
                                                    <tr>
                                                        <td colSpan="5" className="px-4 py-6 text-center text-slate-500">
                                                            Tidak ada produk di dalam Quotation.
                                                        </td>
                                                    </tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                {/* Kalkulasi */}
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-6 border-t border-slate-100">
                                    <div className="space-y-4">
                                        <Field>
                                            <FieldLabel htmlFor="remarks">Remarks</FieldLabel>
                                            <Textarea
                                                id="remarks"
                                                value={data.remarks}
                                                onChange={e => setData('remarks', e.target.value)}
                                                placeholder="Catatan tambahan (Bisa dari PO)..."
                                                rows={4}
                                            />
                                            <FieldError>{errors.remarks}</FieldError>
                                        </Field>
                                    </div>

                                    <div className="bg-slate-50 p-6 rounded-xl border border-slate-100 space-y-4">
                                        <div className="flex items-center justify-between text-sm">
                                            <span className="text-slate-500 font-medium">Sub Total</span>
                                            <span className="font-semibold text-slate-900">Rp {Number(data.sub_total).toLocaleString('id-ID')}</span>
                                        </div>
                                        
                                        <div className="flex items-center justify-between text-sm items-center gap-4">
                                            <span className="text-slate-500 font-medium whitespace-nowrap">Uang Muka / DP</span>
                                            <Input
                                                type="number"
                                                value={data.down_payment}
                                                onChange={e => setData('down_payment', e.target.value)}
                                                className="w-32 h-8 text-right bg-white"
                                            />
                                        </div>

                                        <div className="flex items-center justify-between text-sm items-center gap-4">
                                            <span className="text-slate-500 font-medium whitespace-nowrap">Diskon</span>
                                            <Input
                                                type="number"
                                                value={data.discount}
                                                onChange={e => setData('discount', e.target.value)}
                                                className="w-32 h-8 text-right bg-white"
                                            />
                                        </div>

                                        <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-sm">
                                            <span className="text-slate-500 font-medium">DPP (11/12)</span>
                                            <span className="font-semibold text-slate-700">Rp {Number(data.dpp).toLocaleString('id-ID')}</span>
                                        </div>
                                        
                                        <div className="flex items-center justify-between text-sm">
                                            <span className="text-slate-500 font-medium">PPN (12%)</span>
                                            <span className="font-semibold text-slate-700">Rp {Number(data.tax_ppn).toLocaleString('id-ID')}</span>
                                        </div>

                                        <div className="flex items-center justify-between text-sm items-center gap-4">
                                            <span className="text-slate-500 font-medium whitespace-nowrap">Biaya Pengiriman</span>
                                            <Input
                                                type="number"
                                                value={data.shipping_cost}
                                                onChange={e => setData('shipping_cost', e.target.value)}
                                                className="w-32 h-8 text-right bg-white"
                                            />
                                        </div>

                                        <div className="pt-4 border-t-2 border-slate-200 flex items-center justify-between">
                                            <span className="text-base font-bold text-slate-900 uppercase">Grand Total</span>
                                            <span className="text-xl font-bold text-primary">Rp {Number(data.grand_total).toLocaleString('id-ID')}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-8 flex items-center justify-end border-t border-slate-100 pt-6">
                                    <Button 
                                        type="button" 
                                        onClick={() => setIsConfirming(true)}
                                        disabled={processing} 
                                        className="h-11 px-8 bg-slate-900 hover:bg-slate-800"
                                    >
                                        {processing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                                        Terbitkan & Simpan Invoice
                                    </Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>
                </div>
            </div>

            <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Konfirmasi Pembuatan Invoice</AlertDialogTitle>
                        <AlertDialogDescription>
                            Pastikan rincian pajak (DPP, PPN) dan nominal diskon sudah sesuai. Invoice dengan nomor <strong>{data.invoice_number}</strong> akan disimpan secara permanen dengan nilai Grand Total <strong>Rp {Number(data.grand_total).toLocaleString('id-ID')}</strong>.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Cek Kembali</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="bg-primary hover:bg-primary/90 text-white">
                            Ya, Simpan Invoice
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
