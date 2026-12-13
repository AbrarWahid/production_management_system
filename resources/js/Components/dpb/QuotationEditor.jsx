import { Link } from '@inertiajs/react';
import { ArrowLeft, Plus, Send, Trash2 } from 'lucide-react';
import { Button, buttonVariants } from '@/components/primitives/button';
import { Input } from '@/components/primitives/input';
import { Textarea } from '@/components/primitives/textarea';
import { ConfirmDialog, DocNumber, FormField, FormSection, Money, PageHeader, StatusBadge } from '@/components/system';
import { cn } from '@/lib/utils';

const COLS = 'md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_6rem_10rem_9rem_2.75rem]';

function CellError({ id, message }) {
    return message ? <p id={id} role="alert" className="text-caption text-status-danger-fg">{message}</p> : null;
}

function LineItem({ product, index, errors, onChange, onRemove, canRemove }) {
    const key = (field) => `products.${index}.${field}`;
    const id = (field) => `product-${index}-${field}`;
    const invalid = (field) => (errors[key(field)] ? { 'aria-invalid': true, 'aria-describedby': `${id(field)}-error` } : {});
    const label = (text, field) => <label htmlFor={id(field)} className="text-caption font-medium text-ink-secondary md:sr-only">{text}</label>;

    return (
        <li className={cn('grid gap-3 rounded-lg border border-line bg-surface p-4 md:items-start md:gap-3 md:rounded-none md:border-0 md:border-b md:p-3 md:last:border-b-0', COLS)}>
            <div className="space-y-1.5">
                {label('Nama Produk/Layanan', 'name')}
                <Input id={id('name')} value={product.name} onChange={e => onChange(index, 'name', e.target.value)} placeholder="Deskripsi spesifik..." required {...invalid('name')} />
                <CellError id={`${id('name')}-error`} message={errors[key('name')]} />
            </div>
            <div className="space-y-1.5">
                {label('Material', 'material')}
                <Input id={id('material')} value={product.material} onChange={e => onChange(index, 'material', e.target.value)} placeholder="Opsional" {...invalid('material')} />
                <CellError id={`${id('material')}-error`} message={errors[key('material')]} />
            </div>
            <div className="grid grid-cols-2 gap-3 md:contents">
                <div className="space-y-1.5">
                    {label('Qty', 'quantity')}
                    <Input id={id('quantity')} type="number" min="1" inputMode="numeric" value={product.quantity} onChange={e => onChange(index, 'quantity', e.target.value)} required className="numeric text-right" {...invalid('quantity')} />
                    <CellError id={`${id('quantity')}-error`} message={errors[key('quantity')]} />
                </div>
                <div className="space-y-1.5">
                    {label('Harga Satuan (Rp)', 'unit_price')}
                    <div className="relative">
                        <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-body-sm text-ink-muted">Rp</span>
                        <Input id={id('unit_price')} type="number" min="0" inputMode="decimal" value={product.unit_price} onChange={e => onChange(index, 'unit_price', e.target.value)} required className="numeric pl-9 text-right" {...invalid('unit_price')} />
                    </div>
                    <CellError id={`${id('unit_price')}-error`} message={errors[key('unit_price')]} />
                </div>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-line pt-3 md:block md:border-0 md:pt-0">
                <span className="text-caption font-medium text-ink-secondary md:sr-only">Total (Rp)</span>
                <p aria-live="polite" className="numeric text-right text-body font-medium text-ink md:flex md:h-10 md:items-center md:justify-end">{Number(product.total_price).toLocaleString('id-ID')}</p>
                <CellError id={`${id('total_price')}-error`} message={errors[key('total_price')]} />
            </div>
            <div className="flex justify-end md:block">
                <Button type="button" onClick={() => onRemove(index)} variant="ghost" size="icon-lg" disabled={!canRemove} aria-label={`Hapus baris ${index + 1}${product.name ? `: ${product.name}` : ''}`} className="text-ink-muted hover:bg-status-danger-bg hover:text-status-danger-fg">
                    <Trash2 aria-hidden="true" />
                </Button>
            </div>
        </li>
    );
}

/**
 * Shared quotation form UI for Create and Edit. The pages own all state, calculations and
 * submission (unchanged); this component only renders them.
 */
