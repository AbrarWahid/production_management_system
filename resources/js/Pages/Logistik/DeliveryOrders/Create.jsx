import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Loader2, Truck, FileText } from 'lucide-react';
import { Field, FieldLabel, FieldGroup, FieldError } from '@/components/ui/field';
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

export default function Create({ jobSheet, generatedDoNumber }) {
    const customerName = jobSheet.purchase_order?.quotation?.inquiry?.customer?.name || '-';
    const poNumber = jobSheet.purchase_order?.po_number || '-';
    
    // Default format date YYYY-MM-DD
    const today = new Date().toISOString().split('T')[0];

    const { data, setData, post, processing, errors } = useForm({
        do_number: generatedDoNumber || '',
        delivery_date: today,
        quantity: '',
        description: '',
        forwarding_instructions: ''
    });

    const [isConfirming, setIsConfirming] = useState(false);

    const submit = (e) => {
        if (e) e.preventDefault();
        post(route('logistik.delivery-orders.store', jobSheet.id), {
            onFinish: () => setIsConfirming(false)
        });
    };

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Buat Delivery Order (DO)</h2>
                    <Link href={route('logistik.delivery-orders.index')}>
                        <Button variant="outline" size="sm" className="gap-2">
                            <ArrowLeft className="w-4 h-4" />
                            Kembali
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title="Buat Delivery Order" />

            <div className="py-8">
                <div className="max-w-4xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    
                    {/* Informasi Proyek */}
                    <Card className="border-none shadow-sm bg-slate-900 text-white">
                        <CardContent className="p-6">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div>
                                    <p className="text-slate-400 text-sm font-medium mb-1">PROYEK CUSTOMER</p>
                                    <h3 className="text-xl font-semibold mb-2">{jobSheet.purchase_order?.quotation?.inquiry?.request_type}</h3>
                                    <p className="text-slate-300 text-sm">Ref SPK: {jobSheet.job_sheet_number} | PIC: {jobSheet.pic}</p>
                                </div>
                                <div className="shrink-0 text-right">
                                    <p className="text-slate-400 text-sm font-medium mb-1">CUSTOMER</p>
                                    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                        {customerName}
                                    </span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-6">
                            <CardTitle className="text-xl text-slate-900 flex items-center gap-2">
                                <Truck className="w-5 h-5 text-primary" />
                                Form Surat Jalan (Delivery Order)
                            </CardTitle>
                            <CardDescription>
                                Masukkan rincian barang yang akan dikirim ke customer.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-8">
                            <form onSubmit={submit} className="space-y-6">
                                
                                <FieldGroup className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <Field>
                                        <FieldLabel htmlFor="customer">Nama Pemesan</FieldLabel>
                                        <Input
                                            id="customer"
                                            value={customerName}
                                            className="bg-slate-100 text-slate-600 font-medium"
                                            readOnly
                                        />
                                    </Field>

                                    <Field>
                                        <FieldLabel htmlFor="do_number">No DO <span className="text-red-500">*</span></FieldLabel>
                                        <Input
                                            id="do_number"
                                            value={data.do_number}
                                            onChange={e => setData('do_number', e.target.value)}
                                            className="bg-slate-50 font-medium"
                                            readOnly
                                        />
                                        <FieldError>{errors.do_number}</FieldError>
                                    </Field>

                                    <Field>
                                        <FieldLabel htmlFor="delivery_date">Tanggal Pengiriman <span className="text-red-500">*</span></FieldLabel>
                                        <Input
                                            id="delivery_date"
                                            type="date"
                                            value={data.delivery_date}
                                            onChange={e => setData('delivery_date', e.target.value)}
                                        />
                                        <FieldError>{errors.delivery_date}</FieldError>
                                    </Field>

                                    <Field>
                                        <FieldLabel htmlFor="po_number">No PO (Dari Customer)</FieldLabel>
                                        <Input
                                            id="po_number"
                                            value={poNumber}
                                            className="bg-slate-100 text-slate-600"
                                            readOnly
                                        />
                                    </Field>

                                    <Field>
                                        <FieldLabel htmlFor="ref_no">Our Ref. No (No SPK)</FieldLabel>
                                        <Input
                                            id="ref_no"
                                            value={jobSheet.job_sheet_number}
                                            className="bg-slate-100 text-slate-600 font-medium"
                                            readOnly
                                        />
                                    </Field>

                                    <Field>
                                        <FieldLabel htmlFor="quantity">Quantity (Kuantitas) <span className="text-red-500">*</span></FieldLabel>
                                        <Input
                                            id="quantity"
                                            value={data.quantity}
                                            onChange={e => setData('quantity', e.target.value)}
                                            placeholder="Contoh: 5 Box, 10 Pcs, 1 Set"
                                        />
                                        <FieldError>{errors.quantity}</FieldError>
                                    </Field>
                                </FieldGroup>

                                <FieldGroup className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
                                    <Field>
                                        <FieldLabel htmlFor="description">Description (Deskripsi Barang) <span className="text-red-500">*</span></FieldLabel>
                                        <Textarea
                                            id="description"
                                            value={data.description}
                                            onChange={e => setData('description', e.target.value)}
                                            placeholder="Rincian deskripsi barang yang dikirim..."
                                            rows={5}
                                        />
                                        <FieldError>{errors.description}</FieldError>
                                    </Field>

                                    <Field>
                                        <FieldLabel htmlFor="forwarding_instructions">Forwarding Instructions (Opsional)</FieldLabel>
                                        <Textarea
                                            id="forwarding_instructions"
                                            value={data.forwarding_instructions}
                                            onChange={e => setData('forwarding_instructions', e.target.value)}
                                            placeholder="Instruksi pengiriman (contoh: Jangan dibanting, Via Kurir JNE, dll)..."
                                            rows={5}
                                        />
                                        <FieldError>{errors.forwarding_instructions}</FieldError>
                                    </Field>
                                </FieldGroup>

                                <div className="mt-8 flex items-center justify-end border-t border-slate-100 pt-6">
                                    <Button 
                                        type="button" 
                                        onClick={() => setIsConfirming(true)}
                                        disabled={processing} 
                                        className="h-11 px-8 bg-slate-900 hover:bg-slate-800"
                                    >
                                        {processing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileText className="w-4 h-4 mr-2" />}
                                        Terbitkan Delivery Order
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
                        <AlertDialogTitle>Terbitkan Delivery Order?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Pastikan data kuantitas dan deskripsi barang sudah benar. Dokumen Delivery Order dengan nomor <strong>{data.do_number}</strong> ini akan disimpan secara permanen.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Cek Kembali</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="bg-primary hover:bg-primary/90 text-white">
                            Ya, Terbitkan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
