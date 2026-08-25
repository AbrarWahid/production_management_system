import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Loader2, Save, BadgeDollarSign, Paperclip } from 'lucide-react';
import { Field, FieldLabel, FieldError } from '@/components/ui/field';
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

// Fungsi Konversi Angka ke Huruf (Terbilang Bahasa Indonesia)
function terbilang(angka) {
    angka = Math.abs(angka);
    var simpan = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];
    
    if (angka < 12) {
        return simpan[angka];
    } else if (angka < 20) {
        return terbilang(angka - 10) + " belas";
    } else if (angka < 100) {
        return terbilang(Math.floor(angka / 10)) + " puluh " + terbilang(angka % 10);
    } else if (angka < 200) {
        return "seratus " + terbilang(angka - 100);
    } else if (angka < 1000) {
        return terbilang(Math.floor(angka / 100)) + " ratus " + terbilang(angka % 100);
    } else if (angka < 2000) {
        return "seribu " + terbilang(angka - 1000);
    } else if (angka < 1000000) {
        return terbilang(Math.floor(angka / 1000)) + " ribu " + terbilang(angka % 1000);
    } else if (angka < 1000000000) {
        return terbilang(Math.floor(angka / 1000000)) + " juta " + terbilang(angka % 1000000);
    } else if (angka < 1000000000000) {
        return terbilang(Math.floor(angka / 1000000000)) + " milyar " + terbilang(angka % 1000000000);
    } else if (angka < 1000000000000000) {
        return terbilang(Math.floor(angka / 1000000000000)) + " triliun " + terbilang(angka % 1000000000000);
    }
    return "";
}

function toTitleCase(str) {
    return str.replace(/\w\S*/g, (txt) => {
        return txt.charAt(0).toUpperCase() + txt.substring(1).toLowerCase();
    }).trim();
}

