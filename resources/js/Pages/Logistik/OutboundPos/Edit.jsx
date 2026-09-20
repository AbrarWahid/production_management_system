import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { FieldLabel, FieldError } from '@/components/ui/field';
import { ArrowLeft, ArrowRight, Loader2, Factory, Truck, CheckCircle2, ChevronDown, FileText, Banknote, Briefcase } from 'lucide-react';
import { useState } from 'react';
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

export default function Edit({ outboundPo, selectedVendor }) {
    const jobSheet = outboundPo.job_sheet;
    const { data, setData, patch, processing, errors } = useForm({
        vendor_id: outboundPo.vendor_id,
        po_number: outboundPo.po_number,
        amount: outboundPo.amount
    });
    
    const [isAlertOpen, setIsAlertOpen] = useState(false);

    const handleFormSubmit = (e) => {
        e.preventDefault();
        // Buka modal konfirmasi terlebih dahulu
        setIsAlertOpen(true);
    };

    const confirmSubmit = () => {
        patch(route('logistik.outbound-pos.update', outboundPo.id));
        setIsAlertOpen(false);
    };

    const inquiry = jobSheet?.purchase_order?.quotation?.inquiry;

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Edit Outbound PO</h2>
                    <Link href={route('logistik.outbound-pos.index')}>
                        <Button variant="outline" size="sm" className="gap-2 rounded-xl">
                            <ArrowLeft className="w-4 h-4" />
                            Kembali
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title="Edit PO Vendor" />

            <div className="py-8">
                <div className="max-w-5xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Header Referensi Job Sheet (Premium Light Card) */}
                    <div className="bg-white rounded-3xl p-8 sm:p-10 relative overflow-hidden border border-slate-200 shadow-sm">
                        <div className="absolute top-0 right-0 p-8 opacity-5 text-slate-900 pointer-events-none">
                            <Briefcase className="w-64 h-64" />
                        </div>
                        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div>
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600 mb-4 shadow-sm">
                                    <span className="w-2 h-2 rounded-full bg-primary animate-pulse shadow-sm shadow-primary/50"></span>
                                    Referensi Job Sheet (Outhouse)
                                </div>
                                <h3 className="text-4xl font-extrabold mb-3 tracking-tight text-slate-900">JS: {jobSheet?.job_sheet_number}</h3>
                                <p className="text-slate-500 text-base font-medium max-w-xl">Proyek: <span className="text-slate-900">{inquiry?.request_type}</span> &nbsp;&bull;&nbsp; Klien Induk: <span className="text-slate-900">{inquiry?.customer?.name}</span></p>
                            </div>
                            <div className="shrink-0 md:text-right border-t md:border-t-0 md:border-l border-slate-200 pt-4 md:pt-0 md:pl-8">
                                <p className="text-slate-500 text-xs font-semibold tracking-wider uppercase mb-2">Status Saat Ini</p>
                                <span className="inline-flex items-center px-4 py-1.5 rounded-xl text-sm font-bold shadow-sm bg-primary/10 text-primary border border-primary/20">
                                    {outboundPo.status === 'pending' ? 'MENUNGGU VENDOR' : 'SELESAI'}
                                </span>
                            </div>
                        </div>
                    </div>

                    <form onSubmit={handleFormSubmit} className="space-y-8">
                        {/* Pengaturan Form Outbound PO (Advanced Split Layout) */}
                        <Card className="border-none shadow-sm rounded-2xl overflow-hidden">
                            <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-5">
                                <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                                    <Truck className="w-5 h-5 text-primary" />
                                    Edit Outbound Purchase Order (PO)
                                </CardTitle>
                                <CardDescription>Ubah detail pemesanan ke pihak ketiga.</CardDescription>
                            </CardHeader>
                            
                            <CardContent className="p-8">
                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
                                    <div className="lg:col-span-12 space-y-8">
                                        
                                        {/* Pilih Vendor */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Mitra Vendor / Subkontraktor</FieldLabel>
                                                <p className="text-sm text-slate-500">Vendor tujuan telah ditetapkan oleh tim DPB pada tahap verifikasi kelayakan (Feasibility Check).</p>
                                            </div>
                                            <div className="lg:col-span-8 relative">
                                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 shadow-inner flex items-center gap-4">
                                                    <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm text-primary">
                                                        <Factory className="h-6 w-6" />
                                                    </div>
                                                    <div>
                                                        <p className="text-sm text-slate-500 font-medium mb-1">Ditetapkan untuk Vendor:</p>
                                                        <p className="text-lg font-bold text-slate-900">{selectedVendor ? selectedVendor.name : 'Vendor Tidak Ditemukan'}</p>
                                                    </div>
                                                </div>
                                                {/* Hidden input for vendor_id */}
                                                <input type="hidden" name="vendor_id" value={data.vendor_id} />
                                                <FieldError className="mt-2">{errors.vendor_id}</FieldError>
                                            </div>
                                        </div>

                                        <div className="border-t border-slate-100" />
                                        
                                        {/* No Seri Outbound PO */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Nomor Seri Outbound PO <span className="text-red-500">*</span></FieldLabel>
                                                <p className="text-sm text-slate-500">Ubah nomor dokumen surat pemesanan resmi jika terdapat revisi.</p>
                                            </div>
                                            <div className="lg:col-span-8 relative">
                                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                                    <FileText className="h-5 w-5 text-slate-400" />
                                                </div>
                                                <Input
                                                    id="po_number"
                                                    type="text"
                                                    value={data.po_number}
                                                    onChange={e => setData('po_number', e.target.value)}
                                                    placeholder="Contoh: PO-OUT/2026/001"
                                                    className="w-full text-base rounded-xl border-slate-200 focus:ring-primary focus:border-primary h-12 pl-11 shadow-sm font-medium uppercase placeholder:normal-case"
                                                    required
                                                />
                                                <FieldError className="mt-2">{errors.po_number}</FieldError>
                                            </div>
                                        </div>

                                        <div className="border-t border-slate-100" />
                                        
                                        {/* Total Nilai Tagihan Vendor */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Total Nilai Penawaran Vendor <span className="text-red-500">*</span></FieldLabel>
                                                <p className="text-sm text-slate-500">Ubah nominal harga kesepakatan produksi yang nantinya ditagihkan oleh Vendor ke Finance.</p>
                                            </div>
                                            <div className="lg:col-span-8 relative">
                                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                                    <span className="text-slate-400 font-semibold text-sm">Rp</span>
                                                </div>
                                                <Input
                                                    id="amount"
                                                    type="number"
                                                    min="0"
                                                    step="1"
                                                    value={data.amount}
                                                    onChange={e => setData('amount', e.target.value)}
                                                    placeholder="0"
                                                    className="w-full text-lg rounded-xl border-slate-200 focus:ring-primary focus:border-primary h-14 pl-12 pr-4 shadow-sm font-bold text-slate-900"
                                                    required
                                                />
                                                <FieldError className="mt-2">{errors.amount}</FieldError>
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
                                    <Banknote className="w-6 h-6" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-slate-900">Pembaruan Data</p>
                                    <p className="text-xs text-slate-500">
                                        Data ini akan otomatis diperbarui juga pada layar tim <strong className="text-primary">Finance</strong>.
                                    </p>
                                </div>
                            </div>
                            <Button 
                                type="submit" 
                                disabled={processing} 
                                className="w-full md:w-auto h-14 px-10 text-base font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl shadow-md transition-all hover:scale-[1.02] active:scale-95 gap-2"
                            >
                                {processing ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                                Simpan Perubahan PO
                            </Button>
                        </div>
                    </form>
                    
                    <AlertDialog open={isAlertOpen} onOpenChange={setIsAlertOpen}>
                        <AlertDialogContent className="rounded-2xl">
                            <AlertDialogHeader>
                                <AlertDialogTitle className="text-xl">Simpan Perubahan Outbound PO?</AlertDialogTitle>
                                <AlertDialogDescription className="text-base mt-2 text-slate-600">
                                    Pastikan <strong>Nomor Seri Outbound PO</strong> dan <strong>Total Nilai Penawaran</strong> sudah diubah dengan benar. Setelah disimpan, data terbaru ini akan diteruskan ke Finance.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="mt-6">
                                <AlertDialogCancel className="rounded-xl font-semibold">Cek Lagi</AlertDialogCancel>
                                <AlertDialogAction onClick={confirmSubmit} className="rounded-xl font-semibold bg-primary hover:bg-primary/90 text-primary-foreground">
                                    Ya, Simpan Perubahan
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
