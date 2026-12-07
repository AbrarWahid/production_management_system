import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Loader2, CheckCircle2, XCircle, FileText, Banknote, HelpCircle, User } from 'lucide-react';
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
        document: null,
        rejection_reason: ''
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
        <CustomerLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-ink leading-tight">Detail Penawaran Harga</h2>
                    <div className="flex items-center gap-3">
                        <a href={route('quotations.print', quotation.id)} target="_blank" rel="noopener noreferrer">
                            <Button variant="outline" size="sm" className="gap-2 text-primary border-primary/20 hover:bg-primary/10 rounded-xl">
                                <FileText className="w-4 h-4" />
                                Lihat Format Cetak
                            </Button>
                        </a>
                        <Link href={route('quotations.index')}>
                            <Button variant="outline" size="sm" className="gap-2 rounded-xl">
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
                <div className="max-w-6xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Invoice-like Card */}
                    <Card className="border-none shadow-xl rounded-lg overflow-hidden relative bg-surface">
                        {/* Decorative top border */}
                        <div className="h-3 w-full bg-primary" />
                        
                        <CardHeader className="pb-8 pt-10 px-8 sm:px-12 flex flex-col md:flex-row md:justify-between border-b border-line gap-6">
                            <div>
                                <CardTitle className="text-4xl text-ink font-extrabold tracking-tight mb-2">QUOTATION</CardTitle>
                                <CardDescription className="text-base text-ink-muted font-medium">
                                    Dokumen Penawaran Resmi POLMAN
                                </CardDescription>
                                {quotation.quotation_number && (
                                    <div className="mt-5 font-mono text-sm px-4 py-1.5 bg-surface-sunken text-ink-secondary inline-block rounded-lg border border-line shadow-inner font-semibold">
                                        No. {quotation.quotation_number}
                                    </div>
                                )}
                            </div>
                            <div className="text-left md:text-right">
                                <p className="text-sm font-semibold text-ink-muted tracking-wider uppercase mb-2">Status Penawaran</p>
                                {quotation.status === 'pending_customer_approval' && (
                                    <span className="inline-flex items-center px-4 py-2 rounded-xl text-sm font-bold shadow-sm bg-yellow-100 text-yellow-800 border border-yellow-200">
                                        Menunggu Persetujuan
                                    </span>
                                )}
                                {quotation.status === 'approved' && (
                                    <span className="inline-flex items-center px-4 py-2 rounded-xl text-sm font-bold shadow-sm bg-primary/10 text-primary border border-primary/20">
                                        Disetujui
                                    </span>
                                )}
                                {quotation.status === 'rejected' && (
                                    <span className="inline-flex items-center px-4 py-2 rounded-xl text-sm font-bold shadow-sm bg-red-100 text-red-800 border border-status-danger-line">
                                        Ditolak
                                    </span>
                                )}
                            </div>
                        </CardHeader>
                        
                        <CardContent className="p-8 sm:p-12 space-y-12">
                            {/* Proyek Info */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 bg-canvas p-8 rounded-lg border border-line shadow-sm">
                                <div>
                                    <h4 className="text-sm font-semibold text-ink-muted uppercase tracking-wider mb-3 flex items-center gap-2">
                                        <User className="w-4 h-4" /> Ditujukan Kepada
                                    </h4>
                                    <p className="text-ink font-bold text-2xl mb-1">{quotation.inquiry?.customer?.name}</p>
                                    <p className="text-ink-secondary font-medium mt-2"><span className="text-ink-muted">Ref RFQ:</span> {quotation.inquiry?.document_number}</p>
                                    <p className="text-ink-secondary font-medium mt-1"><span className="text-ink-muted">Proyek:</span> {quotation.inquiry?.request_type}</p>
                                </div>
                                <div className="md:text-right">
                                    <h4 className="text-sm font-semibold text-ink-muted uppercase tracking-wider mb-3">Tanggal Terbit</h4>
                                    <p className="text-ink font-bold text-lg bg-surface inline-block px-4 py-2 rounded-xl border border-line shadow-sm">
                                        {new Date(quotation.created_at).toLocaleDateString('id-ID', {
                                            weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
                                        })}
                                    </p>
                                </div>
                            </div>

                            {/* Rincian Produk */}
                            <div>
                                <h4 className="text-sm font-semibold text-ink-muted uppercase tracking-wider mb-4 flex items-center gap-2">
                                    <FileText className="w-4 h-4" /> Rincian Kalkulasi Harga
                                </h4>
                                
                                {quotation.products && quotation.products.length > 0 ? (
                                    <div className="overflow-x-auto border border-line rounded-lg shadow-sm">
                                        <table className="w-full text-sm text-left">
                                            <thead className="text-xs text-ink-muted uppercase bg-canvas border-b border-line">
                                                <tr>
                                                    <th className="px-6 py-5 font-bold w-12">No</th>
                                                    <th className="px-6 py-5 font-bold">Produk / Layanan</th>
                                                    <th className="px-6 py-5 font-bold">Material</th>
                                                    <th className="px-6 py-5 font-bold text-right">Qty</th>
                                                    <th className="px-6 py-5 font-bold text-right">Harga Satuan</th>
                                                    <th className="px-6 py-5 font-bold text-right">Total</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-line bg-surface">
                                                {quotation.products.map((product, index) => (
                                                    <tr key={index} className="hover:bg-primary/5 transition-colors">
                                                        <td className="px-6 py-5 text-ink-muted font-medium">{index + 1}</td>
                                                        <td className="px-6 py-5 font-bold text-ink">{product.name}</td>
                                                        <td className="px-6 py-5 text-ink-secondary font-medium">{product.material || '-'}</td>
                                                        <td className="px-6 py-5 text-ink text-right font-bold">{product.quantity}</td>
                                                        <td className="px-6 py-5 text-ink-secondary text-right font-medium">
                                                            Rp {Number(product.unit_price).toLocaleString('id-ID')}
                                                        </td>
                                                        <td className="px-6 py-5 font-bold text-ink text-right">
                                                            Rp {Number(product.total_price).toLocaleString('id-ID')}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <div className="bg-canvas p-6 rounded-xl border border-line font-mono text-sm text-ink-secondary whitespace-pre-wrap leading-relaxed">
                                        {quotation.calculation_details || "Tidak ada detail produk."}
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-4">
                                {/* Catatan & Pembayaran */}
                                <div className="space-y-6">
                                    {quotation.notes && (
                                        <div>
                                            <h4 className="text-sm font-semibold text-ink-muted uppercase tracking-wider mb-2">Catatan</h4>
                                            <div className="text-ink-secondary font-medium text-sm bg-primary/5 p-5 rounded-lg border border-primary/20 whitespace-pre-wrap leading-relaxed shadow-inner">
                                                {quotation.notes}
                                            </div>
                                        </div>
                                    )}
                                    {quotation.payment_terms && (
                                        <div>
                                            <h4 className="text-sm font-semibold text-ink-muted uppercase tracking-wider mb-2">Syarat Pembayaran</h4>
                                            <div className="text-ink-secondary font-medium text-sm bg-canvas p-5 rounded-lg border border-line whitespace-pre-wrap leading-relaxed shadow-sm">
                                                {quotation.payment_terms}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Total Harga */}
                                <div className="flex flex-col items-end justify-start pt-6 lg:pt-0 lg:border-t-0 border-t border-line">
                                    <div className="bg-canvas text-ink p-8 rounded-lg shadow-sm w-full max-w-sm ml-auto border border-line">
                                        <p className="text-sm font-semibold text-ink-muted uppercase tracking-wider mb-2">Total Penawaran</p>
                                        <div className="flex items-center gap-4 mt-2">
                                            <div className="p-3 bg-surface text-primary rounded-xl shadow-sm border border-line">
                                                <Banknote className="w-8 h-8" />
                                            </div>
                                            <span className="text-3xl font-extrabold tracking-tight text-ink">
                                                Rp {Number(quotation.total_amount).toLocaleString('id-ID')}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Action Buttons (Sticky Footer Style) */}
                    {quotation.status === 'pending_customer_approval' && (
                        <div className="mt-8 p-6 bg-surface shadow-xl shadow-slate-200/50 rounded-lg border border-line flex flex-col md:flex-row items-center justify-between gap-6 sticky bottom-8 z-20">
                            <div className="flex items-center gap-4 w-full md:w-auto">
                                <div className="p-3 rounded-lg shadow-inner shrink-0 bg-primary/10 text-primary">
                                    <HelpCircle className="w-6 h-6" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-ink uppercase tracking-wider mb-0.5">Keputusan Penawaran</p>
                                    <p className="text-xs text-ink-muted">
                                        Tentukan apakah Anda menyetujui atau menolak penawaran harga ini.
                                    </p>
                                </div>
                            </div>
                            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-4 w-full lg:w-auto">
                                <Button 
                                    variant="outline" 
                                    size="lg"
                                    onClick={() => {
                                        setData('status', 'rejected');
                                        setIsConfirmReject(true);
                                    }}
                                    disabled={processing}
                                    className="w-full sm:w-auto h-14 px-8 text-base font-semibold text-status-danger-fg hover:text-status-danger-fg hover:bg-status-danger-bg border-status-danger-line rounded-xl transition-all"
                                >
                                    {processing && data.status === 'rejected' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <XCircle className="w-5 h-5 mr-2" />}
                                    Tolak Penawaran
                                </Button>
                                <Button 
                                    size="lg"
                                    onClick={() => {
                                        setData('status', 'approved');
                                        setIsConfirmApprove(true);
                                    }}
                                    disabled={processing}
                                    className="w-full sm:w-auto h-14 px-8 text-base font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl shadow-md transition-all hover:scale-[1.02] active:scale-95"
                                >
                                    {processing && data.status === 'approved' ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <CheckCircle2 className="w-5 h-5 mr-2" />}
                                    Setujui & Terbitkan PO
                                </Button>
                            </div>
                        </div>
                    )}
                    
                    {/* Status Message (If already acted upon) */}
                    {quotation.status === 'approved' && (
                        <div className="p-6 rounded-lg shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4 bg-primary/5 border border-primary/20 mt-6">
                            <p className="text-primary font-semibold flex items-center gap-3 text-lg">
                                <CheckCircle2 className="w-6 h-6" /> Penawaran ini telah disetujui. Purchase Order (PO) telah diterbitkan.
                            </p>
                            <Link href={route('purchase-orders.index')}>
                                <Button size="lg" className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl font-semibold shadow-sm">
                                    Lihat Purchase Order
                                </Button>
                            </Link>
                        </div>
                    )}
                    {quotation.status === 'rejected' && (
                        <div className="p-6 rounded-lg shadow-sm bg-status-danger-bg border border-red-100 mt-6 space-y-2">
                            <p className="text-red-800 font-semibold flex items-center gap-3 text-lg">
                                <XCircle className="w-6 h-6 shrink-0" /> Anda telah menolak penawaran ini. Menunggu revisi dari tim DPB.
                            </p>
                            {quotation.rejection_reason && (
                                <p className="text-sm text-status-danger-fg pl-9">
                                    <span className="font-semibold">Alasan Penolakan:</span> {quotation.rejection_reason}
                                </p>
                            )}
                        </div>
                    )}
                </div>
            </div>

            <AlertDialog open={isConfirmApprove} onOpenChange={(open) => {
                setIsConfirmApprove(open);
                if (!open) clearErrors();
            }}>
                <AlertDialogContent className="sm:max-w-md rounded-lg">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">Terbitkan Purchase Order (PO)</AlertDialogTitle>
                        <AlertDialogDescription className="text-base leading-relaxed text-ink-secondary mt-2">
                            Anda menyetujui total penawaran harga Rp {Number(quotation.total_amount).toLocaleString('id-ID')}. Silakan isi nomor Purchase Order Anda dan lampirkan dokumen jika ada.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    
                    <div className="py-4 space-y-4">
                        <div className="space-y-2">
                            <label htmlFor="po_number" className="text-sm font-medium">
                                Nomor PO <span className="text-status-danger-fg">*</span>
                            </label>
                            <Input
                                id="po_number"
                                aria-invalid={errors.po_number ? true : undefined}
                                aria-describedby={errors.po_number ? 'po_number-error' : undefined}
                                value={data.po_number}
                                onChange={e => setData('po_number', e.target.value)}
                                placeholder="Cth: PO/2026/08/001"
                                className="w-full"
                            />
                            {errors.po_number && <p id="po_number-error" role="alert" className="text-sm text-status-danger-fg mt-1">{errors.po_number}</p>}
                        </div>
                        <div className="space-y-2">
                            <label htmlFor="document" className="text-sm font-medium">
                                Dokumen PO (Opsional)
                            </label>
                            <Input
                                id="document"
                                aria-invalid={errors.document ? true : undefined}
                                aria-describedby={errors.document ? 'document-error' : undefined}
                                type="file"
                                accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                                onChange={e => setData('document', e.target.files[0])}
                                className="w-full"
                            />
                            {errors.document && <p id="document-error" role="alert" className="text-sm text-status-danger-fg mt-1">{errors.document}</p>}
                            <p className="text-xs text-ink-muted">Format: PDF, Word, atau Gambar (Maks 10MB)</p>
                        </div>
                    </div>

                    <AlertDialogFooter className="mt-6">
                        <AlertDialogCancel disabled={processing} className="rounded-xl h-11 px-6 font-semibold">Batal</AlertDialogCancel>
                        <Button 
                            onClick={() => handleAction('approved')} 
                            disabled={processing} 
                            className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl h-11 px-6 font-semibold"
                        >
                            {processing && data.status === 'approved' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                            Setujui & Terbitkan
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={isConfirmReject} onOpenChange={(open) => {
                setIsConfirmReject(open);
                if (!open) clearErrors();
            }}>
                <AlertDialogContent className="sm:max-w-md rounded-lg">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">Tolak Penawaran (Quotation)?</AlertDialogTitle>
                        <AlertDialogDescription className="text-base leading-relaxed text-ink-secondary mt-2">
                            Tuliskan alasan penolakan atau catatan negosiasi agar tim DPB dapat meninjau dan merevisi penawaran ini.
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <div className="py-4 space-y-2">
                        <label htmlFor="rejection_reason" className="text-sm font-medium text-ink">
                            Alasan Penolakan / Catatan Revisi <span className="text-status-danger-fg">*</span>
                        </label>
                        <Textarea
                            id="rejection_reason"
                                aria-invalid={errors.rejection_reason ? true : undefined}
                                aria-describedby={errors.rejection_reason ? 'rejection_reason-error' : undefined}
                            value={data.rejection_reason}
                            onChange={e => setData('rejection_reason', e.target.value)}
                            placeholder="Contoh: Harga satuan masih di atas budget, mohon peninjauan kembali..."
                            className="w-full min-h-[100px] rounded-xl border-line"
                        />
                        {errors.rejection_reason && <p id="rejection_reason-error" role="alert" className="text-sm text-status-danger-fg mt-1">{errors.rejection_reason}</p>}
                    </div>

                    <AlertDialogFooter className="mt-4">
                        <AlertDialogCancel disabled={processing} className="rounded-xl h-11 px-6 font-semibold">Batal</AlertDialogCancel>
                        <Button
                            onClick={() => handleAction('rejected')}
                            disabled={processing}
                            className="rounded-xl h-11 px-6 font-semibold bg-red-600 hover:bg-red-700 text-white"
                        >
                            {processing && data.status === 'rejected' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                            Ya, Tolak Penawaran
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </CustomerLayout>
    );
}
