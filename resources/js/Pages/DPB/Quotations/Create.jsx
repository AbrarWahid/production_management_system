import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { FieldLabel } from '@/components/ui/field';
import { ArrowLeft, Loader2, FileText, Banknote, Plus, Trash2, ClipboardList, PenLine } from 'lucide-react';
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
                <div className="max-w-6xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Header Referensi Proyek */}
                    <div className="bg-slate-900 rounded-2xl p-6 sm:p-8 shadow-xl relative overflow-hidden text-white">
                        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
                            <FileText className="w-48 h-48" />
                        </div>
                        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div>
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 mb-4">
                                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                                    Kalkulasi Penawaran
                                </div>
                                <h3 className="text-3xl font-bold mb-2 tracking-tight">{inquiry.request_type}</h3>
                                <p className="text-slate-400 text-sm font-medium">Ref RFQ: <span className="text-white">{inquiry.document_number}</span> &nbsp;&bull;&nbsp; Pemesan: <span className="text-white">{inquiry.customer?.name}</span></p>
                            </div>
                            <div className="shrink-0 text-left md:text-right border-t md:border-t-0 md:border-l border-slate-700/50 pt-4 md:pt-0 md:pl-8">
                                <p className="text-slate-400 text-xs font-semibold tracking-wider uppercase mb-2">Metode Pengerjaan</p>
                                <span className={`inline-flex items-center px-4 py-1.5 rounded-xl text-sm font-bold shadow-sm ${
                                    inquiry.feasibility_status === 'feasible_inhouse' 
                                        ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' 
                                        : 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                }`}>
                                    {inquiry.feasibility_status === 'feasible_inhouse' ? 'Internal (INHOUSE)' : 'Vendor (OUTHOUSE)'}
                                </span>
                            </div>
                        </div>
                    </div>

                    <form onSubmit={submit} className="space-y-8">
                        
                        {/* Editor Tabel Invoice */}
                        <Card className="border-none shadow-sm rounded-2xl overflow-hidden">
                            <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-5">
                                <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                    <ClipboardList className="w-5 h-5 text-primary" />
                                    Daftar Line Items
                                </CardTitle>
                                <CardDescription>Rincian produk, komponen, atau jasa yang akan ditawarkan ke pelanggan.</CardDescription>
                            </CardHeader>
                            <CardContent className="p-0">
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left whitespace-nowrap">
                                        <thead className="text-xs text-slate-500 bg-slate-50/80 uppercase border-b border-slate-100">
                                            <tr>
                                                <th className="px-6 py-4 font-semibold tracking-wider">Nama Produk/Layanan</th>
                                                <th className="px-4 py-4 font-semibold tracking-wider w-48">Material</th>
                                                <th className="px-4 py-4 font-semibold tracking-wider w-32">Qty</th>
                                                <th className="px-4 py-4 font-semibold tracking-wider w-48">Harga Satuan (Rp)</th>
                                                <th className="px-4 py-4 font-semibold tracking-wider w-48">Total (Rp)</th>
                                                <th className="px-4 py-4 font-semibold tracking-wider w-16 text-center"></th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {data.products.map((product, index) => (
                                                <tr key={index} className="group hover:bg-slate-50/30 transition-colors">
                                                    <td className="px-4 py-3 align-top">
                                                        <Input 
                                                            value={product.name} 
                                                            onChange={e => updateProduct(index, 'name', e.target.value)} 
                                                            placeholder="Deskripsi spesifik..."
                                                            className="shadow-none border-slate-200 bg-white"
                                                            required
                                                        />
                                                        {errors[`products.${index}.name`] && <span className="text-red-500 text-xs block mt-1 px-1">{errors[`products.${index}.name`]}</span>}
                                                    </td>
                                                    <td className="px-4 py-3 align-top">
                                                        <Input 
                                                            value={product.material} 
                                                            onChange={e => updateProduct(index, 'material', e.target.value)} 
                                                            placeholder="Opsional"
                                                            className="shadow-none border-slate-200 bg-white"
                                                        />
                                                    </td>
                                                    <td className="px-4 py-3 align-top">
                                                        <Input 
                                                            type="number" 
                                                            min="1"
                                                            value={product.quantity} 
                                                            onChange={e => updateProduct(index, 'quantity', e.target.value)} 
                                                            className="shadow-none border-slate-200 bg-white text-right"
                                                            required
                                                        />
                                                    </td>
                                                    <td className="px-4 py-3 align-top">
                                                        <div className="relative">
                                                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                                                <span className="text-slate-400 text-sm">Rp</span>
                                                            </div>
                                                            <Input 
                                                                type="number" 
                                                                min="0"
                                                                value={product.unit_price} 
                                                                onChange={e => updateProduct(index, 'unit_price', e.target.value)} 
                                                                className="shadow-none border-slate-200 bg-white pl-9 text-right"
                                                                required
                                                            />
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 align-top">
                                                        <div className="h-10 flex items-center justify-end px-3 rounded-md bg-slate-50 border border-slate-100 text-sm font-semibold text-slate-700 w-full">
                                                            {Number(product.total_price).toLocaleString('id-ID')}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 align-top text-center">
                                                        <Button 
                                                            type="button" 
                                                            onClick={() => removeProduct(index)} 
                                                            variant="ghost" 
                                                            size="icon" 
                                                            className="text-slate-400 hover:text-red-500 hover:bg-red-50 h-10 w-10 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400"
                                                            disabled={data.products.length <= 1}
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </Button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="p-4 border-t border-slate-100 bg-white">
                                    <Button 
                                        type="button" 
                                        onClick={addProduct} 
                                        variant="outline" 
                                        className="w-full border-dashed border-2 border-slate-200 hover:border-primary/50 hover:bg-primary/5 text-slate-600 hover:text-primary transition-all py-6 rounded-xl gap-2"
                                    >
                                        <Plus className="w-4 h-4" /> Tambah Baris Layanan
                                    </Button>
                                    {errors.products && <p className="text-sm text-red-500 mt-2 text-center">{errors.products}</p>}
                                </div>
                            </CardContent>
                        </Card>

                        {/* Pengaturan Penawaran (Advanced Split Layout) */}
                        <Card className="border-none shadow-sm rounded-2xl overflow-hidden">
                            <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-5">
                                <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                    <PenLine className="w-5 h-5 text-primary" />
                                    Pengaturan Penawaran
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-8">
                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
                                    
                                    <div className="lg:col-span-12 space-y-8">
                                        
                                        {/* No Quotation */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Nomor Quotation</FieldLabel>
                                                <p className="text-sm text-slate-500">Nomor referensi unik yang dihasilkan secara otomatis oleh sistem.</p>
                                            </div>
                                            <div className="lg:col-span-8">
                                                <Input
                                                    value={data.quotation_number}
                                                    onChange={e => setData('quotation_number', e.target.value)}
                                                    className="w-full text-base rounded-xl border-slate-200 bg-slate-50 h-12 px-4 shadow-none font-medium"
                                                    readOnly
                                                />
                                                {errors.quotation_number && <p className="text-sm text-red-500 font-medium mt-2">{errors.quotation_number}</p>}
                                            </div>
                                        </div>
                                        
                                        <div className="border-t border-slate-100" />
                                        
                                        {/* Syarat Pembayaran */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Syarat Pembayaran</FieldLabel>
                                                <p className="text-sm text-slate-500">Tentukan skema pembayaran (contoh: DP 50%, pelunasan setelah *delivery*).</p>
                                            </div>
                                            <div className="lg:col-span-8">
                                                <Textarea
                                                    value={data.payment_terms}
                                                    onChange={e => setData('payment_terms', e.target.value)}
                                                    placeholder="Ketik syarat pembayaran di sini..."
                                                    className="w-full text-base rounded-xl border-slate-200 focus:ring-primary focus:border-primary bg-white px-4 py-3 shadow-sm min-h-[100px]"
                                                />
                                                {errors.payment_terms && <p className="text-sm text-red-500 font-medium mt-2">{errors.payment_terms}</p>}
                                            </div>
                                        </div>

                                        <div className="border-t border-slate-100" />

                                        {/* Catatan Tambahan */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Catatan Tambahan</FieldLabel>
                                                <p className="text-sm text-slate-500">Informasi spesifikasi teknis, garansi, atau detail toleransi ukuran barang.</p>
                                            </div>
                                            <div className="lg:col-span-8">
                                                <Textarea
                                                    value={data.notes}
                                                    onChange={e => setData('notes', e.target.value)}
                                                    placeholder="Ketik catatan tambahan jika ada..."
                                                    className="w-full text-base rounded-xl border-slate-200 focus:ring-primary focus:border-primary bg-white px-4 py-3 shadow-sm min-h-[100px]"
                                                />
                                                {errors.notes && <p className="text-sm text-red-500 font-medium mt-2">{errors.notes}</p>}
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
                                        {totalQuotationAmount.toLocaleString('id-ID')}
                                    </p>
                                </div>
                            </div>
                            <Button 
                                type="button" 
                                onClick={() => setIsConfirming(true)}
                                disabled={processing || data.products.length === 0} 
                                className="w-full md:w-auto h-14 px-10 text-base font-semibold bg-slate-900 hover:bg-slate-800 rounded-xl shadow-md transition-all hover:scale-[1.02] active:scale-95"
                            >
                                {processing ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : null}
                                Konfirmasi & Kirim Penawaran
                            </Button>
                        </div>
                    </form>
                </div>
            </div>

            <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">Kirim Penawaran ke Customer?</AlertDialogTitle>
                        <AlertDialogDescription className="text-base leading-relaxed">
                            Pastikan rincian kalkulasi harga dan syarat pembayaran telah sesuai. Penawaran dengan total nilai <strong className="text-slate-900">Rp {totalQuotationAmount.toLocaleString('id-ID')}</strong> akan dikirimkan kepada <strong>{inquiry.customer?.name}</strong>.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6">
                        <AlertDialogCancel disabled={processing} className="rounded-xl h-11 px-6">Cek Kembali</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="bg-primary hover:bg-primary/90 text-white rounded-xl h-11 px-6">
                            Ya, Kirim Sekarang
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
