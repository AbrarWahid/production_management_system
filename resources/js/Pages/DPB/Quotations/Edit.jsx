import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Loader2, FileText, Banknote } from 'lucide-react';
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
import { useState } from 'react';

export default function Edit({ quotation }) {
    const inquiry = quotation.inquiry;
    
    const { data, setData, patch, processing, errors } = useForm({
        calculation_details: quotation.calculation_details || '',
        total_amount: quotation.total_amount || ''
    });

    const [isConfirming, setIsConfirming] = useState(false);

    const submit = (e) => {
        if (e) e.preventDefault();
        patch(route('dpb.quotations.update', quotation.id), {
            onFinish: () => setIsConfirming(false)
        });
    };

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Edit Penawaran (Quotation)</h2>
                    <Link href={route('dpb.quotations.index')}>
                        <Button variant="outline" size="sm" className="gap-2">
                            <ArrowLeft className="w-4 h-4" />
                            Kembali
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title={`Edit Quotation #${quotation.id}`} />

            <div className="py-8">
                <div className="max-w-4xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {/* Referensi Proyek */}
                    <Card className="border-none shadow-sm bg-slate-900 text-white">
                        <CardContent className="p-6">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div>
                                    <p className="text-slate-400 text-sm font-medium mb-1">PROYEK CUSTOMER</p>
                                    <h3 className="text-xl font-semibold mb-2">{inquiry.request_type}</h3>
                                    <p className="text-slate-300 text-sm">{inquiry.description}</p>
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

                    {/* Form Kalkulasi */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100">
                            <CardTitle className="text-xl text-slate-900 flex items-center gap-2">
                                <FileText className="w-5 h-5 text-primary" />
                                Rincian Penawaran Resmi
                            </CardTitle>
                            <CardDescription>
                                Masukkan detail spesifikasi yang diusulkan, estimasi waktu, dan rincian harga untuk dikirimkan ke Customer.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-6">
                            <form onSubmit={submit} className="space-y-6">
                                <div className="space-y-3">
                                    <Label htmlFor="calculation_details" className="text-sm font-semibold text-slate-700">Rincian Kalkulasi & Spesifikasi <span className="text-red-500">*</span></Label>
                                    <p className="text-xs text-slate-500">Jabarkan komponen biaya material, jasa mesin, atau rincian modul pelatihan secara profesional.</p>
                                    <Textarea
                                        id="calculation_details"
                                        rows={8}
                                        className="resize-none font-mono text-sm"
                                        placeholder="Contoh:&#10;1. Material ST41: Rp 2.500.000&#10;2. Biaya Mesin CNC (10 jam): Rp 1.500.000&#10;3. Jasa Assembly: Rp 500.000&#10;Total Waktu Pengerjaan: 14 Hari Kerja"
                                        value={data.calculation_details}
                                        onChange={(e) => setData('calculation_details', e.target.value)}
                                        required
                                    />
                                    {errors.calculation_details && <p className="text-sm text-red-500 font-medium">{errors.calculation_details}</p>}
                                </div>

                                <div className="space-y-3">
                                    <Label htmlFor="total_amount" className="text-sm font-semibold text-slate-700">Total Penawaran Harga (Rp) <span className="text-red-500">*</span></Label>
                                    <div className="relative">
                                        <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                                            <span className="text-slate-500 font-medium">Rp</span>
                                        </div>
                                        <Input
                                            id="total_amount"
                                            type="number"
                                            min="0"
                                            className="pl-10 text-lg font-semibold h-12"
                                            placeholder="4500000"
                                            value={data.total_amount}
                                            onChange={(e) => setData('total_amount', e.target.value)}
                                            required
                                        />
                                    </div>
                                    <p className="text-xs text-slate-500">Ketik angka saja, tanpa titik atau koma.</p>
                                    {errors.total_amount && <p className="text-sm text-red-500 font-medium">{errors.total_amount}</p>}
                                </div>

                                <div className="pt-6 border-t border-slate-100 flex justify-end">
                                    <Button 
                                        type="button" 
                                        onClick={() => setIsConfirming(true)}
                                        disabled={processing} 
                                        className="min-w-[160px] gap-2 h-11 text-base bg-blue-600 hover:bg-blue-700"
                                    >
                                        {processing ? (
                                            <>
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                Menyimpan...
                                            </>
                                        ) : (
                                            <>
                                                Simpan Perubahan <Banknote className="w-5 h-5" />
                                            </>
                                        )}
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
                        <AlertDialogTitle>Konfirmasi Pembaruan</AlertDialogTitle>
                        <AlertDialogDescription>
                            Apakah Anda yakin ingin memperbarui rincian kalkulasi dan total penawaran harga ini? Data yang baru akan segera tercermin di sisi Customer.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="bg-blue-600 hover:bg-blue-700">
                            Ya, Simpan Perubahan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
