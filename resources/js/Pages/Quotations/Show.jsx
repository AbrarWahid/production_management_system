import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button, buttonVariants } from '@/components/primitives/button';
import { Input } from '@/components/primitives/input';
import { Textarea } from '@/components/primitives/textarea';
import { ArrowLeft, ArrowRight, CheckCircle2, FileText, Printer, XCircle } from 'lucide-react';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/primitives/alert-dialog';
import { DateText, DocNumber, Money, PageHeader, Section, StatusBadge } from '@/components/system';
import { cn } from '@/lib/utils';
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

    const pending = quotation.status === 'pending_customer_approval';
    const products = quotation.products && quotation.products.length > 0 ? quotation.products : null;
    const req = <><span aria-hidden="true" className="text-status-danger-fg">*</span><span className="sr-only">(wajib)</span></>;
    const fieldError = (key) => errors[key] && <p id={`${key}-error`} role="alert" className="text-body-sm text-status-danger-fg">{errors[key]}</p>;

    return (
        <CustomerLayout>
            <Head title={`Detail Penawaran Harga ${quotation.quotation_number || quotation.id}`} />

            <div className={cn('space-y-stack', pending && 'pb-40 md:pb-0')}>
                <PageHeader
                    eyebrow={<span className="inline-flex flex-wrap items-center gap-2">Langkah 2 · Penawaran · Ref RFQ <DocNumber value={quotation.inquiry?.document_number} /></span>}
                    title="Detail Penawaran Harga"
                    description={<>Untuk <span className="font-medium text-ink">{quotation.inquiry?.customer?.name}</span> · Proyek {quotation.inquiry?.request_type}</>}
                    actions={
                        <>
                            <a href={route('quotations.print', quotation.id)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
                                <Printer aria-hidden="true" /> Cetak
                            </a>
                            <Link href={route('quotations.index')} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
                                <ArrowLeft aria-hidden="true" /> Kembali
                            </Link>
                        </>
                    }
                />

                <dl className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1.5 bg-surface p-4"><dt className="eyebrow text-ink-muted">No. Quotation</dt><dd className="text-heading-3"><DocNumber value={quotation.quotation_number} /></dd></div>
                    <div className="space-y-1.5 bg-surface p-4"><dt className="eyebrow text-ink-muted">Status Penawaran</dt><dd><StatusBadge domain="quotation" value={quotation.status} audience="customer" /></dd></div>
                    <div className="space-y-1.5 bg-surface p-4"><dt className="eyebrow text-ink-muted">Tanggal Terbit</dt><dd className="text-body font-medium text-ink"><DateText value={quotation.created_at} format="long" /></dd></div>
                    <div className="space-y-1.5 bg-surface p-4"><dt className="eyebrow text-ink-muted">Total Penawaran</dt><dd className="text-heading-2 text-ink"><Money value={quotation.total_amount} /></dd></div>
                </dl>

                <Section title="Produk / Layanan" icon={FileText} description="Rincian pekerjaan dan harga yang ditawarkan.">
                    {products ? (
                        <div className="overflow-hidden rounded-lg border border-line bg-surface">
                            <ol className="divide-y divide-line">
                                {products.map((product, index) => (
                                    <li key={index} className="grid gap-3 p-4 sm:grid-cols-[2rem_minmax(0,1fr)_auto] sm:items-start">
                                        <span aria-hidden="true" className="numeric text-body-sm text-ink-muted">{String(index + 1).padStart(2, '0')}</span>
                                        <div className="min-w-0 space-y-1">
                                            <p className="font-medium text-ink">{product.name}</p>
                                            <p className="text-body-sm text-ink-muted">Material: {product.material || '-'} · Qty <span className="numeric">{product.quantity}</span> × <Money value={product.unit_price} /></p>
                                        </div>
                                        <p className="text-right text-body font-medium text-ink"><span className="sr-only">Total baris: </span><Money value={product.total_price} /></p>
                                    </li>
                                ))}
                            </ol>
                            <div className="flex items-center justify-between gap-4 border-t border-line bg-canvas p-4">
                                <span className="font-medium text-ink">Total Penawaran</span>
                                <span className="text-heading-2 text-ink"><Money value={quotation.total_amount} /></span>
                            </div>
                        </div>
                    ) : (
                        <p className="rounded-lg border border-line bg-surface p-4 text-body-sm text-ink-secondary whitespace-pre-line">{quotation.calculation_details || 'Tidak ada detail produk.'}</p>
                    )}
                </Section>

                {(quotation.notes || quotation.payment_terms) && (
                    <div className="grid gap-panel-gap md:grid-cols-2">
                        {quotation.notes && (
                            <section aria-labelledby="catatan" className="space-y-2 rounded-xl border border-line bg-surface p-5">
                                <h2 id="catatan" className="eyebrow text-ink-muted">Catatan</h2>
                                <p className="whitespace-pre-line text-body-sm text-ink">{quotation.notes}</p>
                            </section>
                        )}
                        {quotation.payment_terms && (
                            <section aria-labelledby="syarat" className="space-y-2 rounded-xl border border-line bg-surface p-5">
                                <h2 id="syarat" className="eyebrow text-ink-muted">Syarat Pembayaran</h2>
                                <p className="whitespace-pre-line text-body-sm text-ink">{quotation.payment_terms}</p>
                            </section>
                        )}
                    </div>
                )}

                <section aria-labelledby="keputusan" className="space-y-4 rounded-xl border border-line bg-surface p-5 sm:p-6">
                    <h2 id="keputusan" className="text-heading-3 text-ink">Keputusan Penawaran</h2>

                    {pending && (
                        <>
                            <p className="text-body-sm text-ink-secondary">Tentukan apakah Anda menyetujui atau menolak penawaran harga ini.</p>
                            <ul className="grid gap-3 text-body-sm sm:grid-cols-2">
                                <li className="rounded-lg border border-line bg-canvas p-4"><span className="font-medium text-ink">Setujui:</span> <span className="text-ink-secondary">isi nomor PO Anda (wajib, unik) dan lampirkan dokumen bila ada. PO langsung diteruskan ke tim kami untuk dijadwalkan.</span></li>
                                <li className="rounded-lg border border-line bg-canvas p-4"><span className="font-medium text-ink">Tolak:</span> <span className="text-ink-secondary">tuliskan alasan (wajib) agar tim DPB dapat merevisi penawaran.</span></li>
                            </ul>
                            <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col-reverse gap-2 border-t sm:flex-row sm:gap-3 border-line bg-surface/95 p-3 backdrop-blur-md md:static md:z-auto md:justify-end md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
                                <Button
                                    variant="outline"
                                    size="lg"
                                    className="h-11 w-full sm:w-auto sm:flex-1 md:flex-none"
                                    onClick={() => {
                                        setData('status', 'rejected');
                                        setIsConfirmReject(true);
                                    }}
                                    disabled={processing}
                                >
                                    <XCircle aria-hidden="true" /> Tolak Penawaran
                                </Button>
                                <Button
                                    size="lg"
                                    className="h-11 w-full sm:w-auto sm:flex-1 md:flex-none"
                                    onClick={() => {
                                        setData('status', 'approved');
                                        setIsConfirmApprove(true);
                                    }}
                                    disabled={processing}
                                >
                                    <CheckCircle2 aria-hidden="true" /> Setujui & Terbitkan PO
                                </Button>
                            </div>
                        </>
                    )}

                    {quotation.status === 'approved' && (
                        <div className="flex flex-col gap-4 rounded-lg border border-status-success-line bg-status-success-bg p-4 sm:flex-row sm:items-center sm:justify-between">
                            <p className="flex items-start gap-2 text-body-sm text-status-success-fg"><CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> Penawaran ini telah disetujui. Purchase Order (PO) telah diterbitkan.</p>
                            <Link href={route('purchase-orders.index')} className={buttonVariants({ size: 'lg' })}>Lihat Purchase Order <ArrowRight aria-hidden="true" data-icon="inline-end" /></Link>
                        </div>
                    )}

                    {quotation.status === 'rejected' && (
                        <div className="space-y-2 rounded-lg border border-status-danger-line bg-status-danger-bg p-4 text-body-sm text-status-danger-fg">
                            <p className="flex items-start gap-2"><XCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> Anda telah menolak penawaran ini. Menunggu revisi dari tim DPB.</p>
                            {quotation.rejection_reason && <p><span className="font-medium">Alasan Penolakan:</span> {quotation.rejection_reason}</p>}
                        </div>
                    )}
                </section>
            </div>

            <AlertDialog open={isConfirmApprove} onOpenChange={(open) => {
                setIsConfirmApprove(open);
                if (!open) clearErrors();
            }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Terbitkan Purchase Order (PO)</AlertDialogTitle>
                        <AlertDialogDescription>
                            Anda menyetujui total penawaran harga Rp {Number(quotation.total_amount).toLocaleString('id-ID')}. Silakan isi nomor Purchase Order Anda dan lampirkan dokumen jika ada.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label htmlFor="po_number" className="text-body-sm font-medium text-ink">Nomor PO {req}</label>
                            <Input id="po_number" aria-invalid={errors.po_number ? true : undefined} aria-describedby={errors.po_number ? 'po_number-error' : undefined} value={data.po_number} onChange={e => setData('po_number', e.target.value)} placeholder="Cth: PO/2026/08/001" className="h-11" />
                            {fieldError('po_number')}
                        </div>
                        <div className="space-y-2">
                            <label htmlFor="document" className="text-body-sm font-medium text-ink">Dokumen PO (Opsional)</label>
                            <Input id="document" aria-invalid={errors.document ? true : undefined} aria-describedby={['document-hint', errors.document && 'document-error'].filter(Boolean).join(' ')} type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" onChange={e => setData('document', e.target.files[0])} className="h-11 py-2" />
                            <p id="document-hint" className="text-caption text-ink-muted">Format: PDF, Word, atau Gambar (Maks 10MB)</p>
                            {fieldError('document')}
                        </div>
                        <p className="rounded-md bg-canvas p-3 text-body-sm text-ink-secondary">Setelah diterbitkan, penawaran tidak dapat diubah dan PO Anda langsung diteruskan ke tim kami.</p>
                    </div>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Batal</AlertDialogCancel>
                        <Button onClick={() => handleAction('approved')} disabled={processing} loading={processing && data.status === 'approved'}>
                            Setujui & Terbitkan
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={isConfirmReject} onOpenChange={(open) => {
                setIsConfirmReject(open);
                if (!open) clearErrors();
            }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Tolak Penawaran (Quotation)?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Tuliskan alasan penolakan atau catatan negosiasi agar tim DPB dapat meninjau dan merevisi penawaran ini.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="space-y-2">
                        <label htmlFor="rejection_reason" className="text-body-sm font-medium text-ink">Alasan Penolakan / Catatan Revisi {req}</label>
                        <Textarea id="rejection_reason" aria-invalid={errors.rejection_reason ? true : undefined} aria-describedby={errors.rejection_reason ? 'rejection_reason-error' : undefined} value={data.rejection_reason} onChange={e => setData('rejection_reason', e.target.value)} placeholder="Contoh: Harga satuan masih di atas budget, mohon peninjauan kembali..." rows={4} />
                        {fieldError('rejection_reason')}
                    </div>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Batal</AlertDialogCancel>
                        <Button variant="danger" onClick={() => handleAction('rejected')} disabled={processing} loading={processing && data.status === 'rejected'}>
                            Ya, Tolak Penawaran
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </CustomerLayout>
    );
}
