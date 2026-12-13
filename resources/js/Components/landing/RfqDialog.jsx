import { useForm } from '@inertiajs/react';
import { Dialog } from '@base-ui/react/dialog';
import { Button } from '@/components/primitives/button';
import { Input } from '@/components/primitives/input';
import { Label } from '@/components/primitives/label';
import { Field, FieldLabel, FieldError, FieldGroup } from '@/components/primitives/field';
import { Textarea } from '@/components/primitives/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/primitives/popover';
import { Calendar } from '@/components/primitives/calendar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/primitives/select';
import { Calendar as CalendarIcon, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

/**
 * Public RFQ dialog (guest inquiry + account creation). Fields, payload,
 * route and forceFormData submission are unchanged from the original Landing modal.
 */
export default function RfqDialog({ open, onOpenChange, requestType }) {
    const [step, setStep] = useState(1);
    const { data, setData, post, processing, errors } = useForm({
        request_type: '',
        details: {
            pemesan: '',
            kontak: '',
            nama_barang: '',
            jumlah: '',
            berat: '',
            target_delivery: '',
            keterangan: '',
            tanggal_pelaksanaan: '',
            terms_of_reference: '',
            terms_of_payment: '',
            descriptions: [{ judul: '', deskripsi: '' }]
        },
        attachment: null,
        name: '',
        email: '',
        phone: '',
        password: '',
        password_confirmation: '',
    });

    const submit = (e) => {
        e.preventDefault();
        post(route('public-inquiry.store'), {
            forceFormData: true,
            onSuccess: () => onOpenChange(false)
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

    const nextStep = (e) => {
        e.preventDefault();
        if (data.request_type) {
            setStep(2);
        }
    };

    useEffect(() => {
        if (open && requestType) {
            setData('request_type', requestType);
            setStep(1);
        }
    }, [open, requestType]);

    return (
        <Dialog.Root open={open} onOpenChange={onOpenChange}>
            <Dialog.Portal>
                <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/50 transition-opacity duration-(--duration-base) ease-precise data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 supports-backdrop-filter:backdrop-blur-sm" />
                <Dialog.Popup data-testid="rfq-dialog" className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl bg-surface text-left shadow-overlay outline-none transition-[opacity,scale,translate] duration-(--duration-base) ease-precise data-[ending-style]:translate-y-[calc(-50%+1rem)] data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:translate-y-[calc(-50%+1rem)] data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0 sm:max-h-[min(88dvh,56rem)]">
                                    <form onSubmit={step === 1 ? nextStep : submit} className="flex min-h-0 flex-1 flex-col" >
                                        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 pt-5 pb-4 sm:px-8">
                                            <div className="min-w-0 space-y-1">
                                                <p className="eyebrow text-ink-muted">{data.request_type || 'Pengajuan layanan'}</p>
                                                <Dialog.Title className="text-heading-2 text-ink">
                                                    {step === 1 ? 'Detail Kebutuhan' : 'Buat Akun'}
                                                </Dialog.Title>
                                                <Dialog.Description className="text-body-sm text-ink-muted">
                                                    {step === 1
                                                        ? <>Lengkapi informasi untuk <strong className="font-medium text-ink">{data.request_type}</strong></>
                                                        : 'Lengkapi informasi Anda untuk menyelesaikan pendaftaran.'}
                                                </Dialog.Description>
                                            </div>
                                            <Dialog.Close
                                                aria-label="Tutup formulir pengajuan"
                                                className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted transition-ui outline-none hover:bg-surface-sunken hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/40"
                                            >
                                                <X aria-hidden="true" className="size-5" />
                                            </Dialog.Close>
                                        </div>
                                        <ol aria-label={`Langkah ${step} dari 2`} className="grid shrink-0 grid-cols-2 gap-2 px-5 pt-4 sm:px-8">
                                            {['Detail kebutuhan', 'Data akun'].map((label, index) => (
                                                <li key={label} aria-current={step === index + 1 ? 'step' : undefined} className="space-y-1.5">
                                                    <span className={cn('block h-1 rounded-full transition-colors duration-(--duration-base)', step >= index + 1 ? 'bg-signal' : 'bg-line')} />
                                                    <span className={cn('flex items-center gap-1.5 text-caption', step === index + 1 ? 'font-medium text-ink' : 'text-ink-muted')}>
                                                        <span className="numeric">{String(index + 1).padStart(2, '0')}</span> {label}
                                                    </span>
                                                </li>
                                            ))}
                                        </ol>

                                        {/* Modal Body (Scrollable) */}
                                        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-8">
                                            <FieldGroup>
                                                {/* Step 1: Request Details */}
                                                {step === 1 && (
                                                    <div className="space-y-6 animate-in fade-in duration-500">

                                                        {data.request_type === 'Produksi Rekayasa' && (
                                                            <div className="space-y-6">
                                                                <h3 className="font-bold text-lg text-ink mb-4">Informasi Pekerjaan</h3>

                                                                <Field>
                                                                    <FieldLabel htmlFor="rfq-nama-barang">Nama Barang / Subjek Pesanan <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                    <Input id="rfq-nama-barang"
                                                                        value={data.details.nama_barang}
                                                                        onChange={e => handleDetailChange('nama_barang', e.target.value)}
                                                                        required
                                                                        placeholder="Masukkan Nama Barang"
                                                                        className="h-11 rounded-xl bg-canvas"
                                                                    />
                                                                </Field>

                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                    <Field>
                                                                        <FieldLabel htmlFor="rfq-jumlah">Jumlah <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                        <Input id="rfq-jumlah"
                                                                            type="number" min="1"
                                                                            value={data.details.jumlah}
                                                                            onChange={e => handleDetailChange('jumlah', e.target.value)}
                                                                            required
                                                                            placeholder="Masukkan Jumlah Unit"
                                                                            className="h-11 rounded-xl bg-canvas"
                                                                        />
                                                                    </Field>
                                                                    <Field>
                                                                        <FieldLabel htmlFor="rfq-berat">Berat (kg) <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                        <Input id="rfq-berat"
                                                                            type="number" step="0.01" min="0"
                                                                            value={data.details.berat}
                                                                            onChange={e => handleDetailChange('berat', e.target.value)}
                                                                            required
                                                                            placeholder="Masukkan Estimasi Berat"
                                                                            className="h-11 rounded-xl bg-canvas"
                                                                        />
                                                                    </Field>
                                                                </div>

                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                    <Field>
                                                                        <FieldLabel id="rfq-target-label">Target Delivery <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                        <Popover>
                                                                            <PopoverTrigger render={
                                                                                <Button aria-labelledby="rfq-target-label rfq-target-value"
                                                                                    variant={"outline"}
                                                                                    className={cn(
                                                                                        "w-full h-11 rounded-xl bg-canvas border-line justify-start text-left font-normal hover:bg-surface-sunken",
                                                                                        !data.details.target_delivery && "text-muted-foreground"
                                                                                    )}
                                                                                >
                                                                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                                                                    <span id="rfq-target-value">{data.details.target_delivery ? format(new Date(data.details.target_delivery), "PPP") : "Pilih Tanggal"}</span>
                                                                                </Button>
                                                                            } />
                                                                            <PopoverContent className="w-auto p-0 rounded-xl" align="start">
                                                                                <Calendar
                                                                                    mode="single"
                                                                                    selected={data.details.target_delivery ? new Date(data.details.target_delivery) : undefined}
                                                                                    onSelect={(date) => handleDetailChange('target_delivery', date ? format(date, 'yyyy-MM-dd') : '')}
                                                                                    initialFocus
                                                                                />
                                                                            </PopoverContent>
                                                                        </Popover>
                                                                    </Field>
                                                                    <Field>
                                                                        <FieldLabel id="rfq-pembayaran-label">Metode Pembayaran <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                        <Select
                                                                            value={data.details.terms_of_payment}
                                                                            onValueChange={(value) => handleDetailChange('terms_of_payment', value)}
                                                                            required
                                                                        >
                                                                            <SelectTrigger aria-labelledby="rfq-pembayaran-label" className="h-11 rounded-xl bg-canvas border-line hover:bg-surface-sunken">
                                                                                <SelectValue placeholder="-- Pilih Pembayaran --" />
                                                                            </SelectTrigger>
                                                                            <SelectContent className="rounded-xl">
                                                                                <SelectItem value="Transfer">Transfer Bank</SelectItem>
                                                                                <SelectItem value="COD">Cash on Delivery (COD)</SelectItem>
                                                                            </SelectContent>
                                                                        </Select>
                                                                    </Field>
                                                                </div>

                                                                <Field>
                                                                    <FieldLabel htmlFor="rfq-keterangan">Keterangan / Informasi Lanjutan</FieldLabel>
                                                                    <Textarea id="rfq-keterangan"
                                                                        rows={3}
                                                                        value={data.details.keterangan}
                                                                        onChange={e => handleDetailChange('keterangan', e.target.value)}
                                                                        placeholder="Masukkan Keterangan Lanjutan"
                                                                        className="rounded-xl bg-canvas"
                                                                    />
                                                                </Field>

                                                                <Field>
                                                                    <FieldLabel htmlFor="rfq-gambar">Unggah Gambar Kerja <span className="text-ink-muted font-normal">(Opsional)</span></FieldLabel>
                                                                    <div className="p-1 border border-line rounded-xl bg-canvas shadow-sm flex items-center">
                                                                        <Input id="rfq-gambar"
                                                                            type="file"
                                                                            className="cursor-pointer border-none shadow-none bg-transparent"
                                                                            onChange={e => setData('attachment', e.target.files[0])}
                                                                            accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.rar,.png,.jpg,.jpeg"
                                                                        />
                                                                    </div>
                                                                </Field>
                                                            </div>
                                                        )}

                                                        {(data.request_type === 'Konsultasi' || data.request_type === 'Pelatihan') && (
                                                            <div className="space-y-6">
                                                                <h3 className="font-bold text-lg text-ink mb-4">Informasi Kegiatan</h3>

                                                                <Field>
                                                                    <FieldLabel htmlFor="rfq-pemesan">Nama Pemesan / Instansi <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                    <Input id="rfq-pemesan"
                                                                        value={data.details.pemesan}
                                                                        onChange={e => handleDetailChange('pemesan', e.target.value)}
                                                                        required
                                                                        placeholder="Masukkan Nama / Instansi"
                                                                        className="h-11 rounded-xl bg-canvas"
                                                                    />
                                                                </Field>

                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                    {data.request_type === 'Pelatihan' && (
                                                                        <Field>
                                                                            <FieldLabel id="rfq-tanggal-label">Tanggal Pelaksanaan <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                            <Popover>
                                                                                <PopoverTrigger render={
                                                                                    <Button aria-labelledby="rfq-tanggal-label rfq-tanggal-value"
                                                                                        variant={"outline"}
                                                                                        className={cn(
                                                                                            "w-full h-11 rounded-xl bg-canvas border-line justify-start text-left font-normal hover:bg-surface-sunken",
                                                                                            !data.details.tanggal_pelaksanaan && "text-muted-foreground"
                                                                                        )}
                                                                                    >
                                                                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                                                                        <span id="rfq-tanggal-value">{data.details.tanggal_pelaksanaan ? format(new Date(data.details.tanggal_pelaksanaan), "PPP") : "Pilih Tanggal"}</span>
                                                                                    </Button>
                                                                                } />
                                                                                <PopoverContent className="w-auto p-0 rounded-xl" align="start">
                                                                                    <Calendar
                                                                                        mode="single"
                                                                                        selected={data.details.tanggal_pelaksanaan ? new Date(data.details.tanggal_pelaksanaan) : undefined}
                                                                                        onSelect={(date) => handleDetailChange('tanggal_pelaksanaan', date ? format(date, 'yyyy-MM-dd') : '')}
                                                                                        initialFocus
                                                                                    />
                                                                                </PopoverContent>
                                                                            </Popover>
                                                                        </Field>
                                                                    )}
                                                                    <Field className={data.request_type !== 'Pelatihan' ? 'md:col-span-2' : ''}>
                                                                        <FieldLabel id="rfq-pembayaran-kegiatan-label">Metode Pembayaran <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                        <Select
                                                                            value={data.details.terms_of_payment}
                                                                            onValueChange={(value) => handleDetailChange('terms_of_payment', value)}
                                                                            required
                                                                        >
                                                                            <SelectTrigger aria-labelledby="rfq-pembayaran-kegiatan-label" className="h-11 rounded-xl bg-canvas border-line hover:bg-surface-sunken">
                                                                                <SelectValue placeholder="-- Pilih Pembayaran --" />
                                                                            </SelectTrigger>
                                                                            <SelectContent className="rounded-xl">
                                                                                <SelectItem value="Transfer">Transfer Bank</SelectItem>
                                                                                <SelectItem value="COD">Cash on Delivery (COD)</SelectItem>
                                                                            </SelectContent>
                                                                        </Select>
                                                                    </Field>
                                                                </div>

                                                                {data.request_type === 'Pelatihan' && (
                                                                    <Field>
                                                                        <FieldLabel htmlFor="rfq-tor">Terms of References / Materi <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                        <Textarea id="rfq-tor"
                                                                            rows={3}
                                                                            value={data.details.terms_of_reference}
                                                                            onChange={e => handleDetailChange('terms_of_reference', e.target.value)}
                                                                            required
                                                                            placeholder="Masukkan Referensi Kegiatan"
                                                                            className="rounded-xl bg-canvas"
                                                                        />
                                                                    </Field>
                                                                )}

                                                                <div className="space-y-3 bg-canvas p-6 rounded-lg border border-line">
                                                                    <div className="flex justify-between items-center mb-2">
                                                                        <Label className="text-base font-bold text-ink">Rincian Kebutuhan <span className="text-status-danger-fg">*</span></Label>
                                                                        <Button type="button" variant="outline" size="sm" onClick={addDescriptionRow} className="gap-2 rounded-xl bg-surface">
                                                                            <Plus className="w-4 h-4" /> Tambah
                                                                        </Button>
                                                                    </div>

                                                                    <div className="space-y-4">
                                                                        {data.details.descriptions.map((desc, idx) => (
                                                                            <div key={idx} className="flex flex-col sm:flex-row gap-4 items-start bg-surface p-4 rounded-xl border border-line">
                                                                                <div className="w-full sm:w-1/3 space-y-2">
                                                                                    <Label htmlFor={`rfq-judul-${idx}`} className="text-xs font-semibold text-ink-secondary uppercase">Judul Aspek</Label>
                                                                                    <Input id={`rfq-judul-${idx}`}
                                                                                        placeholder="Masukkan Judul Aspek"
                                                                                        value={desc.judul}
                                                                                        onChange={e => handleDescriptionChange(idx, 'judul', e.target.value)}
                                                                                        required
                                                                                        className="h-10 rounded-xl"
                                                                                    />
                                                                                </div>
                                                                                <div className="w-full sm:flex-1 space-y-2">
                                                                                    <Label htmlFor={`rfq-deskripsi-${idx}`} className="text-xs font-semibold text-ink-secondary uppercase">Deskripsi</Label>
                                                                                    <Textarea id={`rfq-deskripsi-${idx}`}
                                                                                        placeholder="Masukkan Deskripsi Lengkap"
                                                                                        rows={2}
                                                                                        value={desc.deskripsi}
                                                                                        onChange={e => handleDescriptionChange(idx, 'deskripsi', e.target.value)}
                                                                                        required
                                                                                        className="rounded-xl"
                                                                                    />
                                                                                </div>
                                                                                {data.details.descriptions.length > 1 && (
                                                                                    <Button
                                                                                        type="button"
                                                                                        variant="ghost"
                                                                                        size="icon"
                                                                                        className="mt-6 text-status-danger-fg hover:text-status-danger-fg hover:bg-status-danger-bg rounded-lg shrink-0"
                                                                                        aria-label={`Hapus rincian ${idx + 1}`}
                                                                                        onClick={() => removeDescriptionRow(idx)}
                                                                                    >
                                                                                        <Trash2 className="w-5 h-5" />
                                                                                    </Button>
                                                                                )}
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                </div>

                                                                <Field>
                                                                    <FieldLabel htmlFor="rfq-dokumen">Unggah Dokumen Pendukung <span className="text-ink-muted font-normal">(Opsional)</span></FieldLabel>
                                                                    <div className="p-1 border border-line rounded-xl bg-canvas shadow-sm flex items-center">
                                                                        <Input id="rfq-dokumen"
                                                                            type="file"
                                                                            className="cursor-pointer border-none shadow-none bg-transparent"
                                                                            onChange={e => setData('attachment', e.target.files[0])}
                                                                            accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.rar"
                                                                        />
                                                                    </div>
                                                                </Field>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Step 2: Account Information */}
                                                {step === 2 && (
                                                    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                                                        <div className="mb-2">
                                                            <h3 className="font-bold text-lg text-ink">Informasi Akun</h3>
                                                            <p className="text-sm text-ink-muted">Data ini digunakan untuk membuat akun dan memudahkan Anda mengelola layanan serta memantau proses pengajuan.</p>
                                                        </div>

                                                        <Field>
                                                            <FieldLabel htmlFor="name">
                                                                Nama Lengkap / Instansi <span className="text-status-danger-fg">*</span>
                                                            </FieldLabel>
                                                            <Input
                                                                id="name"
                                                                type="text"
                                                                placeholder="Masukkan Nama atau Instansi"
                                                                value={data.name}
                                                                onChange={(e) => setData('name', e.target.value)}
                                                                required
                                                                autoFocus
                                                                aria-invalid={!!errors.name}
                                                                className="h-11 rounded-xl bg-canvas"
                                                            />
                                                            <FieldError>{errors.name}</FieldError>
                                                        </Field>

                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                            <Field>
                                                                <FieldLabel htmlFor="email">
                                                                    Alamat Email <span className="text-status-danger-fg">*</span>
                                                                </FieldLabel>
                                                                <Input
                                                                    id="email"
                                                                    type="email"
                                                                    placeholder="Masukkan Alamat Email"
                                                                    value={data.email}
                                                                    onChange={(e) => setData('email', e.target.value)}
                                                                    required
                                                                    aria-invalid={!!errors.email}
                                                                    className="h-11 rounded-xl bg-canvas"
                                                                />
                                                                <FieldError>{errors.email}</FieldError>
                                                            </Field>
                                                            <Field>
                                                                <FieldLabel htmlFor="phone">
                                                                    No. Telp / WhatsApp <span className="text-status-danger-fg">*</span>
                                                                </FieldLabel>
                                                                <Input
                                                                    id="phone"
                                                                    type="text"
                                                                    placeholder="Masukkan No. Telp / WhatsApp"
                                                                    value={data.phone}
                                                                    onChange={(e) => setData('phone', e.target.value)}
                                                                    required
                                                                    aria-invalid={!!errors.phone}
                                                                    className="h-11 rounded-xl bg-canvas"
                                                                />
                                                                <FieldError>{errors.phone}</FieldError>
                                                            </Field>
                                                        </div>

                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                            <Field>
                                                                <FieldLabel htmlFor="password">
                                                                    Password <span className="text-status-danger-fg">*</span>
                                                                </FieldLabel>
                                                                <Input
                                                                    id="password"
                                                                    type="password"
                                                                    placeholder="Masukkan Password"
                                                                    value={data.password}
                                                                    onChange={(e) => setData('password', e.target.value)}
                                                                    required
                                                                    aria-invalid={!!errors.password}
                                                                    className="h-11 rounded-xl bg-canvas"
                                                                />
                                                                <FieldError>{errors.password}</FieldError>
                                                            </Field>
                                                            <Field>
                                                                <FieldLabel htmlFor="password_confirmation">
                                                                    Konfirmasi Password <span className="text-status-danger-fg">*</span>
                                                                </FieldLabel>
                                                                <Input
                                                                    id="password_confirmation"
                                                                    type="password"
                                                                    placeholder="Masukkan Ulang Password"
                                                                    value={data.password_confirmation}
                                                                    onChange={(e) => setData('password_confirmation', e.target.value)}
                                                                    required
                                                                    aria-invalid={!!errors.password_confirmation}
                                                                    className="h-11 rounded-xl bg-canvas"
                                                                />
                                                                <FieldError>{errors.password_confirmation}</FieldError>
                                                            </Field>
                                                        </div>
                                                    </div>
                                                )}
                                            </FieldGroup>
                                        </div>

                                        {/* Modal Footer */}
                                        <div className="flex shrink-0 flex-col border-t border-line bg-surface px-5 py-4 sm:px-8">
                                            {step === 1 ? (
                                                <Button size="lg" className="h-12 w-full text-base" type="submit">
                                                    Lanjutkan ke Data Diri
                                                </Button>
                                            ) : (
                                                <div className="flex gap-4 w-full">
                                                    <Button type="button" variant="outline" size="lg" className="h-12 w-1/3 text-base" onClick={() => setStep(1)}>
                                                        Kembali
                                                    </Button>
                                                    <Button type="submit" size="lg" loading={processing} className="h-12 w-2/3 text-base">
                                                        Buat Akun & Kirim Pengajuan
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                    </form>
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
