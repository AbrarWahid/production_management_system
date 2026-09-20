import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Loader2, Truck, FileText, Calendar as CalendarIcon, Save } from 'lucide-react';
import { FieldLabel, FieldError } from '@/components/ui/field';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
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

export default function Edit({ deliveryOrder }) {
    const jobSheet = deliveryOrder.job_sheet;
    const customerName = jobSheet?.purchase_order?.quotation?.inquiry?.customer?.name || '-';
    const poNumber = jobSheet?.purchase_order?.po_number || '-';
    const requestType = jobSheet?.purchase_order?.quotation?.inquiry?.request_type || '-';

    const { data, setData, patch, processing, errors } = useForm({
        do_number: deliveryOrder.do_number,
        delivery_date: deliveryOrder.delivery_date,
        quantity: deliveryOrder.quantity,
        description: deliveryOrder.description,
        forwarding_instructions: deliveryOrder.forwarding_instructions || ''
    });

    const [isConfirming, setIsConfirming] = useState(false);

    const submit = (e) => {
        if (e) e.preventDefault();
        patch(route('logistik.delivery-orders.update', deliveryOrder.id), {
            onFinish: () => setIsConfirming(false)
        });
    };

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Edit Delivery Order (DO)</h2>
                    <Link href={route('logistik.delivery-orders.index')}>
                        <Button variant="outline" size="sm" className="gap-2 rounded-xl">
                            <ArrowLeft className="w-4 h-4" />
                            Kembali
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title="Edit Delivery Order" />

            <div className="py-8">
                <div className="max-w-5xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Header Referensi Job Sheet (Premium Light Card) */}
                    <div className="bg-white rounded-3xl p-8 sm:p-10 relative overflow-hidden border border-slate-200 shadow-sm">
                        <div className="absolute top-0 right-0 p-8 opacity-5 text-slate-900 pointer-events-none">
                            <Truck className="w-64 h-64" />
                        </div>
                        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div>
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600 mb-4 shadow-sm">
                                    <span className="w-2 h-2 rounded-full bg-primary shadow-sm shadow-primary/50"></span>
                                    Customer: {customerName}
                                </div>
                                <h3 className="text-4xl font-extrabold mb-3 tracking-tight text-slate-900">Proyek: {requestType}</h3>
                                <p className="text-slate-500 text-base font-medium max-w-xl">Ref SPK: <span className="text-slate-900">{jobSheet?.job_sheet_number}</span> &nbsp;&bull;&nbsp; PIC: <span className="text-slate-900">{jobSheet?.pic}</span></p>
                            </div>
                            <div className="shrink-0 md:text-right border-t md:border-t-0 md:border-l border-slate-200 pt-4 md:pt-0 md:pl-8">
                                <p className="text-slate-500 text-xs font-semibold tracking-wider uppercase mb-2">No. PO Customer</p>
                                <span className="inline-flex items-center px-4 py-1.5 rounded-xl text-sm font-bold shadow-sm bg-primary/10 text-primary border border-primary/20">
                                    {poNumber}
                                </span>
                            </div>
                        </div>
                    </div>

                    <form onSubmit={submit} className="space-y-8">
                        <Card className="border-none shadow-sm rounded-2xl overflow-hidden">
                            <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-5">
                                <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                    <FileText className="w-5 h-5 text-primary" />
                                    Edit Form Surat Jalan
                                </CardTitle>
                                <CardDescription>Ubah rincian informasi tanggal atau instruksi pengiriman. Kuantitas dan deskripsi barang tetap dikunci.</CardDescription>
                            </CardHeader>
                            <CardContent className="p-8">
                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
                                    <div className="lg:col-span-12 space-y-8">
                                        
                                        {/* No DO & Tanggal */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Informasi Dokumen</FieldLabel>
                                                <p className="text-sm text-slate-500">Nomor pengiriman (read-only) dan tanggal pengiriman yang bisa diperbarui.</p>
                                            </div>
                                            <div className="lg:col-span-8 space-y-4">
                                                <div>
                                                    <FieldLabel htmlFor="do_number">Nomor Delivery Order <span className="text-red-500">*</span></FieldLabel>
                                                    <Input
                                                        id="do_number"
                                                        value={data.do_number}
                                                        readOnly
                                                        className="mt-1.5 w-full text-base rounded-xl border-slate-200 bg-slate-100 text-slate-700 cursor-not-allowed h-12 shadow-sm font-semibold uppercase"
                                                    />
                                                </div>
                                                <div>
                                                    <FieldLabel htmlFor="delivery_date">Tanggal Pengiriman <span className="text-red-500">*</span></FieldLabel>
                                                    <Popover>
                                                        <PopoverTrigger asChild>
                                                            <Button
                                                                variant={"outline"}
                                                                className={cn(
                                                                    "mt-1.5 w-full text-base rounded-xl border-slate-200 justify-start text-left font-normal bg-white hover:bg-slate-50 h-12 shadow-sm",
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
                                                    <FieldError className="mt-2">{errors.delivery_date}</FieldError>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="border-t border-slate-100" />
                                        
                                        {/* Spesifikasi Pengiriman */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Detail Pengiriman Barang</FieldLabel>
                                                <p className="text-sm text-slate-500">Ubah instruksi pengiriman jika terdapat perubahan armada atau catatan tambahan.</p>
                                            </div>
                                            <div className="lg:col-span-8 space-y-4">
                                                <div>
                                                    <FieldLabel htmlFor="quantity">Quantity (Kuantitas) <span className="text-red-500">*</span></FieldLabel>
                                                    <Input
                                                        id="quantity"
                                                        value={data.quantity}
                                                        readOnly
                                                        className="mt-1.5 w-full text-base rounded-xl border-slate-200 bg-slate-100 text-slate-700 cursor-not-allowed h-12 shadow-sm font-medium"
                                                    />
                                                </div>
                                                <div>
                                                    <FieldLabel htmlFor="description">Description (Deskripsi Barang) <span className="text-red-500">*</span></FieldLabel>
                                                    <Textarea
                                                        id="description"
                                                        value={data.description}
                                                        readOnly
                                                        rows={4}
                                                        className="mt-1.5 rounded-xl border-slate-200 bg-slate-100 text-slate-700 cursor-not-allowed shadow-sm"
                                                    />
                                                </div>
                                                <div>
                                                    <FieldLabel htmlFor="forwarding_instructions">Forwarding Instructions (Opsional)</FieldLabel>
                                                    <Textarea
                                                        id="forwarding_instructions"
                                                        value={data.forwarding_instructions}
                                                        onChange={e => setData('forwarding_instructions', e.target.value)}
                                                        placeholder="Instruksi pengiriman..."
                                                        rows={3}
                                                        className="mt-1.5 rounded-xl border-slate-200 focus:ring-primary focus:border-primary shadow-sm"
                                                    />
                                                    <FieldError className="mt-2">{errors.forwarding_instructions}</FieldError>
                                                </div>
                                            </div>
                                        </div>

                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Action Bar */}
                        <div className="mt-8 p-6 bg-white shadow-xl shadow-slate-200/50 rounded-2xl border border-slate-100 flex flex-col md:flex-row items-center justify-between gap-6 sticky bottom-8 z-20">
                            <div className="flex items-center gap-4 w-full md:w-auto">
                                <div className="p-3 rounded-2xl shadow-inner shrink-0 bg-primary/10 text-primary">
                                    <Save className="w-6 h-6" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-slate-900">Perbarui Dokumen</p>
                                    <p className="text-xs text-slate-500">
                                        Perubahan pada Delivery Order ini akan tersimpan ke dalam database.
                                    </p>
                                </div>
                            </div>
                            <Button 
                                type="button" 
                                onClick={() => setIsConfirming(true)}
                                disabled={processing} 
                                className="w-full md:w-auto h-14 px-10 text-base font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl shadow-md transition-all hover:scale-[1.02] active:scale-95 gap-2"
                            >
                                {processing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                                Simpan Perubahan
                            </Button>
                        </div>
                    </form>
                </div>
            </div>

            <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">Simpan Perubahan?</AlertDialogTitle>
                        <AlertDialogDescription className="text-base mt-2 text-slate-600">
                            Anda akan memperbarui Delivery Order nomor <strong>{data.do_number}</strong>. Lanjutkan?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6">
                        <AlertDialogCancel disabled={processing} className="rounded-xl font-semibold">Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="rounded-xl font-semibold bg-primary hover:bg-primary/90 text-primary-foreground">
                            Ya, Simpan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
