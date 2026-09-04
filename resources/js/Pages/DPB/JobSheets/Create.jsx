import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { FieldLabel, FieldError } from '@/components/ui/field';
import { ArrowLeft, ArrowRight, Loader2, ClipboardList, Zap, FileText, Briefcase, CalendarDays, User, Building2 } from 'lucide-react';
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
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { useState } from 'react';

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
                <div className="max-w-5xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Header Referensi Kontrak Klien (Premium Dark Card) */}
                    <div className="bg-slate-900 rounded-2xl p-6 sm:p-8 shadow-xl relative overflow-hidden text-white border border-slate-800">
                        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
                            <Briefcase className="w-48 h-48" />
                        </div>
                        <div className="relative z-10 flex flex-col md:flex-row justify-between gap-6">
                            <div>
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 mb-4">
                                    <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse"></span>
                                    Referensi Kontrak PO
                                </div>
                                <h3 className="text-3xl font-bold mb-2 tracking-tight">PO: {purchaseOrder.po_number}</h3>
                                <p className="text-slate-400 text-sm font-medium">Proyek: <span className="text-white">{inquiry?.request_type}</span> &nbsp;&bull;&nbsp; Klien: <span className="text-white">{inquiry?.customer?.name}</span></p>
                                
                                {purchaseOrder.document_path && (
                                    <a 
                                        href={`/storage/${purchaseOrder.document_path}`} 
                                        target="_blank" 
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center text-sm font-medium text-emerald-400 hover:text-emerald-300 hover:bg-emerald-400/10 rounded-full px-3 py-1.5 transition-colors gap-2 mt-4 border border-emerald-400/20"
                                    >
                                        <FileText className="w-4 h-4" /> Lihat Dokumen PO Lampiran
                                    </a>
                                )}
                            </div>
                            <div className="shrink-0 md:text-right border-t md:border-t-0 md:border-l border-slate-700/50 pt-4 md:pt-0 md:pl-8">
                                <p className="text-slate-400 text-xs font-semibold tracking-wider uppercase mb-2">Metode Eksekusi</p>
                                <span className={`inline-flex items-center px-4 py-1.5 rounded-xl text-sm font-bold shadow-sm ${
                                    isOuthouse 
                                        ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' 
                                        : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                }`}>
                                    {isOuthouse ? 'VENDOR (OUTHOUSE)' : 'INTERNAL (INHOUSE)'}
                                </span>
                            </div>
                        </div>
                    </div>

                    <form onSubmit={submit} className="space-y-8">
                        {/* Pengaturan Form Job Sheet (Advanced Split Layout) */}
                        <Card className="border-none shadow-sm rounded-2xl overflow-hidden">
                            <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-5">
                                <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                    <ClipboardList className="w-5 h-5 text-primary" />
                                    Penerbitan Surat Perintah Kerja (Job Sheet)
                                </CardTitle>
                                <CardDescription>Lengkapi detail operasional kerja berdasarkan kesepakatan kontrak.</CardDescription>
                            </CardHeader>
                            
                            <CardContent className="p-8">
                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
                                    <div className="lg:col-span-12 space-y-8">
                                        
                                        {/* No Job Sheet */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">No. Job Sheet</FieldLabel>
                                                <p className="text-sm text-slate-500">Nomor seri unik yang dihasilkan secara otomatis oleh sistem.</p>
                                            </div>
                                            <div className="lg:col-span-8">
                                                <Input
                                                    value={data.job_sheet_number}
                                                    onChange={e => setData('job_sheet_number', e.target.value)}
                                                    className="w-full text-base rounded-xl border-slate-200 bg-slate-50 h-12 px-4 shadow-none font-medium text-slate-700"
                                                    readOnly
                                                />
                                                <FieldError className="mt-2">{errors.job_sheet_number}</FieldError>
                                            </div>
                                        </div>

                                        <div className="border-t border-slate-100" />
                                        
                                        {/* Person in Charge */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Penanggung Jawab (PIC) <span className="text-red-500">*</span></FieldLabel>
                                                <p className="text-sm text-slate-500">Ketikkan nama staf yang ditugaskan sebagai PIC utama proyek ini.</p>
                                            </div>
                                            <div className="lg:col-span-8 relative">
                                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                                    <User className="h-5 w-5 text-slate-400" />
                                                </div>
                                                <Input
                                                    id="pic"
                                                    value={data.pic}
                                                    onChange={e => setData('pic', e.target.value)}
                                                    placeholder="Nama lengkap PIC"
                                                    className="w-full text-base rounded-xl border-slate-200 focus:ring-primary focus:border-primary h-12 pl-11 shadow-sm"
                                                    required
                                                />
                                                <FieldError className="mt-2">{errors.pic}</FieldError>
                                            </div>
                                        </div>

                                        <div className="border-t border-slate-100" />
                                        
                                        {/* Delivery Date */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Tenggat Waktu / Delivery <span className="text-red-500">*</span></FieldLabel>
                                                <p className="text-sm text-slate-500">Tentukan batas akhir (deadline) penyerahan hasil produksi.</p>
                                            </div>
                                            <div className="lg:col-span-8 relative">
                                                <Popover>
                                                    <PopoverTrigger asChild>
                                                        <Button
                                                            variant={"outline"}
                                                            className={cn(
                                                                "w-full text-base rounded-xl border-slate-200 justify-start text-left font-normal bg-white hover:bg-slate-50 h-12 shadow-sm",
                                                                !data.delivery_date && "text-muted-foreground"
                                                            )}
                                                        >
                                                            <CalendarDays className="mr-2 h-5 w-5 text-slate-400" />
                                                            {data.delivery_date ? format(new Date(data.delivery_date), "PPP") : <span>Pilih Tanggal</span>}
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-auto p-0 rounded-xl" align="start">
                                                        <Calendar
                                                            mode="single"
                                                            selected={data.delivery_date ? new Date(data.delivery_date) : undefined}
                                                            onSelect={(date) => setData('delivery_date', date ? format(date, 'yyyy-MM-dd') : '')}
                                                            initialFocus
                                                        />
                                                    </PopoverContent>
                                                </Popover>
                                                <FieldError className="mt-2">{errors.delivery_date}</FieldError>
                                            </div>
                                        </div>

                                        <div className="border-t border-slate-100" />
                                        
                                        {/* Detail Keterangan */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Instruksi Kerja & Detail Tambahan</FieldLabel>
                                                <p className="text-sm text-slate-500">Tuliskan instruksi teknis, prioritas, atau catatan penting untuk divisi produksi/vendor.</p>
                                            </div>
                                            <div className="lg:col-span-8">
                                                <Textarea
                                                    id="details"
                                                    value={data.details}
                                                    onChange={e => setData('details', e.target.value)}
                                                    placeholder="Ketik instruksi atau detail operasional di sini..."
                                                    className="w-full text-base rounded-xl border-slate-200 focus:ring-primary focus:border-primary px-4 py-4 shadow-sm min-h-[120px]"
                                                />
                                                <FieldError className="mt-2">{errors.details}</FieldError>
                                            </div>
                                        </div>

                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Action Bar */}
                        <div className="mt-8 p-6 bg-white shadow-xl shadow-slate-200/50 rounded-2xl border border-slate-100 flex flex-col md:flex-row items-center justify-between gap-6 sticky bottom-8 z-20">
                            <div className="flex items-center gap-4 w-full md:w-auto">
                                <div className={`p-3 rounded-2xl shadow-inner shrink-0 ${isOuthouse ? 'bg-purple-100 text-purple-600' : 'bg-blue-100 text-blue-600'}`}>
                                    <Zap className="w-6 h-6" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-slate-900">Alur Sistem Otomatis</p>
                                    <p className="text-xs text-slate-500">
                                        Job Sheet ini akan diteruskan otomatis ke jalur <strong className={isOuthouse ? 'text-purple-600' : 'text-blue-600'}>{isOuthouse ? 'Outhouse (Vendor)' : 'Inhouse (Divisi Produksi)'}</strong>.
                                    </p>
                                </div>
                            </div>
                            <Button 
                                type="button" 
                                onClick={() => setIsConfirming(true)}
                                disabled={processing} 
                                className="w-full md:w-auto h-14 px-10 text-base font-semibold bg-slate-900 hover:bg-slate-800 rounded-xl shadow-md transition-all hover:scale-[1.02] active:scale-95 gap-2"
                            >
                                {processing ? <Loader2 className="w-5 h-5 animate-spin" /> : <ClipboardList className="w-5 h-5" />}
                                Terbitkan Job Sheet Sekarang
                            </Button>
                        </div>
                    </form>
                </div>
            </div>

            {/* Konfirmasi Dialog */}
            <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">Terbitkan Job Sheet?</AlertDialogTitle>
                        <AlertDialogDescription className="text-base leading-relaxed">
                            Pastikan data seperti <strong>PIC</strong> dan <strong>Tanggal Delivery</strong> sudah tepat. Dokumen Surat Perintah Kerja akan diterbitkan secara resmi ke jalur produksi.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6">
                        <AlertDialogCancel disabled={processing} className="rounded-xl h-11 px-6">Periksa Kembali</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="bg-primary hover:bg-primary/90 text-white rounded-xl h-11 px-6">
                            Ya, Terbitkan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
