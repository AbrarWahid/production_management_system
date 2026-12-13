import { Link } from '@inertiajs/react';
import { ArrowLeft, CheckCircle2, Factory, Save } from 'lucide-react';
import { Button, buttonVariants } from '@/components/primitives/button';
import { Input } from '@/components/primitives/input';
import { ConfirmDialog, DocNumber, FormField, FormSection, Money, PageHeader, StatusBadge } from '@/components/system';

const required = <><span aria-hidden="true" className="text-status-danger-fg">*</span><span className="sr-only">(wajib)</span></>;

/**
 * Shared Outbound PO form UI. Create/Edit keep their own useForm state, handleFormSubmit and
 * confirmSubmit (unchanged); the value sent is exactly the `amount` the user entered.
 */
export default function OutboundPoEditor({ mode, jobSheet, inquiry, selectedVendor, status = 'pending', data, setData, errors, processing, handleFormSubmit, confirmSubmit, isAlertOpen, setIsAlertOpen }) {
    const isEdit = mode === 'edit';

    return (
        <div className="mx-auto max-w-content space-y-stack px-gutter py-8 pb-40">
            <PageHeader
                eyebrow={<span className="inline-flex flex-wrap items-center gap-2">Logistik · Referensi Job Sheet (Outhouse) · <DocNumber value={jobSheet?.job_sheet_number} /></span>}
                title={isEdit ? 'Edit Outbound PO' : 'Terbitkan Outbound PO'}
                description={<>Proyek <span className="font-medium text-ink">{inquiry?.request_type}</span> · Klien Induk <span className="font-medium text-ink">{inquiry?.customer?.name}</span></>}
                actions={
                    <>
                        <StatusBadge domain="outboundPo" value={status} />
                        <Link href={route('logistik.outbound-pos.index')} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
                            <ArrowLeft aria-hidden="true" /> Kembali
                        </Link>
                    </>
                }
            />

            <form onSubmit={handleFormSubmit} className="space-y-stack [&_:is(input,button)]:scroll-mb-40">
                <FormSection index="01" title="Mitra Vendor / Subkontraktor" description="Vendor tujuan telah ditetapkan oleh tim DPB pada tahap verifikasi kelayakan (Feasibility Check).">
                    <div className="flex items-center gap-4 rounded-lg border border-line bg-canvas p-4">
                        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-md bg-signal-tint text-signal"><Factory aria-hidden="true" className="size-5" /></span>
                        <div className="min-w-0">
                            <p className="text-caption text-ink-muted">Ditetapkan untuk Vendor:</p>
                            <p className="text-heading-3 text-ink">{selectedVendor ? selectedVendor.name : 'Vendor Tidak Ditemukan'}</p>
                        </div>
                    </div>
                    <input type="hidden" name="vendor_id" value={data.vendor_id} />
                    {errors.vendor_id && <p role="alert" className="text-body-sm text-status-danger-fg">{errors.vendor_id}</p>}
                </FormSection>

                <FormSection index="02" title={isEdit ? 'Edit Outbound Purchase Order (PO)' : 'Penerbitan Outbound Purchase Order (PO)'} description={isEdit ? 'Ubah detail pemesanan ke pihak ketiga.' : 'Tentukan mitra vendor dan detail pemesanan ke pihak ketiga.'}>
                    <div className="grid gap-5 md:grid-cols-2">
                        <FormField
                            id="po_number"
                            label={<>Nomor Seri Outbound PO {required}</>}
                            hint={isEdit ? 'Ubah nomor dokumen surat pemesanan resmi jika terdapat revisi.' : 'Masukkan nomor dokumen surat pemesanan resmi yang Anda terbitkan untuk Vendor.'}
                            error={errors.po_number}
                        >
                            <Input type="text" value={data.po_number} onChange={e => setData('po_number', e.target.value)} placeholder="Contoh: PO-OUT/2026/001" required className="numeric" />
                        </FormField>
                        <div className="space-y-2">
                            <label htmlFor="amount" className="text-body-sm font-medium text-ink">Total Nilai Penawaran Vendor {required}</label>
                            <div className="relative">
                                <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-body-sm text-ink-muted">Rp</span>
                                <Input
                                    id="amount"
                                    type="number"
                                    min="0"
                                    step="1"
                                    inputMode="numeric"
                                    value={data.amount}
                                    onChange={e => setData('amount', e.target.value)}
                                    placeholder="0"
                                    required
                                    aria-invalid={errors.amount ? true : undefined}
                                    aria-describedby={['amount-hint', errors.amount && 'amount-error'].filter(Boolean).join(' ')}
                                    className="numeric h-11 pl-9 text-right"
                                />
                            </div>
                            <p id="amount-hint" className="text-caption text-ink-muted">{isEdit ? 'Ubah nominal harga kesepakatan produksi yang nantinya ditagihkan oleh Vendor ke Finance.' : 'Total harga kesepakatan produksi yang nantinya akan ditagihkan oleh Vendor kepada perusahaan.'}</p>
                            {errors.amount && <p id="amount-error" role="alert" className="text-body-sm text-status-danger-fg">{errors.amount}</p>}
                        </div>
                    </div>
                </FormSection>

                <div className="sticky bottom-3 z-10 flex flex-col gap-3 rounded-xl border border-brand bg-brand p-4 text-ink-inverse shadow-overlay sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div>
                        <p className="eyebrow text-ink-inverse/75">{isEdit ? 'Pembaruan Data' : 'Integrasi Pembayaran'}</p>
                        <p aria-live="polite" className="text-display-lg text-ink-inverse"><Money value={data.amount || 0} /></p>
                        <p className="text-body-sm text-ink-inverse/80">
                            {isEdit ? <>Data ini akan otomatis diperbarui juga pada layar tim <strong className="font-medium text-ink-inverse">Finance</strong>.</> : <>Data ini akan otomatis diteruskan ke antrean <strong className="font-medium text-ink-inverse">Finance Vendor Payment</strong>.</>}
                        </p>
                    </div>
                    <Button type="submit" size="lg" loading={processing} className="h-12 shrink-0 bg-surface px-6 text-base text-ink hover:bg-signal-tint">
                        {!processing && (isEdit ? <Save aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />)} {isEdit ? 'Simpan Perubahan PO' : 'Konfirmasi & Kirim ke Vendor'}
                    </Button>
                </div>
            </form>

            <ConfirmDialog
                open={isAlertOpen}
                onOpenChange={setIsAlertOpen}
                title={isEdit ? 'Simpan Perubahan Outbound PO?' : 'Terbitkan Outbound PO?'}
                description={isEdit
                    ? <>Pastikan <strong className="font-medium text-ink">Nomor Seri Outbound PO</strong> dan <strong className="font-medium text-ink">Total Nilai Penawaran</strong> sudah diubah dengan benar. Setelah disimpan, data terbaru ini akan diteruskan ke Finance.</>
                    : <>Pastikan <strong className="font-medium text-ink">Nomor Seri Outbound PO</strong> dan <strong className="font-medium text-ink">Total Nilai Penawaran</strong> sudah benar. Setelah diterbitkan, data ini akan diteruskan ke Finance untuk pelunasan tagihan.</>}
                cancelLabel="Cek Lagi"
                confirmLabel={isEdit ? 'Ya, Simpan Perubahan' : 'Ya, Terbitkan PO'}
                loading={processing}
                onConfirm={confirmSubmit}
            />
        </div>
    );
}
