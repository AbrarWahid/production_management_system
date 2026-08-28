import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, ArrowRight, Loader2, ClipboardList, Zap, FileText } from 'lucide-react';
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
import { Field, FieldLabel, FieldGroup, FieldError } from '@/components/ui/field';

export default function Create({ purchaseOrder, generatedJobSheetNumber }) {
    const { data, setData, post, processing, errors } = useForm({
        job_sheet_number: generatedJobSheetNumber || '',
        pic: '',
        delivery_date: '',
        details: ''
    });

    const [isConfirming, setIsConfirming] = useState(false);

    const submit = (e) => {
        if (e) e.preventDefault();
        post(route('dpb.job-sheets.store', purchaseOrder.id), {
            onFinish: () => setIsConfirming(false)
        });
    };

    const inquiry = purchaseOrder.quotation?.inquiry;
    const isOuthouse = inquiry?.feasibility_status === 'feasible_outhouse';

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Terbitkan Job Sheet</h2>
                    <Link href={route('dpb.job-sheets.index')}>
                        <Button variant="outline" size="sm" className="gap-2">
                            <ArrowLeft className="w-4 h-4" />
                            Batal
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title="Buat Job Sheet" />

            <div className="py-8">
                <div className="max-w-4xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {/* Ringkasan PO */}
                    <Card className="border-none shadow-sm bg-slate-900 text-white">
                        <CardContent className="p-6">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div>
                                    <p className="text-slate-400 text-sm font-medium mb-1">REFERENSI KONTRAK KLIEN</p>
                                    <h3 className="text-xl font-semibold mb-1">PO: {purchaseOrder.po_number}</h3>
                                    <p className="text-slate-300 text-sm mb-1">
                                        Proyek: {inquiry?.request_type} | Klien: {inquiry?.customer?.name}
                                    </p>
                                    {purchaseOrder.document_path && (
                                        <a 
                                            href={`/storage/${purchaseOrder.document_path}`} 
                                            target="_blank" 
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center text-sm font-medium text-emerald-400 hover:text-emerald-300 hover:underline gap-1 mt-1"
                                        >
                                            <FileText className="w-4 h-4" /> Lihat Dokumen PO Lampiran
                                        </a>
                                    )}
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
                                Surat Perintah Kerja
                            </CardTitle>
                            <CardDescription>
                                Lengkapi form berikut untuk menerbitkan Surat Perintah Kerja (Job Sheet).
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-8">
                            <form onSubmit={submit} className="space-y-8">
                                <FieldGroup className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    {/* Kolom 1 */}
                                    <div className="space-y-6">
                                        <Field>
                                            <FieldLabel>Pemesan</FieldLabel>
                                            <Input
                                                type="text"
                                                value={inquiry?.customer?.name || ''}
                                                readOnly
                                                className="bg-slate-50 border-slate-200"
                                            />
                                        </Field>

                                        <Field>
                                            <FieldLabel htmlFor="pic">PIC <span className="text-red-500">*</span></FieldLabel>
                                            <Input
                                                id="pic"
                                                type="text"
                                                value={data.pic}
                                                onChange={(e) => setData('pic', e.target.value)}
                                                placeholder="Nama PIC"
                                                required
                                            />
                                            <FieldError>{errors.pic}</FieldError>
                                        </Field>

                                        <Field>
                                            <FieldLabel>No. RFQ</FieldLabel>
                                            <Input
                                                type="text"
                                                value={inquiry?.document_number || '-'}
                                                readOnly
                                                className="bg-slate-50 border-slate-200"
                                            />
                                        </Field>

                                        <Field>
                                            <FieldLabel>No. Order Pembelian (PO)</FieldLabel>
                                            <Input
                                                type="text"
                                                value={purchaseOrder.po_number || ''}
                                                readOnly
                                                className="bg-slate-50 border-slate-200"
                                            />
                                        </Field>
                                    </div>

                                    {/* Kolom 2 */}
                                    <div className="space-y-6">
                                        <Field>
                                            <FieldLabel htmlFor="job_sheet_number">No. Pesanan <span className="text-red-500">*</span></FieldLabel>
                                            <Input
                                                id="job_sheet_number"
                                                type="text"
                                                value={data.job_sheet_number}
                                                onChange={(e) => setData('job_sheet_number', e.target.value)}
                                                className="font-medium bg-slate-50 border-slate-200"
                                                readOnly
                                            />
                                            <p className="text-xs text-slate-500 mt-1">Dibuat otomatis oleh sistem sesuai tipe layanan, tahun, dan urutan pesanan.</p>
                                            <FieldError>{errors.job_sheet_number}</FieldError>
                                        </Field>

                                        <Field>
                                            <FieldLabel htmlFor="delivery_date">Tanggal Penyerahan <span className="text-red-500">*</span></FieldLabel>
                                            <Input
                                                id="delivery_date"
                                                type="date"
                                                value={data.delivery_date}
                                                onChange={(e) => setData('delivery_date', e.target.value)}
                                                required
                                            />
                                            <FieldError>{errors.delivery_date}</FieldError>
                                        </Field>
                                    </div>
                                </FieldGroup>

                                <Field>
                                    <FieldLabel htmlFor="details">Detail Keterangan</FieldLabel>
                                    <Textarea
                                        id="details"
                                        value={data.details}
                                        onChange={(e) => setData('details', e.target.value)}
                                        placeholder="Informasi detail terkait Surat Perintah Kerja..."
                                        rows={4}
                                    />
                                    <FieldError>{errors.details}</FieldError>
                                </Field>

                                <div className={`p-4 rounded-lg flex gap-3 text-sm ${isOuthouse ? 'bg-purple-50 text-purple-800 border border-purple-100' : 'bg-blue-50 text-blue-800 border border-blue-100'}`}>
                                    <Zap className={`w-5 h-5 shrink-0 ${isOuthouse ? 'text-purple-600' : 'text-blue-600'}`} />
                                    <p>
                                        Sistem akan otomatis mengatur mode eksekusi menjadi <strong>{isOuthouse ? 'Outhouse (Vendor)' : 'Inhouse (Divisi Produksi)'}</strong>.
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
                                                Buat SPK <ArrowRight className="w-5 h-5" />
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
                        <AlertDialogTitle>Konfirmasi Terbitkan Job Sheet</AlertDialogTitle>
                        <AlertDialogDescription>
                            Apakah data Surat Perintah Kerja yang dimasukkan sudah benar? Job Sheet ini akan diteruskan ke Divisi terkait (PPC).
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Periksa Kembali</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                            Ya, Terbitkan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
