import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, useForm, Link } from '@inertiajs/react';
import { Button, buttonVariants } from '@/components/primitives/button';
import { Input } from '@/components/primitives/input';
import { Label } from '@/components/primitives/label';
import { Textarea } from '@/components/primitives/textarea';
import { Field, FieldLabel, FieldError, FieldGroup } from '@/components/primitives/field';
import { Loader2, ArrowLeft, Plus, Trash2, CheckCircle2, Calendar as CalendarIcon, Wrench, MessageSquare, GraduationCap, ArrowRight, X } from 'lucide-react';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/primitives/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/primitives/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/primitives/popover';
import { Calendar } from '@/components/primitives/calendar';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { useState, Fragment } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { PageHeader } from '@/components/system';

const serviceOptions = [
    {
        id: 'Produksi Rekayasa',
        title: 'Produksi Rekayasa',
        description: 'Pembuatan spare part, produk rekayasa, atau manufaktur khusus sesuai desain dan kebutuhan Anda.',
        icon: Wrench,
    },
    {
        id: 'Konsultasi',
        title: 'Konsultasi',
        description: 'Dapatkan solusi dan rekomendasi teknis dari tenaga ahli untuk kebutuhan desain, manufaktur, dan teknologi.',
        icon: MessageSquare,
    },
    {
        id: 'Pelatihan',
        title: 'Pelatihan',
        description: 'Tingkatkan kompetensi melalui program pelatihan di bidang teknologi, manufaktur, dan keahlian terkait.',
        icon: GraduationCap,
    }
];

