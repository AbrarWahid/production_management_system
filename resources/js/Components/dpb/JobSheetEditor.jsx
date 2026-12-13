import { Link } from '@inertiajs/react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { ArrowLeft, CalendarDays, ClipboardList, FileText, Save } from 'lucide-react';
import { Button, buttonVariants } from '@/components/primitives/button';
import { Input } from '@/components/primitives/input';
import { Textarea } from '@/components/primitives/textarea';
import { Calendar } from '@/components/primitives/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/primitives/popover';
import { ConfirmDialog, DocNumber, FormField, FormSection, PageHeader, ProcessRail, StatusBadge } from '@/components/system';
import { cn } from '@/lib/utils';

/** Routing that the backend applies after a Job Sheet is issued (execution_type from the inquiry). */
const ROUTES = {
    inhouse: [
        { key: 'job_sheet', label: 'Job Sheet', owner: 'DPB' },
        { key: 'production', label: 'Produksi Inhouse', owner: 'PPC · Kanban' },
        { key: 'delivery_order', label: 'Surat Jalan', owner: 'Logistik' },
    ],
    outhouse: [
        { key: 'job_sheet', label: 'Job Sheet', owner: 'DPB' },
        { key: 'vendor_po', label: 'PO Vendor', owner: 'Logistik' },
        { key: 'receive', label: 'Penerimaan Barang', owner: 'Logistik' },
        { key: 'delivery_order', label: 'Surat Jalan', owner: 'Logistik' },
    ],
};

const required = <><span aria-hidden="true" className="text-status-danger-fg">*</span><span className="sr-only">(wajib)</span></>;

/**
 * Shared Job Sheet form UI. Create and Edit keep their own useForm state and submit
 * handlers (unchanged); labels follow each page's original wording.
 */
