import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, ArrowRight, Loader2, ClipboardList, Zap, Save, Calendar as CalendarIcon } from 'lucide-react';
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
import { Field, FieldLabel, FieldGroup, FieldError } from '@/components/ui/field';

export default function Edit({ jobSheet }) {
    const purchaseOrder = jobSheet.purchase_order;

    const { data, setData, patch, processing, errors } = useForm({
        job_sheet_number: jobSheet.job_sheet_number || '',
        pic: jobSheet.pic || '',
        delivery_date: jobSheet.delivery_date || '',
        details: jobSheet.details || ''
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
                <div className="max-w-4xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {/* Ringkasan PO */}
                    <div className="bg-white rounded-3xl p-8 sm:p-10 relative overflow-hidden border border-slate-200 shadow-sm">
                        <div className="absolute top-0 right-0 p-8 opacity-5 text-slate-900 pointer-events-none">
                            <ClipboardList className="w-64 h-64" />
                        </div>
                        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div>
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600 mb-4 shadow-sm">
                                    <span className="w-2 h-2 rounded-full bg-primary animate-pulse shadow-sm shadow-primary/50"></span>
                                    Referensi Kontrak Klien
                                </div>
                                <h3 className="text-4xl font-extrabold mb-3 tracking-tight text-slate-900">PO: {purchaseOrder.po_number}</h3>
                                <p className="text-slate-500 text-base font-medium max-w-xl">Proyek: <span className="text-slate-900">{inquiry?.request_type}</span> &nbsp;&bull;&nbsp; Klien: <span className="text-slate-900">{inquiry?.customer?.name}</span></p>
                            </div>
                            <div className="shrink-0 md:text-right border-t md:border-t-0 md:border-l border-slate-200 pt-4 md:pt-0 md:pl-8">
                                <p className="text-slate-500 text-xs font-semibold tracking-wider uppercase mb-2">Eksekusi</p>
                                <span className="inline-flex items-center px-4 py-1.5 rounded-xl text-sm font-bold shadow-sm bg-primary/10 text-primary border border-primary/20">
                                    {isOuthouse ? 'VENDOR (OUTHOUSE)' : 'INTERNAL (INHOUSE)'}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Form Input Job Sheet */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-6">
                            <CardTitle className="text-xl text-slate-900 flex items-center gap-2">
                                <ClipboardList className="w-5 h-5 text-primary" />
                                Edit Surat Perintah Kerja
                            </CardTitle>
                            <CardDescription>
                                Perbarui informasi Surat Perintah Kerja (Job Sheet). (Hanya diizinkan jika status masih Pending).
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
                                            <p className="text-xs text-slate-500 mt-1">Nomor pesanan yang telah di-generate sebelumnya.</p>
                                            <FieldError>{errors.job_sheet_number}</FieldError>
                                        </Field>

                                        <Field>
                                            <FieldLabel htmlFor="delivery_date">Tanggal Penyerahan <span className="text-red-500">*</span></FieldLabel>
                                            <Popover>
                                                <PopoverTrigger asChild>
                                                    <Button
                                                        variant={"outline"}
                                                        className={cn(
                                                            "w-full text-base rounded-md border-slate-200 justify-start text-left font-normal bg-white hover:bg-slate-50 shadow-sm",
                                                            !data.delivery_date && "text-muted-foreground"
                                                        )}
                                                    >
                                                        <CalendarIcon className="mr-2 h-4 w-4" />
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

                                <div className="p-4 rounded-xl flex gap-3 text-sm bg-primary/10 text-primary border border-primary/20 shadow-sm">
                                    <Zap className="w-5 h-5 shrink-0 text-primary" />
                                    <p>
                                        Sistem akan otomatis mengatur mode eksekusi menjadi <strong>{isOuthouse ? 'Outhouse (Vendor)' : 'Inhouse (Divisi Produksi)'}</strong>.
                                    </p>
                                </div>

                                <div className="pt-6 border-t border-slate-100 flex justify-end">
                                    <Button 
                                        type="button" 
                                        onClick={() => setIsConfirming(true)}
                                        disabled={processing} 
                                        className="min-w-[160px] gap-2 h-11 text-base font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl shadow-md transition-all hover:scale-[1.02] active:scale-95"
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
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">Konfirmasi Pembaruan Job Sheet</AlertDialogTitle>
                        <AlertDialogDescription className="text-base leading-relaxed text-slate-600 mt-2">
                            Apakah Anda yakin ingin menyimpan perubahan Surat Perintah Kerja ini?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6">
                        <AlertDialogCancel disabled={processing} className="rounded-xl h-11 px-6 font-semibold">Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="rounded-xl h-11 px-6 font-semibold bg-primary hover:bg-primary/90 text-primary-foreground">
                            Ya, Simpan Perubahan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
