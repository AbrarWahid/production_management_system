import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { FieldLabel } from '@/components/ui/field';
import { ArrowLeft, Loader2, Save, BadgeDollarSign, Paperclip, CheckCircle2, XCircle, FileText, Banknote, User, Ban } from 'lucide-react';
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
                <div className="max-w-5xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Header Referensi Kuitansi */}
                    <div className="bg-slate-900 rounded-2xl p-6 sm:p-8 shadow-xl relative overflow-hidden text-white">
                        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
                            <BadgeDollarSign className="w-48 h-48" />
                        </div>
                        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div>
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 mb-4">
                                    <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse"></span>
                                    Pembuatan Kuitansi (Official Receipt)
                                </div>
                                <h3 className="text-3xl font-bold mb-2 tracking-tight">Menunggu Verifikasi</h3>
                                <p className="text-slate-400 text-sm font-medium">Customer: <span className="text-white">{customerName}</span></p>
                            </div>
                            <div className="shrink-0 text-left md:text-right border-t md:border-t-0 md:border-l border-slate-700/50 pt-4 md:pt-0 md:pl-8 flex flex-col gap-2">
                                <div>
                                    <p className="text-slate-400 text-xs font-semibold tracking-wider uppercase mb-1">Invoice No.</p>
                                    <span className="inline-flex items-center px-4 py-1.5 rounded-xl text-sm font-bold shadow-sm bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                                        {invoice.invoice_number}
                                    </span>
                                </div>
                                <div>
                                    <p className="text-slate-400 text-xs font-semibold tracking-wider uppercase mb-1">Our Ref (SPK)</p>
                                    <span className="inline-flex items-center px-4 py-1.5 rounded-xl text-sm font-bold shadow-sm bg-purple-500/20 text-purple-300 border border-purple-500/30">
                                        {invoice.job_sheet?.job_sheet_number || '-'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <form onSubmit={submit} className="space-y-8">
                        
                        {/* Informasi Dokumen & Bukti */}
                        <Card className="border-none shadow-sm rounded-2xl overflow-hidden">
                            <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-5">
                                <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                    <FileText className="w-5 h-5 text-primary" />
                                    Data Pembayaran & Bukti
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-8">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                    
                                    <div className="space-y-6">
                                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                                            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Metode Pembayaran Customer</p>
                                            <div className="flex items-center gap-3">
                                                <div className="bg-blue-100 text-blue-600 p-2 rounded-lg">
                                                    <Banknote className="w-5 h-5" />
                                                </div>
                                                <p className="font-bold text-slate-900 text-lg">{invoice.payment_method_preference || '-'}</p>
                                            </div>
                                        </div>

                                        <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-5 space-y-3">
                                            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Bukti Pembayaran (File)</p>
                                            {invoice.dp_proof_path && (
                                                <a 
                                                    href={`/storage/${invoice.dp_proof_path}`} 
                                                    target="_blank" 
                                                    rel="noreferrer"
                                                    className="inline-flex items-center justify-between gap-2 text-sm font-semibold text-amber-800 hover:text-amber-950 bg-white border border-amber-200 shadow-sm px-4 py-2.5 rounded-xl transition-colors w-full"
                                                >
                                                    <span className="inline-flex items-center gap-2">
                                                        <Paperclip className="w-4 h-4" />
                                                        Lihat Bukti 1 (Uang Muka / DP)
                                                    </span>
                                                    <span className="text-xs font-bold text-amber-700">
                                                        Rp {Number(invoice.down_payment || 0).toLocaleString('id-ID')}
                                                    </span>
                                                </a>
                                            )}
                                            {invoice.payment_proof_path ? (
                                                <a 
                                                    href={`/storage/${invoice.payment_proof_path}`} 
                                                    target="_blank" 
                                                    rel="noreferrer"
                                                    className="inline-flex items-center justify-between gap-2 text-sm font-semibold text-blue-700 hover:text-blue-900 bg-white border border-blue-200 shadow-sm px-4 py-2.5 rounded-xl transition-colors w-full"
                                                >
                                                    <span className="inline-flex items-center gap-2">
                                                        <Paperclip className="w-4 h-4" />
                                                        {invoice.dp_proof_path ? 'Lihat Bukti 2 (Pelunasan Sisa)' : 'Lihat Lampiran Bukti'}
                                                    </span>
                                                    <span className="text-xs font-bold text-blue-700">
                                                        Rp {Number(invoice.grand_total || 0).toLocaleString('id-ID')}
                                                    </span>
                                                </a>
                                            ) : (
                                                <div className="text-sm text-slate-500 italic px-2 py-2">
                                                    Tidak ada bukti pelunasan yang dilampirkan (misal: COD).
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    
                                    <div className="space-y-6">
                                        <div className="space-y-2">
                                            <FieldLabel className="text-base font-bold text-slate-900">Sudah diterima dari (Customer)</FieldLabel>
                                            <div className="relative">
                                                <User className="absolute left-4 top-3.5 h-5 w-5 text-slate-400" />
                                                <Input
                                                    value={data.received_from}
                                                    readOnly
                                                    className="w-full text-base font-semibold rounded-xl border-slate-200 bg-slate-50 cursor-not-allowed h-12 pl-11 shadow-sm"
                                                />
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <FieldLabel className="text-base font-bold text-slate-900">Guna Membayar (Payment For)</FieldLabel>
                                            <Textarea
                                                value={data.payment_for}
                                                readOnly
                                                rows={4}
                                                className="w-full text-base rounded-xl border-slate-200 bg-slate-50 cursor-not-allowed px-4 py-3 shadow-sm min-h-[100px]"
                                            />
                                        </div>
                                    </div>

                                </div>
                            </CardContent>
                        </Card>

                        {/* Rincian Nominal */}
                        <Card className="border-none shadow-sm rounded-2xl overflow-hidden">
                            <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-5">
                                <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                    <Banknote className="w-5 h-5 text-primary" />
                                    Rincian Nominal Kuitansi
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-8">
                                <div className="space-y-6">
                                    
                                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                        <div className="lg:col-span-4 space-y-1">
                                            <FieldLabel className="text-base font-bold text-slate-900">Uang Sejumlah (Terbilang)</FieldLabel>
                                            <p className="text-sm text-slate-500">Nilai nominal dalam bentuk huruf teks untuk keperluan legalitas.</p>
                                        </div>
                                        <div className="lg:col-span-8">
                                            <Textarea
                                                value={data.amount_text}
                                                readOnly
                                                rows={2}
                                                className="w-full text-lg font-medium italic text-slate-700 rounded-xl border-slate-200 bg-slate-50 cursor-not-allowed px-4 py-3 shadow-sm"
                                            />
                                        </div>
                                    </div>
                                    
                                    <div className="border-t border-slate-100" />
                                    
                                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                                        <div className="lg:col-span-4 space-y-1">
                                            <FieldLabel className="text-base font-bold text-slate-900">Nominal Angka</FieldLabel>
                                        </div>
                                        <div className="lg:col-span-8">
                                            <div className="relative">
                                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                                    <span className="text-slate-500 font-bold text-xl">Rp</span>
                                                </div>
                                                <Input
                                                    type="text"
                                                    value={Number(data.amount).toLocaleString('id-ID')}
                                                    readOnly
                                                    className="w-full text-2xl font-extrabold rounded-xl border-slate-200 bg-slate-50 cursor-not-allowed h-14 pl-14 shadow-sm text-slate-900"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                </div>
                            </CardContent>
                        </Card>

                        {/* Action Bar */}
                        <div className="mt-8 p-6 lg:p-8 bg-white shadow-xl shadow-slate-200/50 rounded-2xl border border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4 sticky bottom-8 z-20">
                            <Button 
                                type="button" 
                                onClick={() => setIsRejecting(true)}
                                disabled={processing} 
                                variant="destructive"
                                className="w-full sm:w-auto h-12 px-8 font-semibold rounded-xl transition-all"
                            >
                                <XCircle className="w-4 h-4 mr-2" /> Tolak Pembayaran
                            </Button>

                            <Button 
                                type="button" 
                                onClick={() => setIsConfirming(true)}
                                disabled={processing} 
                                className="w-full sm:w-auto h-12 px-8 font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-md shadow-emerald-200 transition-all hover:scale-[1.02] active:scale-95"
                            >
                                {processing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                                Verifikasi & Terbitkan Kuitansi
                            </Button>
                        </div>
                    </form>
                </div>
            </div>

            <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">Terbitkan Kuitansi Resmi?</AlertDialogTitle>
                        <AlertDialogDescription className="text-base leading-relaxed text-slate-600 mt-2">
                            Tindakan ini akan mengonfirmasi bahwa pembayaran sebesar <strong>Rp {Number(data.amount).toLocaleString('id-ID')}</strong> telah diterima dengan sah. Status Invoice terkait secara otomatis akan berubah menjadi <strong>Lunas (Paid)</strong>.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6">
                        <AlertDialogCancel disabled={processing} className="rounded-xl h-11 px-6 font-semibold">Cek Kembali</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="rounded-xl h-11 px-6 font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">
                            Ya, Terbitkan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={isRejecting} onOpenChange={setIsRejecting}>
                <AlertDialogContent className="rounded-2xl border-red-100">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl text-red-600 flex items-center gap-2">
                            <Ban className="w-5 h-5" /> Tolak Bukti Pembayaran?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-base leading-relaxed text-slate-600 mt-2">
                            Tindakan ini akan membatalkan konfirmasi pembayaran saat ini dan mengubah statusnya menjadi <strong>Gagal</strong>. Customer akan diminta untuk mengunggah ulang bukti pembayaran yang valid.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6">
                        <AlertDialogCancel disabled={processing} className="rounded-xl h-11 px-6 font-semibold">Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={submitReject} disabled={processing} className="rounded-xl h-11 px-6 font-semibold bg-red-600 hover:bg-red-700 text-white">
                            Ya, Tolak Pembayaran
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
