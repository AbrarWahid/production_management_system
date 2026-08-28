import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Loader2, FileText, Banknote, Plus, Trash2, Zap } from 'lucide-react';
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

export default function Create({ inquiry, generatedQuotationNumber }) {
    const initialProductName = inquiry.details?.nama_barang || inquiry.request_type;
    const initialQuantity = inquiry.request_type === 'Produksi Rekayasa' && inquiry.details?.jumlah 
        ? Number(inquiry.details.jumlah) 
        : '';

    const { data, setData, post, processing, errors } = useForm({
        quotation_number: generatedQuotationNumber || '',
        products: [
            { name: initialProductName, quantity: initialQuantity, material: '', unit_price: 0, total_price: 0 }
        ],
        notes: '',
        payment_terms: ''
    });

    const [isConfirming, setIsConfirming] = useState(false);

    // Auto-calculate total prices
    useEffect(() => {
        const updatedProducts = data.products.map(p => ({
            ...p,
            total_price: (Number(p.quantity) || 0) * (Number(p.unit_price) || 0)
        }));
        
        // Only update if there's an actual change in total_price to prevent infinite loop
        const hasChanges = updatedProducts.some((p, i) => p.total_price !== data.products[i].total_price);
        
        if (hasChanges) {
            setData('products', updatedProducts);
        }
    }, [data.products]);

    const totalQuotationAmount = data.products.reduce((acc, p) => acc + (p.total_price || 0), 0);

    const submit = (e) => {
        if (e) e.preventDefault();
        post(route('dpb.quotations.store', inquiry.id), {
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
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Buat Penawaran (Quotation)</h2>
                    <Link href={route('dpb.quotations.index')}>
                        <Button variant="outline" size="sm" className="gap-2">
                            <ArrowLeft className="w-4 h-4" />
                            Kembali
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title="Kalkulasi Harga" />

            <div className="py-8">
                <div className="max-w-5xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {/* Referensi Proyek */}
                    <Card className="border-none shadow-sm bg-slate-900 text-white">
                        <CardContent className="p-6">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div>
                                    <p className="text-slate-400 text-sm font-medium mb-1">PROYEK CUSTOMER</p>
                                    <h3 className="text-xl font-semibold mb-2">{inquiry.request_type}</h3>
                                    <p className="text-slate-300 text-sm">Ref RFQ: {inquiry.document_number} | Pemesan: {inquiry.customer?.name}</p>
                                </div>
                                <div className="shrink-0 text-right">
                                    <p className="text-slate-400 text-sm font-medium mb-1">MODE PENGERJAAN</p>
                                    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${inquiry.feasibility_status === 'feasible_inhouse' ? 'bg-blue-500/20 text-blue-300' : 'bg-purple-500/20 text-purple-300'}`}>
                                        {inquiry.feasibility_status === 'feasible_inhouse' ? 'INTERNAL (INHOUSE)' : 'VENDOR (OUTHOUSE)'}
                                    </span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Form Input Quotation */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-6">
                            <CardTitle className="text-xl text-slate-900 flex items-center gap-2">
                                <FileText className="w-5 h-5 text-primary" />
                                Form Quotation / Kalkulasi Harga
                            </CardTitle>
                            <CardDescription>
                                Masukkan daftar produk, catatan, dan syarat pembayaran untuk penawaran ini.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-8">
                            <form onSubmit={submit} className="space-y-8">
                                
                                <FieldGroup className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <Field>
                                        <FieldLabel htmlFor="quotation_number">No. Quotation <span className="text-red-500">*</span></FieldLabel>
                                        <Input
                                            id="quotation_number"
                                            value={data.quotation_number}
                                            onChange={e => setData('quotation_number', e.target.value)}
                                            className="bg-slate-50 font-medium"
                                            readOnly
                                        />
                                        <FieldError>{errors.quotation_number}</FieldError>
                                    </Field>
                                </FieldGroup>

                                {/* Products Dynamic List */}
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between border-b pb-2">
                                        <h3 className="text-lg font-semibold text-slate-800">Daftar Produk / Layanan</h3>
                                        <Button type="button" onClick={addProduct} variant="outline" size="sm" className="gap-2">
                                            <Plus className="w-4 h-4" /> Tambah Baris
                                        </Button>
                                    </div>

                                    {data.products.map((product, index) => (
                                        <div key={index} className="p-4 bg-slate-50 rounded-xl border border-slate-200 relative group">
                                            <div className="absolute -top-3 -right-3">
                                                {data.products.length > 1 && (
                                                    <Button type="button" onClick={() => removeProduct(index)} variant="destructive" size="icon" className="h-7 w-7 rounded-full shadow-sm">
                                                        <Trash2 className="w-3 h-3" />
                                                    </Button>
                                                )}
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                                                <div className="md:col-span-3 space-y-1">
                                                    <Label className="text-xs text-slate-500">Nama Produk/Layanan</Label>
                                                    <Input 
                                                        value={product.name} 
                                                        onChange={e => updateProduct(index, 'name', e.target.value)} 
                                                        placeholder="Cth: Gear Box Custom"
                                                        required
                                                    />
                                                    {errors[`products.${index}.name`] && <span className="text-red-500 text-xs">{errors[`products.${index}.name`]}</span>}
                                                </div>
                                                <div className="md:col-span-2 space-y-1">
                                                    <Label className="text-xs text-slate-500">Material</Label>
                                                    <Input 
                                                        value={product.material} 
                                                        onChange={e => updateProduct(index, 'material', e.target.value)} 
                                                        placeholder="Cth: Baja"
                                                    />
                                                </div>
                                                <div className="md:col-span-2 space-y-1">
                                                    <Label className="text-xs text-slate-500">Jumlah</Label>
                                                    <Input 
                                                        type="number" 
                                                        min="1"
                                                        value={product.quantity} 
                                                        onChange={e => updateProduct(index, 'quantity', e.target.value)} 
                                                        required
                                                    />
                                                </div>
                                                <div className="md:col-span-3 space-y-1">
                                                    <Label className="text-xs text-slate-500">Harga Satuan (Rp)</Label>
                                                    <Input 
                                                        type="number" 
                                                        min="0"
                                                        value={product.unit_price} 
                                                        onChange={e => updateProduct(index, 'unit_price', e.target.value)} 
                                                        required
                                                    />
                                                </div>
                                                <div className="md:col-span-2 space-y-1">
                                                    <Label className="text-xs text-slate-500">Total Harga</Label>
                                                    <div className="h-10 flex items-center px-3 rounded-md bg-white border border-slate-200 text-sm font-semibold text-slate-700 w-full overflow-hidden text-ellipsis whitespace-nowrap">
                                                        {Number(product.total_price).toLocaleString('id-ID')}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                    {errors.products && <p className="text-sm text-red-500">{errors.products}</p>}
                                </div>

                                <FieldGroup className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <Field>
                                        <FieldLabel htmlFor="notes">Catatan Tambahan</FieldLabel>
                                        <Textarea
                                            id="notes"
                                            value={data.notes}
                                            onChange={e => setData('notes', e.target.value)}
                                            placeholder="Informasi spesifikasi tambahan, toleransi ukuran, dll..."
                                            rows={4}
                                        />
                                        <FieldError>{errors.notes}</FieldError>
                                    </Field>

                                    <Field>
                                        <FieldLabel htmlFor="payment_terms">Syarat Pembayaran</FieldLabel>
                                        <Textarea
                                            id="payment_terms"
                                            value={data.payment_terms}
                                            onChange={e => setData('payment_terms', e.target.value)}
                                            placeholder="Cth: DP 50%, Pelunasan sebelum pengiriman..."
                                            rows={4}
                                        />
                                        <FieldError>{errors.payment_terms}</FieldError>
                                    </Field>
                                </FieldGroup>

                                {/* Grand Total Card */}
                                <div className="mt-8 p-6 bg-slate-50 rounded-xl border border-slate-200 flex flex-col md:flex-row items-center justify-between gap-6">
                                    <div className="flex items-center gap-3">
                                        <div className="p-3 bg-emerald-100 text-emerald-600 rounded-lg">
                                            <Banknote className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <p className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Grand Total Penawaran</p>
                                            <p className="text-3xl font-bold text-slate-900 tracking-tight">
                                                Rp {totalQuotationAmount.toLocaleString('id-ID')}
                                            </p>
                                        </div>
                                    </div>
                                    <Button 
                                        type="button" 
                                        onClick={() => setIsConfirming(true)}
                                        disabled={processing || data.products.length === 0} 
                                        className="w-full md:w-auto h-12 px-8 text-base bg-slate-900 hover:bg-slate-800"
                                    >
                                        {processing ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : null}
                                        Simpan & Kirim Penawaran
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
                        <AlertDialogTitle>Kirim Penawaran ke Customer?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Apakah Anda yakin rincian kalkulasi harga dan syarat pembayaran sudah benar? Quotation dengan total <strong>Rp {totalQuotationAmount.toLocaleString('id-ID')}</strong> ini akan dikirimkan kepada pemesan.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Cek Kembali</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                            Ya, Kirim Sekarang
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