export default function Create() {
    const [isModalOpen, setIsModalOpen] = useState(false);
    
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
        attachment: null
    });

    const [isConfirming, setIsConfirming] = useState(false);

    const submit = (e) => {
        if (e) e.preventDefault();
        post(route('inquiries.store'), {
            onFinish: () => {
                setIsConfirming(false);
                setIsModalOpen(false);
            },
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

    const openServiceModal = (type) => {
        setData('request_type', type);
        setIsModalOpen(true);
    };

    const closeServiceModal = () => {
        setIsModalOpen(false);
    };

    return (
        <CustomerLayout>
            <Head title="Buat Inquiry" />

            <div className="space-y-stack">
                <PageHeader
                    eyebrow="Langkah 1 · Pengajuan Layanan"
                    title="Sampaikan Kebutuhan Anda"
                    description="Pilih layanan yang sesuai, lalu lengkapi detail kebutuhan. Kami akan meninjau permintaan dan mengirimkan penawaran harga."
                    actions={
                        <Link href={route('inquiries.index')} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
                            <ArrowLeft aria-hidden="true" /> Kembali
                        </Link>
                    }
                />

                <section aria-labelledby="pilih-layanan">
                    <h2 id="pilih-layanan" className="sr-only">Pilih layanan</h2>
                    <ul className="grid gap-panel-gap md:grid-cols-3">
                        {serviceOptions.map((service, index) => {
                            const featured = index === 0;
                            return (
                                <li key={service.id}>
                                    <button
                                        type="button"
                                        onClick={() => openServiceModal(service.id)}
                                        className={cn(
                                            'group flex h-full w-full flex-col gap-6 rounded-xl border p-6 text-left outline-none transition-ui focus-visible:ring-3 focus-visible:ring-ring/40 sm:p-7',
                                            featured ? 'border-brand bg-brand text-ink-inverse hover:bg-brand/95' : 'border-line bg-surface text-ink hover:border-line-strong',
                                        )}
                                    >
                                        <span className="flex items-start justify-between gap-4">
                                            <span className={cn('inline-flex size-12 items-center justify-center rounded-lg', featured ? 'bg-ink-inverse/10 text-ink-inverse' : 'bg-signal-tint text-signal')}>
                                                <service.icon aria-hidden="true" className="size-6" />
                                            </span>
                                            <span aria-hidden="true" className={cn('numeric text-body-sm', featured ? 'text-ink-inverse/70' : 'text-ink-muted')}>{String(index + 1).padStart(2, '0')}</span>
                                        </span>
                                        <span className="flex-1 space-y-2">
                                            <span className={cn('block text-heading-2', featured ? 'text-ink-inverse' : 'text-ink')}>{service.title}</span>
                                            <span className={cn('block text-body-sm', featured ? 'text-ink-inverse/80' : 'text-ink-secondary')}>{service.description}</span>
                                        </span>
                                        <span className={cn('flex items-center gap-2 border-t pt-4 text-body-sm font-medium', featured ? 'border-ink-inverse/20 text-ink-inverse' : 'border-line text-signal')}>
                                            Pilih Layanan Ini
                                            <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-(--duration-fast) group-hover:translate-x-1 motion-reduce:transition-none" />
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </section>

                <p className="text-body-sm text-ink-muted">Butuh bantuan memilih? Pilih layanan yang paling mendekati; tim kami dapat menyesuaikannya saat peninjauan.</p>

                    {/* MODAL FORM */}
                    <Dialog.Root open={isModalOpen} onOpenChange={(open) => { if (!open) closeServiceModal(); }}>
                        <Dialog.Portal>
                            <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/50 transition-opacity duration-(--duration-base) ease-precise data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 supports-backdrop-filter:backdrop-blur-sm" />
                            <Dialog.Popup data-testid="inquiry-dialog" className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl bg-surface text-left shadow-overlay outline-none transition-[opacity,scale] duration-(--duration-base) ease-precise data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0 sm:max-h-[min(88dvh,56rem)]">
                                            <form onSubmit={(e) => { e.preventDefault(); setIsConfirming(true); }} className="flex min-h-0 flex-1 flex-col">
                                                
                                                {/* Modal Header */}
                                                <div className="px-8 py-4 border-b border-line bg-canvas flex items-center justify-between shrink-0 sticky top-0 z-10">
                                                    <div>
                                                        <Dialog.Title className="text-heading-2 text-ink">
                                                            Detail Kebutuhan
                                                        </Dialog.Title>
                                                        <p className="text-ink-muted text-sm mt-1">
                                                            Lengkapi informasi untuk <strong>{data.request_type}</strong>
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-4">
                                                        <button 
                                                            type="button" 
                                                            onClick={closeServiceModal}
                                                            aria-label="Tutup formulir pengajuan"
                                                            className="inline-flex size-11 items-center justify-center rounded-md text-ink-muted transition-ui outline-none hover:bg-surface-sunken hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/40"
                                                        >
                                                            <X aria-hidden="true" className="size-5" />
                                                        </button>
                                                    </div>
                                                </div>

                                                {/* Modal Body (Scrollable) */}
                                                <div className="px-8 py-2 overflow-y-auto flex-1 custom-scrollbar">
                                                    <FieldGroup>
                                                        <div className="space-y-6 animate-in fade-in duration-500">
                                                            
                                                            {data.request_type === 'Produksi Rekayasa' && (
                                                                <div className="space-y-6">
                                                                    <h3 className="font-bold text-lg text-ink mb-4">Informasi Kebutuhan</h3>
                                                                    
                                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                        <Field>
                                                                            <FieldLabel>Nama Pemesan / Instansi <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                            <Input 
                                                                                value={data.details.pemesan} 
                                                                                onChange={e => handleDetailChange('pemesan', e.target.value)} 
                                                                                required 
                                                                                placeholder="Masukkan Nama Pemesan / Instansi"
                                                                                className="h-11 rounded-xl bg-canvas"
                                                                            />
                                                                        </Field>
                                                                        <Field>
                                                                            <FieldLabel>Kontak (Telp/Email) <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                            <Input 
                                                                                value={data.details.kontak} 
                                                                                onChange={e => handleDetailChange('kontak', e.target.value)} 
                                                                                required 
                                                                                placeholder="Masukkan Kontak Anda"
                                                                                className="h-11 rounded-xl bg-canvas"
                                                                            />
                                                                        </Field>
                                                                    </div>

                                                                    <Field>
                                                                        <FieldLabel>Nama Produk / Kebutuhan <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                        <Input 
                                                                            value={data.details.nama_barang} 
                                                                            onChange={e => handleDetailChange('nama_barang', e.target.value)} 
                                                                            required 
                                                                            placeholder="Masukkan Nama Produk / Kebutuhan"
                                                                            className="h-11 rounded-xl bg-canvas"
                                                                        />
                                                                    </Field>

                                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                        <Field>
                                                                            <FieldLabel>Jumlah <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                            <Input 
                                                                                type="number" min="1"
                                                                                value={data.details.jumlah} 
                                                                                onChange={e => handleDetailChange('jumlah', e.target.value)} 
                                                                                required 
                                                                                placeholder="Masukkan Jumlah Unit"
                                                                                className="h-11 rounded-xl bg-canvas"
                                                                            />
                                                                        </Field>
                                                                        <Field>
                                                                            <FieldLabel>Estimasi Berat (kg) <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                            <Input 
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
                                                                            <FieldLabel>Target Delivery <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                            <Popover>
                                                                                <PopoverTrigger render={
                                                                                    <Button
                                                                                        type="button"
                                                                                        variant={"outline"}
                                                                                        className={cn(
                                                                                            "w-full h-11 rounded-xl bg-canvas border-line justify-start text-left font-normal hover:bg-surface-sunken",
                                                                                            !data.details.target_delivery && "text-muted-foreground"
                                                                                        )}
                                                                                    >
                                                                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                                                                        {data.details.target_delivery ? format(new Date(data.details.target_delivery), "PPP") : <span>Pilih Tanggal</span>}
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
                                                                            <FieldLabel>Metode Pembayaran <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                            <Select
                                                                                value={data.details.terms_of_payment}
                                                                                onValueChange={(value) => handleDetailChange('terms_of_payment', value)}
                                                                                required
                                                                            >
                                                                                <SelectTrigger className="h-11 rounded-xl bg-canvas border-line hover:bg-surface-sunken">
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
                                                                        <FieldLabel>Keterangan / Informasi Lanjutan</FieldLabel>
                                                                        <Textarea 
                                                                            rows={3}
                                                                            value={data.details.keterangan} 
                                                                            onChange={e => handleDetailChange('keterangan', e.target.value)} 
                                                                            placeholder="Masukkan Keterangan Lanjutan"
                                                                            className="rounded-xl bg-canvas"
                                                                        />
                                                                    </Field>

                                                                    <Field>
                                                                        <FieldLabel>Unggah Gambar / Dokumen Pendukung <span className="text-ink-muted font-normal">(Opsional)</span></FieldLabel>
                                                                        <div className="p-1 border border-line rounded-xl bg-canvas shadow-sm flex items-center">
                                                                            <Input 
                                                                                type="file" 
                                                                                className="cursor-pointer border-none shadow-none bg-transparent"
                                                                                onChange={e => setData('attachment', e.target.files[0])}
                                                                                accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.rar,.png,.jpg,.jpeg"
                                                                            />
                                                                        </div>
                                                                        {errors.attachment && <p className="text-sm text-status-danger-fg font-medium mt-1">{errors.attachment}</p>}
                                                                    </Field>
                                                                </div>
                                                            )}

                                                            {(data.request_type === 'Konsultasi' || data.request_type === 'Pelatihan') && (
                                                                <div className="space-y-6">
                                                                    <h3 className="font-bold text-lg text-ink mb-4">Informasi Kegiatan</h3>
                                                                    
                                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                        <Field>
                                                                            <FieldLabel>Nama Pemesan / Instansi <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                            <Input 
                                                                                value={data.details.pemesan} 
                                                                                onChange={e => handleDetailChange('pemesan', e.target.value)} 
                                                                                required 
                                                                                placeholder="Masukkan Nama Pemesan / Instansi"
                                                                                className="h-11 rounded-xl bg-canvas"
                                                                            />
                                                                        </Field>
                                                                        <Field>
                                                                            <FieldLabel>Kontak (Telp/Email) <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                            <Input 
                                                                                value={data.details.kontak} 
                                                                                onChange={e => handleDetailChange('kontak', e.target.value)} 
                                                                                required 
                                                                                placeholder="Masukkan Kontak Anda"
                                                                                className="h-11 rounded-xl bg-canvas"
                                                                            />
                                                                        </Field>
                                                                    </div>

                                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                        {data.request_type === 'Pelatihan' && (
                                                                            <Field>
                                                                                <FieldLabel>Tanggal Pelaksanaan <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                                <Popover>
                                                                                    <PopoverTrigger render={
                                                                                        <Button
                                                                                            type="button"
                                                                                            variant={"outline"}
                                                                                            className={cn(
                                                                                                "w-full h-11 rounded-xl bg-canvas border-line justify-start text-left font-normal hover:bg-surface-sunken",
                                                                                                !data.details.tanggal_pelaksanaan && "text-muted-foreground"
                                                                                            )}
                                                                                        >
                                                                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                                                                            {data.details.tanggal_pelaksanaan ? format(new Date(data.details.tanggal_pelaksanaan), "PPP") : <span>Pilih Tanggal</span>}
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
                                                                            <FieldLabel>Metode Pembayaran <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                            <Select
                                                                                value={data.details.terms_of_payment}
                                                                                onValueChange={(value) => handleDetailChange('terms_of_payment', value)}
                                                                                required
                                                                            >
                                                                                <SelectTrigger className="h-11 rounded-xl bg-canvas border-line hover:bg-surface-sunken">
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
                                                                            <FieldLabel>Terms of References / Materi <span className="text-status-danger-fg">*</span></FieldLabel>
                                                                            <Textarea 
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
                                                                                        <Label htmlFor="inq-field-461" className="text-xs font-semibold text-ink-muted uppercase">Judul Aspek</Label>
                                                                                        <Input id="inq-field-461" 
                                                                                            placeholder="Masukkan Judul Aspek" 
                                                                                            value={desc.judul}
                                                                                            onChange={e => handleDescriptionChange(idx, 'judul', e.target.value)}
                                                                                            required
                                                                                            className="h-10 rounded-xl"
                                                                                        />
                                                                                    </div>
                                                                                    <div className="w-full sm:flex-1 space-y-2">
                                                                                        <Label htmlFor="inq-field-471" className="text-xs font-semibold text-ink-muted uppercase">Deskripsi</Label>
                                                                                        <Textarea id="inq-field-471" 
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
                                                                        <FieldLabel>Unggah Dokumen Pendukung <span className="text-ink-muted font-normal">(Opsional)</span></FieldLabel>
                                                                        <div className="p-1 border border-line rounded-xl bg-canvas shadow-sm flex items-center">
                                                                            <Input 
                                                                                type="file" 
                                                                                className="cursor-pointer border-none shadow-none bg-transparent"
                                                                                onChange={e => setData('attachment', e.target.files[0])}
                                                                                accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.rar"
                                                                            />
                                                                        </div>
                                                                        {errors.attachment && <p className="text-sm text-status-danger-fg font-medium mt-1">{errors.attachment}</p>}
                                                                    </Field>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </FieldGroup>
                                                </div>

                                                {/* Modal Footer */}
                                                <div className="px-8 py-5 border-t border-line bg-surface flex flex-col sm:flex-row justify-between items-center gap-4 shrink-0 rounded-b-[2rem]">
                                                    <div className="flex items-center gap-2 text-sm text-ink-muted">
                                                        <CheckCircle2 className="w-5 h-5 text-primary" />
                                                        Semua data yang bertanda (*) wajib diisi.
                                                    </div>
                                                    <Button 
                                                        type="submit" 
                                                        className="w-full sm:w-auto h-12 text-base font-semibold rounded-xl shadow-md transition-all active:scale-[0.98] gap-2 px-8"
                                                    >
                                                        Kirim Permintaan
                                                    </Button>
                                                </div>
                                            </form>
                            </Dialog.Popup>
                        </Dialog.Portal>
                    </Dialog.Root>
                    
                    <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
                        <AlertDialogContent className="rounded-lg z-[100]">
                            <AlertDialogHeader>
                                <AlertDialogTitle className="text-xl">Konfirmasi Inquiry</AlertDialogTitle>
                                <AlertDialogDescription className="text-base mt-2 text-ink-secondary">
                                    Apakah Anda yakin data yang dimasukkan sudah benar? Pastikan seluruh data yang dimasukkan sudah benar sebelum dikirim.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="mt-6">
                                <AlertDialogCancel disabled={processing} className="rounded-xl font-semibold" onClick={() => setIsConfirming(false)}>Batal</AlertDialogCancel>
                                <AlertDialogAction onClick={submit} disabled={processing} className="rounded-xl font-semibold bg-primary hover:bg-primary/90 text-primary-foreground">
                                    {processing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                                    Konfirmasi & Kirim
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
            </div>
        </CustomerLayout>
    );
}
