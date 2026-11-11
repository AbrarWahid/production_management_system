import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Loader2, FileText, Banknote, Plus, Trash2, Save } from 'lucide-react';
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
import { Field, FieldLabel, FieldGroup, FieldError } from '@/components/ui/field';

export default function Edit({ quotation }) {
    const inquiry = quotation.inquiry;
    
    // Fallback if products is somehow null/empty in DB
    const initialProducts = Array.isArray(quotation.products) && quotation.products.length > 0
        ? quotation.products
        : [{ name: '', quantity: 1, material: '', unit_price: 0, total_price: 0 }];

    const { data, setData, patch, processing, errors } = useForm({
        quotation_number: quotation.quotation_number || '',
        products: initialProducts,
        notes: quotation.notes || '',
        payment_terms: quotation.payment_terms || ''
    });

    const [isConfirming, setIsConfirming] = useState(false);

    // Auto-calculate total prices
    useEffect(() => {
        const updatedProducts = data.products.map(p => ({
            ...p,
            total_price: (Number(p.quantity) || 0) * (Number(p.unit_price) || 0)
        }));
        
        const hasChanges = updatedProducts.some((p, i) => p.total_price !== data.products[i].total_price);
        
        if (hasChanges) {
            setData('products', updatedProducts);
        }
    }, [data.products]);

    const totalQuotationAmount = data.products.reduce((acc, p) => acc + (p.total_price || 0), 0);

    const submit = (e) => {
        if (e) e.preventDefault();
        patch(route('dpb.quotations.update', quotation.id), {
            onFinish: () => setIsConfirming(false)
        });
    };

    const addProduct = () => {
        setData('products', [...data.products, { name: '', quantity: 1, material: '', unit_price: 0, total_price: 0 }]);
    };

    const removeProduct = (index) => {
        if (data.products.length > 1) {
            const newProducts = [...data.products];
            newProducts.splice(index, 1);
            setData('products', newProducts);
        }
    };

    const updateProduct = (index, field, value) => {
        const newProducts = [...data.products];
        newProducts[index][field] = value;
        setData('products', newProducts);
    };

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Edit Penawaran (Quotation)</h2>
                    <Link href={route('dpb.quotations.index')}>
                        <Button variant="outline" size="sm" className="gap-2 rounded-xl">
                            <ArrowLeft className="w-4 h-4" />
                            Kembali
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title={`Edit Kalkulasi Harga - ${quotation.quotation_number}`} />

            <div className="py-8">
                <div className="max-w-6xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    {/* Referensi Proyek */}
                    <div className="bg-white rounded-3xl p-8 sm:p-10 relative overflow-hidden border border-slate-200">
                        <div className="absolute top-0 right-0 p-8 opacity-5 text-slate-900 pointer-events-none">
                            <FileText className="w-64 h-64" />
                        </div>
                        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div>
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600 mb-4 shadow-sm">
                                    <span className="w-2 h-2 rounded-full bg-primary animate-pulse shadow-sm shadow-primary/50"></span>
                                    Pemesan: {inquiry.customer?.name}
                                </div>
                                <h3 className="text-4xl font-extrabold mb-3 tracking-tight text-slate-900">Proyek: {inquiry.request_type}</h3>
                                <p className="text-slate-500 text-base font-medium max-w-xl">Ref RFQ: <span className="text-slate-900">{inquiry.document_number}</span></p>
                            </div>
                            <div className="shrink-0 md:text-right border-t md:border-t-0 md:border-l border-slate-200 pt-4 md:pt-0 md:pl-8">
                                <p className="text-slate-500 text-xs font-semibold tracking-wider uppercase mb-2">Mode Pengerjaan</p>
                                <span className="inline-flex items-center px-4 py-1.5 rounded-xl text-sm font-bold shadow-sm bg-primary/10 text-primary border border-primary/20">
                                    {inquiry.feasibility_status === 'feasible_inhouse' ? 'INTERNAL (INHOUSE)' : 'VENDOR (OUTHOUSE)'}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Banner Alasan Penolakan Customer */}
                    {quotation.status === 'rejected' && (
                        <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-red-900 space-y-2">
                            <p className="font-bold text-base">
                                Penawaran Ditolak oleh Customer — Silakan Lakukan Revisi
                            </p>
                            {quotation.rejection_reason && (
                                <p className="text-sm text-red-700">
                                    <span className="font-semibold">Alasan Penolakan / Catatan Customer:</span> "{quotation.rejection_reason}"
                                </p>
                            )}
                            <p className="text-xs text-red-600 pt-1">
                                Saat Anda menyimpan perubahan, penawaran ini akan otomatis dikirim ulang ke Customer dengan status Menunggu Persetujuan.
                            </p>
                        </div>
                    )}

                    {/* Form Input Quotation */}
                    <form onSubmit={submit} className="space-y-8">
                        <Card className="border-none shadow-sm rounded-2xl overflow-hidden">
                            <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-5">
                                <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                    <FileText className="w-5 h-5 text-primary" />
                                    {quotation.status === 'rejected' ? 'Revisi Quotation / Kalkulasi Harga' : 'Edit Quotation / Kalkulasi Harga'}
                                </CardTitle>
                                <CardDescription>
                                    Perbarui daftar produk, catatan, dan syarat pembayaran untuk penawaran ini (Hanya bisa diubah jika belum disetujui Customer).
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="p-8">
                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
                                    <div className="lg:col-span-12 space-y-10">
                                        
                                        {/* Informasi Dokumen */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-3 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Informasi Dokumen</FieldLabel>
                                                <p className="text-sm text-slate-500">Ubah nomor penawaran harga jika terdapat revisi urutan dokumen.</p>
                                            </div>
                                            <div className="lg:col-span-9">
                                                <FieldLabel htmlFor="quotation_number">No. Quotation <span className="text-red-500">*</span></FieldLabel>
                                                <Input
                                                    id="quotation_number"
                                                    value={data.quotation_number}
                                                    onChange={e => setData('quotation_number', e.target.value)}
                                                    className="mt-1.5 w-full text-base rounded-xl border-slate-200 focus:ring-primary focus:border-primary h-12 shadow-sm font-semibold uppercase placeholder:normal-case"
                                                />
                                                <FieldError className="mt-2">{errors.quotation_number}</FieldError>
                                            </div>
                                        </div>

                                        <div className="border-t border-slate-100" />

                                        {/* Daftar Produk */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-3 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Daftar Produk / Layanan</FieldLabel>
                                                <p className="text-sm text-slate-500">Detail rincian spesifikasi, harga satuan, dan kuantitas produk yang ditawarkan ke pelanggan.</p>
                                                <Button type="button" onClick={addProduct} variant="outline" size="sm" className="gap-2 w-full mt-4 rounded-xl shadow-sm bg-white">
                                                    <Plus className="w-4 h-4" /> Tambah Baris Baru
                                                </Button>
                                            </div>
                                            <div className="lg:col-span-9 space-y-4">
                                                {data.products.map((product, index) => (
                                                    <div key={index} className="p-5 bg-white rounded-xl shadow-sm border border-slate-200 relative group transition-all hover:border-primary/40 hover:shadow-md">
                                                        <div className="absolute -top-3 -right-3 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
                                                            {data.products.length > 1 && (
                                                                <Button type="button" onClick={() => removeProduct(index)} variant="destructive" size="icon" className="h-8 w-8 rounded-full shadow-sm hover:scale-105 transition-transform">
                                                                    <Trash2 className="w-3.5 h-3.5" />
                                                                </Button>
                                                            )}
                                                        </div>
                                                        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                                                            <div className="md:col-span-5 space-y-1.5">
                                                                <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Nama Produk/Layanan</Label>
                                                                <Input 
                                                                    value={product.name} 
                                                                    onChange={e => updateProduct(index, 'name', e.target.value)} 
                                                                    placeholder="Cth: Gear Box Custom"
                                                                    className="h-10 rounded-lg bg-slate-50 focus:bg-white"
                                                                    required
                                                                />
                                                                {errors[`products.${index}.name`] && <span className="text-red-500 text-xs mt-1 block">{errors[`products.${index}.name`]}</span>}
                                                            </div>
                                                            <div className="md:col-span-4 space-y-1.5">
                                                                <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Material</Label>
                                                                <Input 
                                                                    value={product.material} 
                                                                    onChange={e => updateProduct(index, 'material', e.target.value)} 
                                                                    placeholder="Cth: Baja"
                                                                    className="h-10 rounded-lg bg-slate-50 focus:bg-white"
                                                                />
                                                            </div>
                                                            <div className="md:col-span-3 space-y-1.5">
                                                                <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Jumlah</Label>
                                                                <Input 
                                                                    type="number" 
                                                                    min="1"
                                                                    value={product.quantity} 
                                                                    onChange={e => updateProduct(index, 'quantity', e.target.value)} 
                                                                    className="h-10 rounded-lg bg-slate-50 focus:bg-white"
                                                                    required
                                                                />
                                                            </div>
                                                            <div className="md:col-span-6 space-y-1.5">
                                                                <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Harga Satuan (Rp)</Label>
                                                                <Input 
                                                                    type="number" 
                                                                    min="0"
                                                                    value={product.unit_price} 
                                                                    onChange={e => updateProduct(index, 'unit_price', e.target.value)} 
                                                                    className="h-10 rounded-lg bg-slate-50 focus:bg-white font-semibold"
                                                                    required
                                                                />
                                                            </div>
                                                            <div className="md:col-span-6 space-y-1.5">
                                                                <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Harga</Label>
                                                                <div className="h-10 flex items-center px-4 rounded-lg bg-primary/5 border border-primary/20 text-sm font-bold text-primary w-full overflow-hidden text-ellipsis whitespace-nowrap shadow-inner">
                                                                    Rp {Number(product.total_price).toLocaleString('id-ID')}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                                {errors.products && <p className="text-sm text-red-500 font-medium">{errors.products}</p>}
                                            </div>
                                        </div>

                                        <div className="border-t border-slate-100" />

                                        {/* Ketentuan Penawaran */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-3 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Syarat & Ketentuan</FieldLabel>
                                                <p className="text-sm text-slate-500">Informasi tambahan dan aturan pembayaran yang akan dilampirkan dalam quotation.</p>
                                            </div>
                                            <div className="lg:col-span-9 space-y-6">
                                                <div>
                                                    <FieldLabel htmlFor="notes">Catatan Tambahan</FieldLabel>
                                                    <Textarea
                                                        id="notes"
                                                        value={data.notes}
                                                        onChange={e => setData('notes', e.target.value)}
                                                        placeholder="Informasi spesifikasi tambahan, toleransi ukuran, dll..."
                                                        rows={4}
                                                        className="mt-1.5 rounded-xl border-slate-200 focus:ring-primary focus:border-primary shadow-sm"
                                                    />
                                                    <FieldError className="mt-2">{errors.notes}</FieldError>
                                                </div>
                                                <div>
                                                    <FieldLabel htmlFor="payment_terms">Syarat Pembayaran</FieldLabel>
                                                    <Textarea
                                                        id="payment_terms"
                                                        value={data.payment_terms}
                                                        onChange={e => setData('payment_terms', e.target.value)}
                                                        placeholder="Cth: DP 50%, Pelunasan sebelum pengiriman..."
                                                        rows={3}
                                                        className="mt-1.5 rounded-xl border-slate-200 focus:ring-primary focus:border-primary shadow-sm"
                                                    />
                                                    <FieldError className="mt-2">{errors.payment_terms}</FieldError>
                                                </div>
                                            </div>
                                        </div>

                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Sticky Action Bar */}
                        <div className="mt-8 p-6 bg-white shadow-xl shadow-slate-200/50 rounded-2xl border border-slate-100 flex flex-col md:flex-row items-center justify-between gap-6 sticky bottom-8 z-20">
                            <div className="flex items-center gap-4 w-full md:w-auto">
                                <div className="p-3 rounded-2xl shadow-inner shrink-0 bg-primary/10 text-primary">
                                    <Banknote className="w-6 h-6" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Grand Total Penawaran</p>
                                    <p className="text-3xl font-bold text-slate-900 tracking-tight">
                                        Rp {totalQuotationAmount.toLocaleString('id-ID')}
                                    </p>
                                </div>
                            </div>
                            <Button 
                                type="button" 
                                onClick={() => setIsConfirming(true)}
                                disabled={processing || data.products.length === 0} 
                                className="w-full md:w-auto h-14 px-10 text-base font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl shadow-md transition-all hover:scale-[1.02] active:scale-95 gap-2"
                            >
                                {processing ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Save className="w-5 h-5" />}
                                Simpan Perubahan Quotation
                            </Button>
                        </div>
                    </form>
                </div>
            </div>

            <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">Simpan Perubahan Quotation?</AlertDialogTitle>
                        <AlertDialogDescription className="text-base mt-2 text-slate-600">
                            Apakah Anda yakin ingin menyimpan perubahan pada dokumen penawaran harga ini?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6">
                        <AlertDialogCancel disabled={processing} className="rounded-xl font-semibold">Cek Kembali</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="rounded-xl font-semibold bg-primary hover:bg-primary/90 text-primary-foreground">
                            Ya, Simpan Perubahan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
