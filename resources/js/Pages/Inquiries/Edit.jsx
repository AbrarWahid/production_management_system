import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { ArrowLeft, Calendar as CalendarIcon, CheckCircle2, Paperclip, Plus, Trash2 } from 'lucide-react';
import { Button, buttonVariants } from '@/components/primitives/button';
import { Input } from '@/components/primitives/input';
import { Textarea } from '@/components/primitives/textarea';
import { Calendar } from '@/components/primitives/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/primitives/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/primitives/select';
import { ConfirmDialog, DocNumber, FormField, FormSection, PageHeader, StatusBadge } from '@/components/system';
import { cn } from '@/lib/utils';
import { useState } from 'react';

export default function Edit({ inquiry }) {
    const details = inquiry.details || {};
    const { data, setData, post, processing, errors } = useForm({
        _method: 'patch',
        request_type: inquiry.request_type || '',
        details: {
            pemesan: details.pemesan || '',
            kontak: details.kontak || '',
            nama_barang: details.nama_barang || '',
            jumlah: details.jumlah || '',
            berat: details.berat || '',
            target_delivery: details.target_delivery || '',
            keterangan: details.keterangan || '',
            tanggal_pelaksanaan: details.tanggal_pelaksanaan || '',
            terms_of_reference: details.terms_of_reference || '',
            terms_of_payment: details.terms_of_payment || '',
            descriptions: details.descriptions && details.descriptions.length > 0 
                ? details.descriptions 
                : [{ judul: '', deskripsi: '' }]
        },
        attachment: null
    });

    const [isConfirming, setIsConfirming] = useState(false);

    const submit = (e) => {
        if (e) e.preventDefault();
        post(route('inquiries.update', inquiry.id), {
            onFinish: () => setIsConfirming(false),
            forceFormData: true,
        });
    };

    const handleDetailChange = (field, value) => {
        setData('details', { ...data.details, [field]: value });
    };

    const addDescriptionRow = () => {
        setData('details', {
            ...data.details,
            descriptions: [...data.details.descriptions, { judul: '', deskripsi: '' }]
        });
    };

    const removeDescriptionRow = (index) => {
        const newDescriptions = [...data.details.descriptions];
        newDescriptions.splice(index, 1);
        setData('details', { ...data.details, descriptions: newDescriptions });
    };

    const handleDescriptionChange = (index, field, value) => {
        const newDescriptions = [...data.details.descriptions];
        newDescriptions[index][field] = value;
        setData('details', { ...data.details, descriptions: newDescriptions });
    };

    const requestTypes = [
        "Produksi Rekayasa",
        "Konsultasi",
        "Pelatihan"
    ];

    const isProduction = data.request_type === 'Produksi Rekayasa';
    const isService = data.request_type === 'Konsultasi' || data.request_type === 'Pelatihan';
    const req = <><span aria-hidden="true" className="text-status-danger-fg">*</span><span className="sr-only">(wajib)</span></>;
    const err = (key) => errors[key] || errors[`details.${key}`];

    const datePicker = (field, label) => (
        <div className="space-y-2">
            <p id={`${field}-label`} className="text-body-sm font-medium text-ink">{label} {req}</p>
            <Popover>
                <PopoverTrigger render={
                    <Button type="button" variant="outline" aria-labelledby={`${field}-label ${field}-value`} aria-invalid={err(field) ? true : undefined} aria-describedby={err(field) ? `${field}-error` : undefined} className={cn('h-11 w-full justify-start text-left font-normal', !data.details[field] && 'text-muted-foreground')} />
                }>
                    <CalendarIcon aria-hidden="true" />
                    <span id={`${field}-value`}>{data.details[field] ? format(new Date(data.details[field]), 'PPP', { locale: idLocale }) : 'Pilih Tanggal'}</span>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                    <Calendar locale={idLocale} mode="single" selected={data.details[field] ? new Date(data.details[field]) : undefined} onSelect={(date) => handleDetailChange(field, date ? format(date, 'yyyy-MM-dd') : '')} initialFocus />
                </PopoverContent>
            </Popover>
            {err(field) && <p id={`${field}-error`} role="alert" className="text-body-sm text-status-danger-fg">{err(field)}</p>}
        </div>
    );

    const paymentSelect = (
        <div className="space-y-2">
                <p id="terms_of_payment-label" className="text-body-sm font-medium text-ink">{<>Metode Pembayaran {req}</>}</p>
            <Select value={data.details.terms_of_payment} onValueChange={(value) => handleDetailChange('terms_of_payment', value)} required>
                <SelectTrigger id="terms_of_payment" aria-labelledby="terms_of_payment-label" aria-invalid={err('terms_of_payment') ? true : undefined} aria-describedby={err('terms_of_payment') ? 'terms_of_payment-error' : undefined} className="h-11 w-full"><SelectValue placeholder="-- Pilih Pembayaran --" /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="Transfer">Transfer Bank</SelectItem>
                    <SelectItem value="COD">Cash on Delivery (COD)</SelectItem>
                </SelectContent>
            </Select>
        {err('terms_of_payment') && <p id="terms_of_payment-error" role="alert" className="text-body-sm text-status-danger-fg">{err('terms_of_payment')}</p>}
            </div>
    );

    const attachmentField = (label, accept, hint) => (
        <div className="space-y-2">
            <label htmlFor="attachment" className="text-body-sm font-medium text-ink">{label} <span className="font-normal text-ink-muted">(Opsional)</span></label>
            {inquiry.attachment_path && (
                <p className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-canvas p-3 text-body-sm text-ink-secondary">
                    <Paperclip aria-hidden="true" className="size-4" /> Lampiran Lama Tersimpan:
                    <a href={`/storage/${inquiry.attachment_path}`} target="_blank" rel="noreferrer" className="font-medium text-signal underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40">Lihat file</a>
                </p>
            )}
            <Input id="attachment" type="file" accept={accept} onChange={e => setData('attachment', e.target.files[0])} aria-invalid={errors.attachment ? true : undefined} aria-describedby={['attachment-hint', errors.attachment && 'attachment-error'].filter(Boolean).join(' ')} className="h-11 py-2" />
            <p id="attachment-hint" className="text-caption text-ink-muted">{hint}</p>
            {errors.attachment && <p id="attachment-error" role="alert" className="text-body-sm text-status-danger-fg">{errors.attachment}</p>}
        </div>
    );

    return (
        <CustomerLayout>
            <Head title="Edit Inquiry" />

            <form onSubmit={(e) => { e.preventDefault(); if (data.request_type) setIsConfirming(true); }} className="space-y-stack pb-32">
                <PageHeader
                    eyebrow={<span className="inline-flex flex-wrap items-center gap-2">Langkah 1 · Pengajuan · <DocNumber value={inquiry.document_number} placeholder="Draft" /></span>}
                    title="Edit Inquiry (RFQ)"
                    description="Ubah rincian permintaan Anda sebelum DPB memulai tahapan evaluasi."
                    actions={
                        <>
                            <StatusBadge domain="inquiry" value={inquiry.feasibility_status} audience="customer" />
                            <Link href={route('inquiries.index')} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
                                <ArrowLeft aria-hidden="true" /> Kembali
                            </Link>
                        </>
                    }
                />

                <FormSection index="01" title="Tipe Layanan" description="Ubah jenis produk atau layanan jika terdapat kesalahan pemilihan sebelumnya.">
                    <div className="space-y-2">
                <p id="request_type-label" className="text-body-sm font-medium text-ink">{<>Tipe Layanan {req}</>}</p>
                        <Select value={data.request_type} onValueChange={(value) => setData('request_type', value)} required>
                            <SelectTrigger id="request_type" aria-labelledby="request_type-label" aria-invalid={errors.request_type ? true : undefined} aria-describedby={errors.request_type ? 'request_type-error' : undefined} className="h-11 w-full"><SelectValue placeholder="-- Pilih Tipe Layanan --" /></SelectTrigger>
                            <SelectContent>
                                {requestTypes.map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    {errors.request_type && <p id="request_type-error" role="alert" className="text-body-sm text-status-danger-fg">{errors.request_type}</p>}
            </div>
                </FormSection>

                {isProduction && (
                    <>
                        <FormSection index="02" title="Informasi Klien / Pemesan" description="Data institusi atau individu yang mengajukan permohonan produksi.">
                            <div className="grid gap-5 md:grid-cols-2">
                                <FormField id="pemesan" label={<>Nama Lengkap / Instansi {req}</>} error={err('pemesan')}>
                                    <Input value={data.details.pemesan} onChange={e => handleDetailChange('pemesan', e.target.value)} placeholder="Contoh: PT Bangun Persada" required />
                                </FormField>
                                <FormField id="kontak" label={<>Kontak Pemesan (No.Telp/Email) {req}</>} error={err('kontak')}>
                                    <Input value={data.details.kontak} onChange={e => handleDetailChange('kontak', e.target.value)} placeholder="Contoh: 08123456789 / admin@bangun.co.id" required />
                                </FormField>
                            </div>
                        </FormSection>

                        <FormSection index="03" title="Spesifikasi Pekerjaan" description="Detail spesifikasi objek yang akan diproduksi.">
                            <div className="grid gap-5 md:grid-cols-2">
                                <div className="md:col-span-2">
                                    <FormField id="nama_barang" label={<>Nama Barang {req}</>} error={err('nama_barang')}>
                                        <Input value={data.details.nama_barang} onChange={e => handleDetailChange('nama_barang', e.target.value)} placeholder="Masukkan Nama Barang" required />
                                    </FormField>
                                </div>
                                <FormField id="jumlah" label={<>Jumlah {req}</>} error={err('jumlah')}>
                                    <Input type="number" inputMode="numeric" value={data.details.jumlah} onChange={e => handleDetailChange('jumlah', e.target.value)} placeholder="Jumlah Unit" required className="numeric" />
                                </FormField>
                                <FormField id="berat" label={<>Berat (kg) {req}</>} error={err('berat')}>
                                    <Input type="number" inputMode="decimal" step="any" value={data.details.berat} onChange={e => handleDetailChange('berat', e.target.value)} placeholder="Estimasi Berat" required className="numeric" />
                                </FormField>
                                {datePicker('target_delivery', 'Target Delivery')}
                                {paymentSelect}
                                <div className="md:col-span-2">
                                    <FormField id="keterangan" label="Keterangan / Informasi Lanjutan" error={err('keterangan')}>
                                        <Textarea rows={4} value={data.details.keterangan} onChange={e => handleDetailChange('keterangan', e.target.value)} placeholder="Deskripsi tambahan atau catatan khusus untuk pesanan ini..." className="h-auto" />
                                    </FormField>
                                </div>
                                <div className="md:col-span-2">
                                    {attachmentField('Unggah Gambar Kerja (Pengganti)', '.pdf,.doc,.docx,.xls,.xlsx,.zip,.rar,.png,.jpg,.jpeg', 'Kosongkan jika tidak ingin mengganti file. Format: PDF, Gambar, ZIP (Maks. 10MB)')}
                                </div>
                            </div>
                        </FormSection>
                    </>
                )}

                {isService && (
                    <>
                        <FormSection index="02" title="Informasi Pemesan / Instansi" description="Data individu atau instansi yang akan melakukan kegiatan.">
                            <div className="grid gap-5 md:grid-cols-2">
                                <FormField id="pemesan" label={<>Nama Pemesan / Instansi {req}</>} error={err('pemesan')}>
                                    <Input value={data.details.pemesan} onChange={e => handleDetailChange('pemesan', e.target.value)} placeholder="Nama instansi atau perorangan" required />
                                </FormField>
                                {data.request_type === 'Pelatihan' && datePicker('tanggal_pelaksanaan', 'Tanggal Pelaksanaan')}
                                {paymentSelect}
                            </div>
                        </FormSection>

                        <FormSection index="03" title="Spesifikasi Kegiatan" description="Detail referensi, deskripsi layanan, serta dokumen pendukung.">
                            {data.request_type === 'Pelatihan' && (
                                <FormField id="terms_of_reference" label={<>Terms of References / Materi {req}</>} error={err('terms_of_reference')}>
                                    <Textarea rows={4} value={data.details.terms_of_reference} onChange={e => handleDetailChange('terms_of_reference', e.target.value)} placeholder="Referensi kegiatan..." required className="h-auto" />
                                </FormField>
                            )}

                            <fieldset className="space-y-3">
                                <legend className="flex w-full flex-wrap items-center justify-between gap-3 text-body-sm font-medium text-ink">
                                    <span>Tabel Rincian Kebutuhan {req}</span>
                                </legend>
                                <ol className="space-y-3">
                                    {data.details.descriptions.map((desc, idx) => (
                                        <li key={idx} className="grid gap-3 rounded-lg border border-line bg-canvas p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-end">
                                            <FormField id={`desc-${idx}-judul`} label={`Judul Aspek ${idx + 1}`} error={errors[`details.descriptions.${idx}.judul`]}>
                                                <Input value={desc.judul} onChange={e => handleDescriptionChange(idx, 'judul', e.target.value)} placeholder="Misal: Durasi" required />
                                            </FormField>
                                            <FormField id={`desc-${idx}-deskripsi`} label={`Deskripsi Detail ${idx + 1}`} error={errors[`details.descriptions.${idx}.deskripsi`]}>
                                                <Input value={desc.deskripsi} onChange={e => handleDescriptionChange(idx, 'deskripsi', e.target.value)} placeholder="Penjelasan..." required />
                                            </FormField>
                                            {data.details.descriptions.length > 1 && (
                                                <Button type="button" variant="ghost" size="icon-lg" aria-label={`Hapus baris rincian ${idx + 1}`} className="text-ink-muted hover:bg-status-danger-bg hover:text-status-danger-fg" onClick={() => removeDescriptionRow(idx)}>
                                                    <Trash2 aria-hidden="true" />
                                                </Button>
                                            )}
                                        </li>
                                    ))}
                                </ol>
                                <Button type="button" variant="outline" size="lg" onClick={addDescriptionRow}>
                                    <Plus aria-hidden="true" /> Tambah Baris
                                </Button>
                            </fieldset>

                            {attachmentField('Unggah Dokumen Pendukung Lanjutan (Pengganti)', '.pdf,.doc,.docx,.xls,.xlsx,.zip,.rar', 'Kosongkan jika tidak ingin mengganti file. Format: PDF, Word, Excel, ZIP (Maks. 10MB)')}
                        </FormSection>
                    </>
                )}

                <div className="sticky bottom-3 z-10 flex flex-col gap-3 rounded-xl border border-line bg-surface/95 p-4 shadow-overlay backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div>
                        <p className="eyebrow text-ink-muted">Perbarui RFQ ke DPB</p>
                        <p className="text-body-sm text-ink-secondary">Perubahan dikirim ke Divisi Pengembangan Bisnis untuk ditinjau.</p>
                    </div>
                    <Button type="submit" size="lg" loading={processing} disabled={!data.request_type} className="h-12 shrink-0 px-6 text-base">
                        {!processing && <CheckCircle2 aria-hidden="true" />} Simpan Perubahan RFQ
                    </Button>
                </div>
            </form>

            <ConfirmDialog
                open={isConfirming}
                onOpenChange={(open) => !processing && setIsConfirming(open)}
                title="Simpan Perubahan Inquiry?"
                description={<>Apakah Anda yakin semua perbaikan detail formulir <strong className="font-medium text-ink">{data.request_type}</strong> ini sudah tepat?</>}
                cancelLabel="Periksa Kembali"
                confirmLabel="Ya, Simpan Perubahan"
                loading={processing}
                onConfirm={submit}
            />
        </CustomerLayout>
    );
}