export default function Create({ invoice, initialPaymentFor }) {
    const customer = invoice.job_sheet?.purchase_order?.quotation?.inquiry?.customer;
    const customerName = customer?.name || '-';
    
    const [isConfirming, setIsConfirming] = useState(false);
    const [isRejecting, setIsRejecting] = useState(false);

    // Initial converter
    const amountVal = Number(invoice.grand_total);
    const convertedText = amountVal > 0 ? toTitleCase(terbilang(amountVal)) + " Rupiah" : "";

    const { data, setData, post, processing, errors } = useForm({
        received_from: customerName,
        amount_text: convertedText,
        payment_for: initialPaymentFor || '',
        payment_method: invoice.payment_method_preference || '',
        amount: amountVal
    });

    const submit = (e) => {
        if (e) e.preventDefault();
        post(route('finance.receipts.store', invoice.id), {
            onFinish: () => setIsConfirming(false)
        });
    };

    const submitReject = (e) => {
        if (e) e.preventDefault();
        post(route('finance.receipts.reject', invoice.id), {
            onFinish: () => setIsRejecting(false)
        });
    };

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Terbitkan Kuitansi</h2>
                    <Link href={route('finance.receipts.index')}>
                        <Button variant="outline" size="sm" className="gap-2">
                            <ArrowLeft className="w-4 h-4" />
                            Kembali
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title="Buat Kuitansi" />

            <div className="py-8">
                <div className="max-w-4xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    
                    <Card className="border-none shadow-sm relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full -translate-y-32 translate-x-32 blur-3xl" />
                        
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-6">
                            <CardTitle className="text-xl text-slate-900 flex items-center gap-2">
                                <BadgeDollarSign className="w-6 h-6 text-primary" />
                                Form Kuitansi Resmi (Official Receipt)
                            </CardTitle>
                            <CardDescription>
                                Kuitansi ini berlaku sebagai bukti pembayaran yang sah setelah invoice dilunasi oleh pelanggan.
                            </CardDescription>
                        </CardHeader>
                        
                        <CardContent className="pt-8">
                            <form onSubmit={submit} className="space-y-6 relative z-10">
                                
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8 bg-slate-50 p-4 rounded-xl border border-slate-100">
                                    <div className="space-y-1">
                                        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Your Ref. No (PO)</p>
                                        <p className="font-medium text-slate-900">{invoice.job_sheet?.purchase_order?.po_number || '-'}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Our Ref. No (SPK)</p>
                                        <p className="font-medium text-slate-900">{invoice.job_sheet?.job_sheet_number || '-'}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Invoice No.</p>
                                        <p className="font-medium text-slate-900">{invoice.invoice_number}</p>
                                    </div>
                                    {invoice.payment_method_preference && (
                                        <div className="space-y-1">
                                            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Opsi Pembayaran Customer</p>
                                            <div className="flex items-center gap-2">
                                                <p className="font-medium text-slate-900">{invoice.payment_method_preference}</p>
                                                {invoice.payment_proof_path && (
                                                    <a 
                                                        href={`/storage/${invoice.payment_proof_path}`} 
                                                        target="_blank" 
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 underline bg-blue-50 px-2 py-1 rounded"
                                                    >
                                                        <Paperclip className="w-3 h-3" />
                                                        Lihat Bukti
                                                    </a>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <Field>
                                    <FieldLabel htmlFor="received_from">Sudah diterima dari</FieldLabel>
                                    <Input
                                        id="received_from"
                                        value={data.received_from}
                                        readOnly
                                        className="font-medium bg-slate-50 cursor-not-allowed"
                                    />
                                </Field>

                                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                                    <div className="md:col-span-1">
                                        <Field>
                                            <FieldLabel>Nominal Angka</FieldLabel>
                                            <div className="relative">
                                                <span className="absolute left-3 top-2.5 font-medium text-slate-500">Rp</span>
                                                <Input
                                                    type="text"
                                                    value={Number(data.amount).toLocaleString('id-ID')}
                                                    className="pl-10 font-bold bg-slate-50"
                                                    readOnly
                                                />
                                            </div>
                                        </Field>
                                    </div>
                                    
                                    <div className="md:col-span-3">
                                        <Field>
                                            <FieldLabel htmlFor="amount_text">Sejumlah uang (Terbilang)</FieldLabel>
                                            <Input
                                                id="amount_text"
                                                value={data.amount_text}
                                                readOnly
                                                className="italic text-slate-700 bg-slate-50 cursor-not-allowed border-slate-200"
                                            />
                                        </Field>
                                    </div>
                                </div>

                                <Field>
                                    <FieldLabel htmlFor="payment_for">Untuk pembayaran</FieldLabel>
                                    <Textarea
                                        id="payment_for"
                                        value={data.payment_for}
                                        readOnly
                                        rows={3}
                                        className="bg-slate-50 cursor-not-allowed"
                                    />
                                </Field>

                                <Field>
                                    <FieldLabel htmlFor="payment_method">Pembayaran Melalui</FieldLabel>
                                    <Input
                                        id="payment_method"
                                        value={data.payment_method}
                                        readOnly
                                        className="bg-slate-50 cursor-not-allowed"
                                        placeholder="-"
                                    />
                                </Field>

                                <div className="pt-6 border-t border-slate-100 flex items-center justify-between">
                                    <Button 
                                        type="button" 
                                        onClick={() => setIsRejecting(true)}
                                        disabled={processing} 
                                        variant="destructive"
                                        className="h-11 px-8"
                                    >
                                        Tolak Pembayaran
                                    </Button>

                                    <Button 
                                        type="button" 
                                        onClick={() => setIsConfirming(true)}
                                        disabled={processing} 
                                        className="h-11 px-8 bg-slate-900 hover:bg-slate-800 text-white"
                                    >
                                        {processing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                                        Terbitkan Kuitansi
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
                        <AlertDialogTitle>Terbitkan Kuitansi Resmi?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Tindakan ini akan mengonfirmasi bahwa pembayaran sebesar <strong>Rp {Number(data.amount).toLocaleString('id-ID')}</strong> telah diterima dengan sah. Status Invoice terkait secara otomatis akan berubah menjadi <strong>Lunas (Paid)</strong>.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="bg-primary hover:bg-primary/90 text-white">
                            Ya, Terbitkan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={isRejecting} onOpenChange={setIsRejecting}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Tolak Bukti Pembayaran?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Tindakan ini akan membatalkan konfirmasi pembayaran saat ini dan mengubah statusnya menjadi <strong>Gagal</strong>. Customer harus mengunggah ulang bukti pembayaran yang valid.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={submitReject} disabled={processing} className="bg-red-600 hover:bg-red-700 text-white">
                            Ya, Tolak
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