export default function JobSheetEditor({ mode, purchaseOrder, inquiry, isOuthouse, data, setData, errors, processing, submit, isConfirming, setIsConfirming }) {
    const isEdit = mode === 'edit';
    const execution = isOuthouse ? 'outhouse' : 'inhouse';

    return (
        <div className="mx-auto max-w-content space-y-stack px-gutter py-8 pb-40">
            <PageHeader
                eyebrow={<span className="inline-flex flex-wrap items-center gap-2">DPB · {isEdit ? 'Referensi Kontrak Klien' : 'Referensi Kontrak PO'} · <DocNumber value={purchaseOrder.po_number} /></span>}
                title={isEdit ? 'Edit Job Sheet' : 'Terbitkan Job Sheet'}
                description={<>Proyek <span className="font-medium text-ink">{inquiry?.request_type}</span> · Klien <span className="font-medium text-ink">{inquiry?.customer?.name}</span></>}
                actions={
                    <Link href={route('dpb.job-sheets.index')} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
                        <ArrowLeft aria-hidden="true" /> Batal
                    </Link>
                }
            />

            <div className="grid gap-panel-gap lg:grid-cols-12">
                <dl className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:col-span-5">
                    <div className="space-y-1.5 bg-surface p-4">
                        <dt className="eyebrow text-ink-muted">{isEdit ? 'Eksekusi' : 'Metode Eksekusi'}</dt>
                        <dd className="flex flex-wrap items-center gap-2 text-body font-medium text-ink">
                            <StatusBadge domain="executionType" value={execution} />
                            {isOuthouse ? 'VENDOR (OUTHOUSE)' : 'INTERNAL (INHOUSE)'}
                        </dd>
                    </div>
                    <div className="space-y-1.5 bg-surface p-4">
                        <dt className="eyebrow text-ink-muted">No. RFQ</dt>
                        <dd className="text-heading-3"><DocNumber value={inquiry?.document_number} /></dd>
                    </div>
                    {!isEdit && purchaseOrder.document_path && (
                        <div className="bg-surface p-4 sm:col-span-2">
                            <a href={`/storage/${purchaseOrder.document_path}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-md text-body-sm font-medium text-signal underline-offset-4 outline-none hover:underline focus-visible:focus-ring">
                                <FileText aria-hidden="true" className="size-4" /> Lihat Dokumen PO Lampiran
                            </a>
                        </div>
                    )}
                </dl>
                <section aria-labelledby="jalur-title" className="space-y-3 rounded-xl border border-line bg-surface p-5 lg:col-span-7">
                    <h2 id="jalur-title" className="eyebrow text-ink-muted">Jalur setelah diterbitkan · {isOuthouse ? 'Outhouse (Vendor)' : 'Inhouse (Divisi Produksi)'}</h2>
                    <ProcessRail steps={ROUTES[execution]} current="job_sheet" label={`Jalur ${isOuthouse ? 'Outhouse' : 'Inhouse'}`} />
                </section>
            </div>

            <form onSubmit={submit} className="space-y-stack [&_:is(input,textarea,button)]:scroll-mb-40">
                <FormSection
                    index="01"
                    title={isEdit ? 'Edit Surat Perintah Kerja' : 'Penerbitan Surat Perintah Kerja (Job Sheet)'}
                    description={isEdit ? 'Perbarui informasi Surat Perintah Kerja (Job Sheet). (Hanya diizinkan jika status masih Pending).' : 'Lengkapi detail operasional kerja berdasarkan kesepakatan kontrak.'}
                >
                    <div className="grid gap-5 md:grid-cols-2">
                        {isEdit && (
                            <>
                                <FormField id="customer_name" label="Pemesan"><Input value={inquiry?.customer?.name || ''} readOnly /></FormField>
                                <FormField id="po_number" label="No. Order Pembelian (PO)"><Input value={purchaseOrder.po_number || ''} readOnly className="numeric" /></FormField>
                            </>
                        )}
                        <FormField
                            id="job_sheet_number"
                            label={isEdit ? <>No. Pesanan {required}</> : 'No. Job Sheet'}
                            hint={isEdit ? 'Nomor pesanan yang telah di-generate sebelumnya.' : 'Nomor seri unik yang dihasilkan secara otomatis oleh sistem.'}
                            error={errors.job_sheet_number}
                        >
                            <Input value={data.job_sheet_number} onChange={e => setData('job_sheet_number', e.target.value)} readOnly className="numeric" />
                        </FormField>
                        <FormField
                            id="pic"
                            label={isEdit ? <>PIC {required}</> : <>Penanggung Jawab (PIC) {required}</>}
                            hint={isEdit ? undefined : 'Ketikkan nama staf yang ditugaskan sebagai PIC utama proyek ini.'}
                            error={errors.pic}
                        >
                            <Input value={data.pic} onChange={e => setData('pic', e.target.value)} placeholder={isEdit ? 'Nama PIC' : 'Nama lengkap PIC'} required />
                        </FormField>
                        <div className="space-y-2">
                            <p id="delivery_date-label" className="text-body-sm font-medium text-ink">{isEdit ? 'Tanggal Penyerahan' : 'Tenggat Waktu / Delivery'} {required}</p>
                            <Popover>
                                <PopoverTrigger render={
                                    <Button
                                        type="button"
                                        variant="outline"
                                        aria-labelledby="delivery_date-label delivery_date-value"
                                        aria-describedby={[!isEdit && 'delivery_date-hint', errors.delivery_date && 'delivery_date-error'].filter(Boolean).join(' ') || undefined}
                                        aria-invalid={errors.delivery_date ? true : undefined}
                                        className={cn('h-11 w-full justify-start text-left font-normal', !data.delivery_date && 'text-muted-foreground')}
                                    />
                                }>
                                    <CalendarDays aria-hidden="true" />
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
                            {!isEdit && <p id="delivery_date-hint" className="text-caption text-ink-muted">Tentukan batas akhir (deadline) penyerahan hasil produksi.</p>}
                            {errors.delivery_date && <p id="delivery_date-error" role="alert" className="text-body-sm text-status-danger-fg">{errors.delivery_date}</p>}
                        </div>
                        <div className="md:col-span-2">
                            <FormField
                                id="details"
                                label={isEdit ? 'Detail Keterangan' : 'Instruksi Kerja & Detail Tambahan'}
                                hint={isEdit ? undefined : 'Tuliskan instruksi teknis, prioritas, atau catatan penting untuk divisi produksi/vendor.'}
                                error={errors.details}
                            >
                                <Textarea value={data.details} onChange={e => setData('details', e.target.value)} placeholder={isEdit ? 'Informasi detail terkait Surat Perintah Kerja...' : 'Ketik instruksi atau detail operasional di sini...'} rows={4} className="h-auto" />
                            </FormField>
                        </div>
                    </div>
                </FormSection>

                <div className="sticky bottom-3 z-10 flex flex-col gap-3 rounded-xl border border-line bg-surface/95 p-4 shadow-overlay backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <p className="text-body-sm text-ink-secondary">
                        {isEdit ? 'Sistem akan otomatis mengatur mode eksekusi menjadi ' : 'Job Sheet ini akan diteruskan otomatis ke jalur '}
                        <strong className="font-medium text-ink">{isOuthouse ? 'Outhouse (Vendor)' : 'Inhouse (Divisi Produksi)'}</strong>.
                    </p>
                    <Button type="button" size="lg" onClick={() => setIsConfirming(true)} loading={processing} className="h-12 shrink-0 px-6 text-base">
                        {!processing && (isEdit ? <Save aria-hidden="true" /> : <ClipboardList aria-hidden="true" />)}
                        {isEdit ? (processing ? 'Menyimpan...' : 'Simpan Perubahan') : 'Terbitkan Job Sheet Sekarang'}
                    </Button>
                </div>
            </form>

            <ConfirmDialog
                open={isConfirming}
                onOpenChange={(open) => !processing && setIsConfirming(open)}
                title={isEdit ? 'Konfirmasi Pembaruan Job Sheet' : 'Terbitkan Job Sheet?'}
                description={isEdit
                    ? 'Apakah Anda yakin ingin menyimpan perubahan Surat Perintah Kerja ini?'
                    : <>Pastikan data seperti <strong className="font-medium text-ink">PIC</strong> dan <strong className="font-medium text-ink">Tanggal Delivery</strong> sudah tepat. Dokumen Surat Perintah Kerja akan diterbitkan secara resmi ke jalur produksi.</>}
                cancelLabel={isEdit ? 'Batal' : 'Periksa Kembali'}
                confirmLabel={isEdit ? 'Ya, Simpan Perubahan' : 'Ya, Terbitkan'}
                loading={processing}
                onConfirm={() => submit()}
            />
        </div>
    );
}
