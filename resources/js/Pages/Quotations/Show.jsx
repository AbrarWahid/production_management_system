import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Loader2, CheckCircle2, XCircle, FileText, Banknote, HelpCircle } from 'lucide-react';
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

export default function Show({ quotation }) {
    const { post, processing, data, setData, errors, clearErrors } = useForm({
        status: '',
        po_number: '',
        document: null
    });

    const [isConfirmApprove, setIsConfirmApprove] = useState(false);
    const [isConfirmReject, setIsConfirmReject] = useState(false);

    const handleAction = (newStatus) => {
        setData('status', newStatus);
        
        post(route('quotations.status', quotation.id), {
            forceFormData: true,
            onSuccess: () => {
                if (newStatus === 'approved') setIsConfirmApprove(false);
                if (newStatus === 'rejected') setIsConfirmReject(false);
            }
        });
    };

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Detail Penawaran Harga</h2>
                    <div className="flex items-center gap-3">
                        <a href={route('quotations.print', quotation.id)} target="_blank" rel="noopener noreferrer">
                            <Button variant="outline" size="sm" className="gap-2 text-blue-600 border-blue-200 hover:bg-blue-50">
                                <FileText className="w-4 h-4" />
                                Lihat Format Cetak
                            </Button>
                        </a>
                        <Link href={route('quotations.index')}>
                            <Button variant="outline" size="sm" className="gap-2">
                                <ArrowLeft className="w-4 h-4" />
                                Kembali
                            </Button>
                        </Link>
                    </div>
                </div>
            }
        >
            <Head title={`Quotation #${quotation.quotation_number || quotation.id}`} />

            <div className="py-8">
                <div className="max-w-5xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    
                    {/* Invoice-like Card */}
                    <Card className="border-none shadow-md overflow-hidden relative">
                        {/* Decorative top border */}
                        <div className="h-2 w-full bg-primary" />
                        
                        <CardHeader className="pb-8 pt-8 px-8 sm:px-12 flex flex-col md:flex-row md:justify-between border-b border-slate-100 gap-6">
                            <div>
                                <CardTitle className="text-3xl text-slate-900 tracking-tight mb-2">QUOTATION</CardTitle>
                                <CardDescription className="text-base text-slate-500">
                                    Dokumen Penawaran Resmi POLMAN
                                </CardDescription>
                                {quotation.quotation_number && (
                                    <div className="mt-4 font-mono text-sm px-3 py-1 bg-slate-100 text-slate-700 inline-block rounded border border-slate-200">
                                        No. {quotation.quotation_number}
                                    </div>
                                )}
                            </div>
                            <div className="text-left md:text-right">
                                <p className="text-sm font-semibold text-slate-400 tracking-wider uppercase mb-1">Status</p>
                                {quotation.status === 'pending_customer_approval' && (
                                    <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold bg-yellow-100 text-yellow-800">
                                        Menunggu Persetujuan
                                    </span>
                                )}
                                {quotation.status === 'approved' && (
                                    <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold bg-green-100 text-green-800">
                                        Disetujui
                                    </span>
                                )}
                                {quotation.status === 'rejected' && (
                                    <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold bg-red-100 text-red-800">
                                        Ditolak
                                    </span>
                                )}
                            </div>
                        </CardHeader>
                        
                        <CardContent className="p-8 sm:p-12 space-y-10">
                            {/* Proyek Info */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 bg-slate-50 p-6 rounded-xl border border-slate-100">
                                <div>
                                    <h4 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-2">Ditujukan Kepada</h4>
                                    <p className="text-slate-900 font-bold text-lg">{quotation.inquiry?.customer?.name}</p>
                                    <p className="text-slate-600 mt-1">Ref RFQ: {quotation.inquiry?.document_number}</p>
                                    <p className="text-slate-600">Proyek: {quotation.inquiry?.request_type}</p>
                                </div>
                                <div>
                                    <h4 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-2">Tanggal Terbit</h4>
                                    <p className="text-slate-900 font-medium text-lg">
                                        {new Date(quotation.created_at).toLocaleDateString('id-ID', {
                                            weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
                                        })}
                                    </p>
                                </div>
                            </div>

                            {/* Rincian Produk */}
                            <div>
                                <h4 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                                    <FileText className="w-4 h-4" /> Rincian Kalkulasi Harga
                                </h4>
                                
                                {quotation.products && quotation.products.length > 0 ? (
                                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                                        <table className="w-full text-sm text-left">
                                            <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                                                <tr>
                                                    <th className="px-6 py-4 font-semibold w-12">No</th>
                                                    <th className="px-6 py-4 font-semibold">Produk / Layanan</th>
                                                    <th className="px-6 py-4 font-semibold">Material</th>
                                                    <th className="px-6 py-4 font-semibold text-right">Qty</th>
                                                    <th className="px-6 py-4 font-semibold text-right">Harga Satuan</th>
                                                    <th className="px-6 py-4 font-semibold text-right">Total</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {quotation.products.map((product, index) => (
                                                    <tr key={index} className="hover:bg-slate-50/50">
                                                        <td className="px-6 py-4 text-slate-500">{index + 1}</td>
                                                        <td className="px-6 py-4 font-medium text-slate-900">{product.name}</td>
                                                        <td className="px-6 py-4 text-slate-600">{product.material || '-'}</td>
                                                        <td className="px-6 py-4 text-slate-900 text-right">{product.quantity}</td>
                                                        <td className="px-6 py-4 text-slate-600 text-right">
                                                            {Number(product.unit_price).toLocaleString('id-ID')}
                                                        </td>
                                                        <td className="px-6 py-4 font-medium text-slate-900 text-right">
                                                            {Number(product.total_price).toLocaleString('id-ID')}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <div className="bg-slate-50 p-6 rounded-xl border border-slate-100 font-mono text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                                        {quotation.calculation_details || "Tidak ada detail produk."}
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                {/* Catatan & Pembayaran */}
                                <div className="space-y-6">
                                    {quotation.notes && (
                                        <div>
                                            <h4 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-2">Catatan</h4>
                                            <div className="text-slate-600 text-sm bg-blue-50/50 p-4 rounded-lg border border-blue-100/50 whitespace-pre-wrap">
                                                {quotation.notes}
                                            </div>
                                        </div>
                                    )}
                                    {quotation.payment_terms && (
                                        <div>
                                            <h4 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-2">Syarat Pembayaran</h4>
                                            <div className="text-slate-600 text-sm bg-orange-50/50 p-4 rounded-lg border border-orange-100/50 whitespace-pre-wrap">
                                                {quotation.payment_terms}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Total Harga */}
                                <div className="flex flex-col items-end pt-6 lg:pt-0 lg:border-t-0 border-t border-slate-100">
                                    <p className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-2">Total Penawaran</p>
                                    <div className="flex items-center gap-3">
                                        <Banknote className="w-8 h-8 text-primary" />
                                        <span className="text-4xl font-bold text-slate-900 tracking-tight">
                                            Rp {Number(quotation.total_amount).toLocaleString('id-ID')}
                                        </span>
                                    </div>
                                </div>
                            </div>

                        </CardContent>

                        {/* Action Buttons (Only if pending) */}
                        {quotation.status === 'pending_customer_approval' && (
                            <div className="bg-slate-50 p-6 sm:px-12 flex flex-col sm:flex-row items-center justify-end gap-4 border-t border-slate-100">
                                <Button 
                                    variant="outline" 
                                    size="lg"
                                    onClick={() => setIsConfirmReject(true)}
                                    disabled={processing}
                                    className="w-full sm:w-auto text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                                >
                                    {processing && data.status === 'rejected' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <XCircle className="w-4 h-4 mr-2" />}
                                    Tolak Penawaran
                                </Button>
                                <Button 
                                    size="lg"
                                    onClick={() => setIsConfirmApprove(true)}
                                    disabled={processing}
                                    className="w-full sm:w-auto bg-green-600 hover:bg-green-700"
                                >
                                    {processing && data.status === 'approved' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle2 className="w-5 h-5 mr-2" />}
                                    Setujui & Terbitkan PO
                                </Button>
                            </div>
                        )}
                        
                        {/* Status Message (If already acted upon) */}
                        {quotation.status === 'approved' && (
                            <div className="bg-green-50 p-6 flex flex-col sm:flex-row items-center justify-between border-t border-green-100 gap-4">
                                <p className="text-green-800 font-medium flex items-center gap-2">
                                    <CheckCircle2 className="w-5 h-5" /> Penawaran ini telah Anda setujui dan PO telah diterbitkan.
                                </p>
                                <Link href={route('purchase-orders.index')}>
                                    <Button className="bg-emerald-600 hover:bg-emerald-700">
                                        Lihat Purchase Order
                                    </Button>
                                </Link>
                            </div>
                        )}
                        {quotation.status === 'rejected' && (
                            <div className="bg-red-50 p-6 text-center border-t border-red-100">
                                <p className="text-red-800 font-medium flex items-center justify-center gap-2">
                                    <XCircle className="w-5 h-5" /> Penawaran ini telah Anda tolak.
                                </p>
                            </div>
                        )}
                    </Card>
                </div>
            </div>

            <AlertDialog open={isConfirmApprove} onOpenChange={(open) => {
                setIsConfirmApprove(open);
                if (!open) clearErrors();
            }}>
                <AlertDialogContent className="sm:max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Terbitkan Purchase Order (PO)</AlertDialogTitle>
                        <AlertDialogDescription>
                            Anda menyetujui total penawaran harga Rp {Number(quotation.total_amount).toLocaleString('id-ID')}. Silakan isi nomor Purchase Order Anda dan lampirkan dokumen jika ada.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    
                    <div className="py-4 space-y-4">
                        <div className="space-y-2">
                            <label htmlFor="po_number" className="text-sm font-medium">
                                Nomor PO <span className="text-red-500">*</span>
                            </label>
                            <Input
                                id="po_number"
                                value={data.po_number}
                                onChange={e => setData('po_number', e.target.value)}
                                placeholder="Cth: PO/2026/08/001"
                                className="w-full"
                            />
                            {errors.po_number && <p className="text-sm text-red-500 mt-1">{errors.po_number}</p>}
                        </div>
                        <div className="space-y-2">
                            <label htmlFor="document" className="text-sm font-medium">
                                Dokumen PO (Opsional)
                            </label>
                            <Input
                                id="document"
                                type="file"
                                onChange={e => setData('document', e.target.files[0])}
                                className="w-full"
                            />
                            {errors.document && <p className="text-sm text-red-500 mt-1">{errors.document}</p>}
                            <p className="text-xs text-slate-500">Format: PDF, Word, atau Gambar (Maks 10MB)</p>
                        </div>
                    </div>

                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Batal</AlertDialogCancel>
                        <Button 
                            onClick={() => handleAction('approved')} 
                            disabled={processing} 
                            className="bg-green-600 hover:bg-green-700 text-white"
                        >
                            {processing && data.status === 'approved' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                            Setujui & Terbitkan
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={isConfirmReject} onOpenChange={setIsConfirmReject}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Tolak Penawaran (Quotation)?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Apakah Anda yakin ingin menolak penawaran harga ini? Keputusan ini bersifat final dan tidak dapat dibatalkan.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={() => {
                            setIsConfirmReject(false);
                            handleAction('rejected');
                        }} disabled={processing} className="bg-red-600 hover:bg-red-700 text-white">
                            Ya, Tolak Penawaran
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