export default function QuotationEditor({
    mode, inquiry, quotation, data, setData, errors, processing, total,
    addProduct, removeProduct, updateProduct, submit, isConfirming, setIsConfirming,
}) {
    const isEdit = mode === 'edit';
    const execution = inquiry.feasibility_status === 'feasible_inhouse' ? 'inhouse' : 'outhouse';

    return (
        <div className="mx-auto max-w-content space-y-stack px-gutter py-8 pb-40">
            <PageHeader
                eyebrow={<span className="inline-flex flex-wrap items-center gap-2">DPB · {isEdit ? 'Edit Penawaran' : 'Kalkulasi Penawaran'} · Ref RFQ <DocNumber value={inquiry.document_number} /></span>}
                title={isEdit ? 'Edit Penawaran (Quotation)' : 'Buat Penawaran (Quotation)'}
                description={<>Pemesan <span className="font-medium text-ink">{inquiry.customer?.name}</span> · {isEdit ? `Proyek: ${inquiry.request_type}` : inquiry.request_type}</>}
                actions={
                    <>
                        {isEdit && <StatusBadge domain="quotation" value={quotation.status} />}
                        <Link href={route('dpb.quotations.index')} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
                            <ArrowLeft aria-hidden="true" /> Kembali
                        </Link>
                    </>
                }
            />

            <dl className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
                <div className="space-y-1.5 bg-surface p-4">
                    <dt className="eyebrow text-ink-muted">{isEdit ? 'Mode Pengerjaan' : 'Metode Pengerjaan'}</dt>
                    <dd className="flex flex-wrap items-center gap-2 text-body font-medium text-ink">
                        <StatusBadge domain="executionType" value={execution} />
                        {execution === 'inhouse' ? (isEdit ? 'INTERNAL (INHOUSE)' : 'Internal (INHOUSE)') : (isEdit ? 'VENDOR (OUTHOUSE)' : 'Vendor (OUTHOUSE)')}
                    </dd>
                </div>
                <div className="space-y-1.5 bg-surface p-4">
                    <dt className="eyebrow text-ink-muted">Nomor Quotation</dt>
                    <dd className="text-heading-3"><DocNumber value={data.quotation_number} /></dd>
                </div>
                <div className="space-y-1.5 bg-surface p-4">
                    <dt className="eyebrow text-ink-muted">Jumlah Baris</dt>
                    <dd className="numeric text-heading-3 text-ink">{data.products.length}</dd>
                </div>
            </dl>

            {isEdit && quotation.status === 'rejected' && (
                <div role="note" className="space-y-1.5 rounded-xl border border-status-danger-line bg-status-danger-bg p-5 text-status-danger-fg">
                    <p className="font-medium">Penawaran Ditolak oleh Customer — Silakan Lakukan Revisi</p>
                    {quotation.rejection_reason && (
                        <p className="text-body-sm"><span className="font-medium">Alasan Penolakan / Catatan Customer:</span> "{quotation.rejection_reason}"</p>
                    )}
                    <p className="text-body-sm">Saat Anda menyimpan perubahan, penawaran ini akan otomatis dikirim ulang ke Customer dengan status Menunggu Persetujuan.</p>
                </div>
            )}

            <form onSubmit={submit} className="space-y-stack [&_:is(input,textarea,button)]:scroll-mb-40">
                <FormSection
                    index="01"
                    title={isEdit ? (quotation.status === 'rejected' ? 'Revisi Quotation / Kalkulasi Harga' : 'Edit Quotation / Kalkulasi Harga') : 'Detail Produk dan Layanan'}
                    description={isEdit
                        ? 'Perbarui daftar produk, catatan, dan syarat pembayaran untuk penawaran ini (Hanya bisa diubah jika belum disetujui Customer).'
                        : 'Rincian produk atau layanan yang akan ditawarkan'}
                    className="lg:grid-cols-1"
                >
                    <div className="md:overflow-hidden md:rounded-lg md:border md:border-line">
                        <div aria-hidden="true" className={cn('hidden gap-3 border-b border-line bg-canvas px-3 py-2.5 text-xs font-medium tracking-wide text-ink-muted md:grid', COLS)}>
                            <span>Nama Produk/Layanan</span><span>Material</span><span className="text-right">Qty</span><span className="text-right">Harga Satuan (Rp)</span><span className="text-right">Total (Rp)</span><span />
                        </div>
                        <ol aria-label="Daftar produk dan layanan" className="space-y-3 md:space-y-0">
                            {data.products.map((product, index) => (
                                <LineItem key={index} product={product} index={index} errors={errors} onChange={updateProduct} onRemove={removeProduct} canRemove={data.products.length > 1} />
                            ))}
                        </ol>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <Button type="button" onClick={addProduct} variant="outline" size="lg">
                            <Plus aria-hidden="true" /> Tambah Baris Layanan
                        </Button>
                        {errors.products && <p role="alert" className="text-body-sm text-status-danger-fg">{errors.products}</p>}
                    </div>
                </FormSection>

                <FormSection index="02" title="Pengaturan Penawaran" description={isEdit ? 'Informasi tambahan dan aturan pembayaran yang akan dilampirkan dalam quotation.' : 'Nomor, syarat pembayaran, dan catatan teknis.'}>
                    <FormField
                        id="quotation_number"
                        label={isEdit ? <>No. Quotation <span aria-hidden="true" className="text-status-danger-fg">*</span><span className="sr-only">(wajib)</span></> : 'Nomor Quotation'}
                        hint={isEdit ? 'Ubah nomor penawaran harga jika terdapat revisi urutan dokumen.' : 'Nomor referensi unik yang dihasilkan secara otomatis oleh sistem.'}
                        error={errors.quotation_number}
                    >
                        <Input value={data.quotation_number} onChange={e => setData('quotation_number', e.target.value)} readOnly={!isEdit} className={cn('numeric', isEdit && 'uppercase placeholder:normal-case')} />
                    </FormField>
                    <FormField id="payment_terms" label="Syarat Pembayaran" hint="Tentukan skema pembayaran (contoh: DP 50%, pelunasan setelah delivery)." error={errors.payment_terms}>
                        <Textarea value={data.payment_terms} onChange={e => setData('payment_terms', e.target.value)} placeholder="Ketik syarat pembayaran di sini..." rows={3} className="h-auto" />
                    </FormField>
                    <FormField id="notes" label="Catatan Tambahan" hint="Informasi spesifikasi teknis, garansi, atau detail toleransi ukuran barang." error={errors.notes}>
                        <Textarea value={data.notes} onChange={e => setData('notes', e.target.value)} placeholder="Ketik catatan tambahan jika ada..." rows={3} className="h-auto" />
                    </FormField>
                </FormSection>

                <div className="sticky bottom-3 z-10 flex flex-col gap-3 rounded-xl border border-brand bg-brand p-4 text-ink-inverse shadow-overlay sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div>
                        <p className="eyebrow text-ink-inverse/75">Grand Total</p>
                        <p aria-live="polite" className="text-display-lg text-ink-inverse"><Money value={total} /></p>
                    </div>
                    <Button type="button" size="lg" onClick={() => setIsConfirming(true)} disabled={data.products.length === 0} loading={processing} className="h-12 bg-surface px-6 text-base text-ink hover:bg-signal-tint">
                        {!processing && <Send aria-hidden="true" />} {isEdit ? 'Simpan Perubahan Quotation' : 'Konfirmasi & Kirim Penawaran'}
                    </Button>
                </div>
            </form>

            <ConfirmDialog
                open={isConfirming}
                onOpenChange={(open) => !processing && setIsConfirming(open)}
                title={isEdit ? 'Simpan Perubahan Quotation?' : 'Kirim Penawaran ke Customer?'}
                description={isEdit
                    ? 'Apakah Anda yakin ingin menyimpan perubahan pada dokumen penawaran harga ini?'
                    : <>Pastikan detail kalkulasi harga dan syarat pembayaran telah sesuai. Penawaran dengan total nilai <strong className="font-medium text-ink">Rp {total.toLocaleString('id-ID')}</strong> akan dikirimkan kepada <strong className="font-medium text-ink">{inquiry.customer?.name}</strong>.</>}
                cancelLabel="Cek Kembali"
                confirmLabel={isEdit ? 'Ya, Simpan Perubahan' : 'Ya, Kirim Sekarang'}
                loading={processing}
                onConfirm={() => submit()}
            />
        </div>
    );
}
