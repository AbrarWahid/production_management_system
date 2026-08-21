import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, ArrowLeft } from 'lucide-react';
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

export default function Create() {
    const { data, setData, post, processing, errors } = useForm({
        request_type: '',
        description: '',
    });

    const [isConfirming, setIsConfirming] = useState(false);

    const submit = (e) => {
        if (e) e.preventDefault();
        post(route('inquiries.store'), {
            onFinish: () => setIsConfirming(false)
        });
    };

    const requestTypes = [
        "Produksi Rekayasa",
        "Konsultasi",
        "Pelatihan"
    ];

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Buat Inquiry Baru</h2>
                    <Link href={route('dashboard')}>
                        <Button variant="outline" size="sm" className="gap-2">
                            <ArrowLeft className="w-4 h-4" />
                            Kembali
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title="Buat Inquiry" />

            <div className="py-8">
                <div className="max-w-3xl mx-auto sm:px-6 lg:px-8">
                    <Card className="border-none shadow-md">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-8">
                            <CardTitle className="text-2xl text-slate-900">Formulir Request For Quotation (RFQ)</CardTitle>
                            <CardDescription className="text-slate-500 mt-2">
                                Silakan lengkapi detail kebutuhan Anda. Tim UPM kami akan melakukan studi kelayakan dan merespons dengan Quotation.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-8">
                            <form onSubmit={submit} className="space-y-8">
                                <div className="space-y-3">
                                    <Label htmlFor="request_type" className="text-sm font-semibold text-slate-700">Tipe Layanan <span className="text-red-500">*</span></Label>
                                    <select
                                        id="request_type"
                                        className="flex h-10 w-full items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-950 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                        value={data.request_type}
                                        onChange={(e) => setData('request_type', e.target.value)}
                                        required
                                    >
                                        <option value="" disabled>-- Pilih Tipe Layanan --</option>
                                        {requestTypes.map((type, idx) => (
                                            <option key={idx} value={type}>{type}</option>
                                        ))}
                                    </select>
                                    {errors.request_type && <p className="text-sm text-red-500 font-medium">{errors.request_type}</p>}
                                </div>

                                <div className="space-y-3">
                                    <Label htmlFor="description" className="text-sm font-semibold text-slate-700">Deskripsi Detail Kebutuhan <span className="text-red-500">*</span></Label>
                                    <p className="text-xs text-slate-500">Mohon jelaskan spesifikasi teknis, dimensi, atau rincian materi yang dibutuhkan.</p>
                                    <Textarea
                                        id="description"
                                        rows={6}
                                        className="resize-none"
                                        placeholder="Contoh: Kami membutuhkan pembuatan komponen gear box dengan spesifikasi material ST41..."
                                        value={data.description}
                                        onChange={(e) => setData('description', e.target.value)}
                                        required
                                    />
                                    {errors.description && <p className="text-sm text-red-500 font-medium">{errors.description}</p>}
                                </div>

                                <div className="pt-6 border-t border-slate-100 flex justify-end">
                                    <Button 
                                        type="button" 
                                        onClick={() => setIsConfirming(true)}
                                        disabled={processing} 
                                        className="min-w-[140px] bg-blue-600 hover:bg-blue-700 text-white"
                                    >
                                        {processing ? (
                                            <>
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                Memproses...
                                            </>
                                        ) : (
                                            'Kirim Inquiry'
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
                        <AlertDialogTitle>Kirim Inquiry (RFQ)?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Apakah Anda yakin detail pesanan dan deskripsi yang Anda masukkan sudah benar? Tim kami akan segera meninjau pesanan ini.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Periksa Kembali</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="bg-blue-600 hover:bg-blue-700 text-white">
                            Ya, Kirim Sekarang
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
