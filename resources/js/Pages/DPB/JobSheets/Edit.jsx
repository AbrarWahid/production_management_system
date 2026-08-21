import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, ArrowRight, Loader2, ClipboardList, Zap, Save } from 'lucide-react';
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

export default function Edit({ jobSheet }) {
    const purchaseOrder = jobSheet.purchase_order;

    const { data, setData, patch, processing, errors } = useForm({
        job_sheet_number: jobSheet.job_sheet_number || ''
    });

    const [isConfirming, setIsConfirming] = useState(false);

    const submit = (e) => {
        if (e) e.preventDefault();
        patch(route('dpb.job-sheets.update', jobSheet.id), {
            onFinish: () => setIsConfirming(false)
        });
    };

    const inquiry = purchaseOrder.quotation?.inquiry;
    const isOuthouse = inquiry?.feasibility_status === 'feasible_outhouse';

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Edit Job Sheet</h2>
                    <Link href={route('dpb.job-sheets.index')}>
                        <Button variant="outline" size="sm" className="gap-2">
                            <ArrowLeft className="w-4 h-4" />
                            Batal
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title={`Edit Job Sheet ${jobSheet.job_sheet_number}`} />

            <div className="py-8">
                <div className="max-w-3xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {/* Ringkasan PO */}
                    <Card className="border-none shadow-sm bg-slate-900 text-white">
                        <CardContent className="p-6">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div>
                                    <p className="text-slate-400 text-sm font-medium mb-1">REFERENSI KONTRAK KLIEN</p>
                                    <h3 className="text-xl font-semibold mb-1">PO: {purchaseOrder.po_number}</h3>
                                    <p className="text-slate-300 text-sm">
                                        Proyek: {inquiry?.request_type} | Klien: {inquiry?.customer?.name}
                                    </p>
                                </div>
                                <div className="shrink-0 text-right">
                                    <p className="text-slate-400 text-sm font-medium mb-1">EKSEKUSI</p>
                                    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${isOuthouse ? 'bg-purple-500/20 text-purple-300' : 'bg-blue-500/20 text-blue-300'}`}>
                                        {isOuthouse ? 'VENDOR (OUTHOUSE)' : 'INTERNAL (INHOUSE)'}
                                    </span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Form Input Job Sheet */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-6">
                            <CardTitle className="text-xl text-slate-900 flex items-center gap-2">
                                <ClipboardList className="w-5 h-5 text-primary" />
                                Edit Nomor Job Sheet (Perintah Kerja)
                            </CardTitle>
                            <CardDescription>
                                Perbarui nomor seri / kode Job Sheet internal POLMAN. (Hanya diizinkan jika status masih Pending).
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-8">
                            <form onSubmit={submit} className="space-y-6">
                                <div className="space-y-3">
                                    <Label htmlFor="job_sheet_number" className="text-sm font-semibold text-slate-700">Nomor Seri Job Sheet <span className="text-red-500">*</span></Label>
                                    <Input
                                        id="job_sheet_number"
                                        type="text"
                                        className="h-12 text-lg font-medium"
                                        placeholder="Contoh: JS-2026-001"
                                        value={data.job_sheet_number}
                                        onChange={(e) => setData('job_sheet_number', e.target.value)}
                                        required
                                    />
                                    {errors.job_sheet_number && <p className="text-sm text-red-500 font-medium">{errors.job_sheet_number}</p>}
                                </div>

                                <div className={`p-4 rounded-lg flex gap-3 text-sm ${isOuthouse ? 'bg-purple-50 text-purple-800 border border-purple-100' : 'bg-blue-50 text-blue-800 border border-blue-100'}`}>
                                    <Zap className={`w-5 h-5 shrink-0 ${isOuthouse ? 'text-purple-600' : 'text-blue-600'}`} />
                                    <p>
                                        Sistem akan otomatis mengatur mode eksekusi menjadi <strong>{isOuthouse ? 'Outhouse (Vendor)' : 'Inhouse (Divisi Produksi)'}</strong> berdasarkan hasil kelayakan awal.
                                    </p>
                                </div>

                                <div className="pt-6 border-t border-slate-100 flex justify-end">
                                    <Button 
                                        type="button" 
                                        onClick={() => setIsConfirming(true)}
                                        disabled={processing} 
                                        className="min-w-[160px] gap-2 h-11 text-base bg-slate-900 hover:bg-slate-800"
                                    >
                                        {processing ? (
                                            <>
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                Menyimpan...
                                            </>
                                        ) : (
                                            <>
                                                Simpan Perubahan <Save className="w-5 h-5" />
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
                        <AlertDialogTitle>Konfirmasi Pembaruan Job Sheet</AlertDialogTitle>
                        <AlertDialogDescription>
                            Apakah Anda yakin ingin menyimpan perubahan nomor seri Job Sheet ini?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="bg-blue-600 hover:bg-blue-700 text-white">
                            Ya, Simpan Perubahan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
