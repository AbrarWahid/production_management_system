import { Link } from '@inertiajs/react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { ArrowLeft, Calendar as CalendarIcon, FileText, Save } from 'lucide-react';
import { Button, buttonVariants } from '@/components/primitives/button';
import { Input } from '@/components/primitives/input';
import { Textarea } from '@/components/primitives/textarea';
import { Calendar } from '@/components/primitives/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/primitives/popover';
import { ConfirmDialog, DocNumber, FormField, FormSection, PageHeader, StatusBadge } from '@/components/system';
import { cn } from '@/lib/utils';

const required = <><span aria-hidden="true" className="text-status-danger-fg">*</span><span className="sr-only">(wajib)</span></>;

/**
 * Shared Delivery Order form UI. Create/Edit own useForm state and submit (unchanged).
 * Edit keeps DO number, quantity and description locked exactly as before.
 */
export default function DeliveryOrderEditor({ mode, jobSheet, customerName, poNumber, requestType, data, setData, errors, processing, submit, isConfirming, setIsConfirming }) {
    const isEdit = mode === 'edit';

    return (
        <div className="mx-auto max-w-content space-y-stack px-gutter py-8 pb-40">
            <PageHeader
                eyebrow={<span className="inline-flex flex-wrap items-center gap-2">Logistik · Surat Jalan · Customer: {customerName}</span>}
                title={isEdit ? 'Edit Delivery Order (DO)' : 'Buat Delivery Order (DO)'}
                description={<>Proyek <span className="font-medium text-ink">{requestType}</span></>}
                actions={
                    <>
                        {isEdit && <StatusBadge domain="deliveryOrder" value="delivered" />}
                        <Link href={route('logistik.delivery-orders.index')} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
                            <ArrowLeft aria-hidden="true" /> Kembali
                        </Link>
                    </>
                }
            />

            <dl className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
                {[['Ref SPK', <DocNumber value={jobSheet?.job_sheet_number} />], ['PIC', <span className="font-medium text-ink">{jobSheet?.pic || '-'}</span>], ['No. PO Customer', <DocNumber value={poNumber} />]].map(([label, value]) => (
                    <div key={label} className="space-y-1.5 bg-surface p-4">
                        <dt className="eyebrow text-ink-muted">{label}</dt>
                        <dd className="text-body">{value}</dd>
                    </div>
                ))}
            </dl>

            <form onSubmit={submit} className="space-y-stack [&_:is(input,textarea,button)]:scroll-mb-40">
                <FormSection
                    index="01"
                    title="Informasi Dokumen"
                    description={isEdit ? 'Nomor pengiriman (read-only) dan tanggal pengiriman yang bisa diperbarui.' : 'Nomor seri pengiriman otomatis (bisa diubah bila perlu) dan estimasi tanggal kirim.'}
                >
                    <div className="grid gap-5 md:grid-cols-2">
                        <FormField id="do_number" label={<>Nomor Delivery Order {required}</>} error={isEdit ? undefined : errors.do_number}>
                            {isEdit
                                ? <Input value={data.do_number} readOnly className="numeric" />
                                : <Input value={data.do_number} onChange={e => setData('do_number', e.target.value)} readOnly className="numeric" />}
                        </FormField>
                        <div className="space-y-2">
                            <p id="delivery_date-label" className="text-body-sm font-medium text-ink">Tanggal Pengiriman {required}</p>
                            <Popover>
                                <PopoverTrigger render={
                                    <Button
                                        type="button"
                                        variant="outline"
                                        aria-labelledby="delivery_date-label delivery_date-value"
                                        aria-describedby={errors.delivery_date ? 'delivery_date-error' : undefined}
                                        aria-invalid={errors.delivery_date ? true : undefined}
                                        className={cn('h-11 w-full justify-start text-left font-normal', !data.delivery_date && 'text-muted-foreground')}
                                    />
                                }>
                                    <CalendarIcon aria-hidden="true" />
                                    <span id="delivery_date-value">{data.delivery_date ? format(new Date(data.delivery_date), 'PPP', { locale: idLocale }) : 'Pilih Tanggal'}</span>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar
                                        locale={idLocale}
                                        mode="single"
                                        selected={data.delivery_date ? new Date(data.delivery_date) : undefined}
                                        onSelect={(date) => setData('delivery_date', date ? format(date, 'yyyy-MM-dd') : '')}
                                        initialFocus
                                    />
                                </PopoverContent>
                            </Popover>
                            {errors.delivery_date && <p id="delivery_date-error" role="alert" className="text-body-sm text-status-danger-fg">{errors.delivery_date}</p>}
                        </div>
                    </div>
                </FormSection>

                <FormSection
                    index="02"
                    title={isEdit ? 'Edit Form Surat Jalan' : 'Detail Pengiriman Barang'}
                    description={isEdit
                        ? 'Ubah rincian informasi tanggal atau instruksi pengiriman. Kuantitas dan deskripsi barang tetap dikunci.'
                        : 'Kuantitas, deskripsi rincian barang fisik yang akan diserahterimakan, beserta instruksinya.'}
                >
                    <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                        <FormField id="quantity" label={<>Quantity (Kuantitas) {required}</>} error={isEdit ? undefined : errors.quantity}>
                            {isEdit
                                ? <Input value={data.quantity} readOnly />
                                : <Input value={data.quantity} onChange={e => setData('quantity', e.target.value)} placeholder="Contoh: 5 Box, 10 Pcs, 1 Set" readOnly />}
                        </FormField>
                        <FormField id="description" label={<>Description (Deskripsi Barang) {required}</>} error={isEdit ? undefined : errors.description}>
                            {isEdit
                                ? <Textarea value={data.description} readOnly rows={4} className="h-auto" />
                                : <Textarea value={data.description} onChange={e => setData('description', e.target.value)} placeholder="Rincian deskripsi barang yang dikirim..." rows={4} readOnly className="h-auto" />}
                        </FormField>
                        <div className="md:col-span-2">
                            <FormField id="forwarding_instructions" label="Forwarding Instructions (Opsional)" hint={isEdit ? 'Ubah instruksi pengiriman jika terdapat perubahan armada atau catatan tambahan.' : undefined} error={errors.forwarding_instructions}>
                                <Textarea value={data.forwarding_instructions} onChange={e => setData('forwarding_instructions', e.target.value)} placeholder={isEdit ? 'Instruksi pengiriman...' : 'Instruksi pengiriman (contoh: Jangan dibanting, Via Kurir JNE, dll)...'} rows={3} className="h-auto" />
                            </FormField>
                        </div>
                    </div>
                </FormSection>

                <div className="sticky bottom-3 z-10 flex flex-col gap-3 rounded-xl border border-line bg-surface/95 p-4 shadow-overlay backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div>
                        <p className="eyebrow text-ink-muted">{isEdit ? 'Perbarui Dokumen' : 'Penerbitan Dokumen'}</p>
                        <p className="text-body-sm text-ink-secondary">{isEdit ? 'Perubahan pada Delivery Order ini akan tersimpan ke dalam database.' : 'Data ini akan tersimpan dan siap untuk dicetak sebagai surat jalan resmi pengiriman ke customer.'}</p>
                    </div>
                    <Button type="button" size="lg" onClick={() => setIsConfirming(true)} loading={processing} className="h-12 shrink-0 px-6 text-base">
                        {!processing && (isEdit ? <Save aria-hidden="true" /> : <FileText aria-hidden="true" />)} {isEdit ? 'Simpan Perubahan' : 'Terbitkan Delivery Order'}
                    </Button>
                </div>
            </form>

            <ConfirmDialog
                open={isConfirming}
                onOpenChange={(open) => !processing && setIsConfirming(open)}
                title={isEdit ? 'Simpan Perubahan?' : 'Terbitkan Delivery Order?'}
                description={isEdit
                    ? <>Anda akan memperbarui Delivery Order nomor <strong className="font-medium text-ink">{data.do_number}</strong>. Lanjutkan?</>
                    : <>Pastikan data kuantitas dan deskripsi barang sudah benar. Dokumen Delivery Order dengan nomor <strong className="font-medium text-ink">{data.do_number}</strong> ini akan disimpan secara permanen.</>}
                cancelLabel={isEdit ? 'Batal' : 'Cek Kembali'}
                confirmLabel={isEdit ? 'Ya, Simpan' : 'Ya, Terbitkan'}
                loading={processing}
                onConfirm={() => submit()}
            />
        </div>
    );
}
