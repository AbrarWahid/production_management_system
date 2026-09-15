import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, useForm, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Field, FieldLabel, FieldError, FieldGroup } from '@/components/ui/field';
import { Loader2, ArrowLeft, Plus, Trash2, FileSignature, CheckCircle2, Calendar as CalendarIcon, Wrench, MessageSquare, GraduationCap, ArrowRight, X } from 'lucide-react';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { useState, Fragment } from 'react';
import { Dialog, Transition, TransitionChild, DialogPanel } from '@headlessui/react';

const serviceOptions = [
    {
        id: 'Produksi Rekayasa',
        title: 'Produksi Rekayasa',
        description: 'Pembuatan spare part, produk rekayasa, atau manufaktur khusus sesuai desain dan kebutuhan Anda.',
        icon: Wrench,
        color: 'from-blue-500 to-indigo-600',
        bg: 'bg-blue-50',
        iconColor: 'text-blue-600',
        borderColor: 'border-blue-200 hover:border-blue-500',
        shadowColor: 'hover:shadow-blue-500/20'
    },
    {
        id: 'Konsultasi',
        title: 'Konsultasi',
        description: 'Dapatkan solusi dan rekomendasi teknis dari tenaga ahli untuk kebutuhan desain, manufaktur, dan teknologi.',
        icon: MessageSquare,
        color: 'from-emerald-500 to-teal-600',
        bg: 'bg-emerald-50',
        iconColor: 'text-emerald-600',
        borderColor: 'border-emerald-200 hover:border-emerald-500',
        shadowColor: 'hover:shadow-emerald-500/20'
    },
    {
        id: 'Pelatihan',
        title: 'Pelatihan',
        description: 'Tingkatkan kompetensi melalui program pelatihan di bidang teknologi, manufaktur, dan keahlian terkait.',
        icon: GraduationCap,
        color: 'from-orange-500 to-rose-600',
        bg: 'bg-orange-50',
        iconColor: 'text-orange-600',
        borderColor: 'border-orange-200 hover:border-orange-500',
        shadowColor: 'hover:shadow-orange-500/20'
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
        <CustomerLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Buat Inquiry Baru</h2>
                    <Link href={route('inquiries.index')}>
                        <Button variant="outline" className="h-10 px-5 gap-2 rounded-xl border-slate-200 hover:bg-slate-50 text-slate-700 font-medium transition-all shadow-sm">
                            <ArrowLeft className="w-4 h-4" />
                            Kembali
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title="Buat Inquiry" />

            <div className="py-8">
                <div className="max-w-6xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Header Referensi (Premium Dark Card) */}
                    <div className="bg-slate-900 rounded-3xl p-8 sm:p-10 shadow-2xl relative overflow-hidden text-white border border-slate-800">
                        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
                            <FileSignature className="w-64 h-64" />
                        </div>
                        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div>
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 mb-4">
                                    <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse"></span>
                                    Pengajuan Layanan
                                </div>
                                <h3 className="text-4xl font-extrabold mb-3 tracking-tight">Sampaikan Kebutuhan Anda</h3>
                                <p className="text-slate-400 text-base font-medium max-w-xl">Sampaikan kebutuhan Anda melalui layanan yang tersedia. Kami akan meninjau permintaan dan memberikan informasi mengenai proses layanan selanjutnya.</p>
                            </div>
                        </div>
                    </div>

                    {/* Animated Event Cards Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                        {serviceOptions.map((service, index) => (
                            <div 
                                key={service.id}
                                onClick={() => openServiceModal(service.id)}
                                className={`group relative overflow-hidden rounded-[2.5rem] border-2 ${service.borderColor} bg-white p-8 transition-all duration-300 hover:shadow-2xl ${service.shadowColor} cursor-pointer hover:-translate-y-2 animate-in fade-in slide-in-from-bottom-8`}
                                style={{ animationDelay: `${index * 150}ms`, animationFillMode: 'both' }}
                            >
                                <div className={`absolute -right-12 -top-12 h-40 w-40 rounded-full blur-3xl transition-all duration-500 group-hover:scale-150 ${service.bg} opacity-50`} />
                                
                                <div className="relative z-10 h-full flex flex-col">
                                    <div className={`mb-8 inline-flex h-20 w-20 items-center justify-center rounded-3xl ${service.bg} ${service.iconColor} shadow-inner transition-transform duration-500 group-hover:scale-110 group-hover:rotate-6`}>
                                        <service.icon className="h-10 w-10" />
                                    </div>
                                    <h3 className="mb-4 text-2xl font-bold text-slate-900">{service.title}</h3>
                                    <p className="text-slate-500 leading-relaxed font-medium flex-1">
                                        {service.description}
                                    </p>
                                    
                                    <div className={`mt-8 flex items-center text-sm font-bold text-slate-400 transition-colors duration-300 group-hover:${service.iconColor}`}>
                                        Pilih Layanan Ini
                                        <ArrowRight className="ml-2 h-5 w-5 transition-transform duration-300 group-hover:translate-x-2" />
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* MODAL FORM */}
                    <Transition appear show={isModalOpen} as={Fragment}>
                        <Dialog as="div" className="relative z-50" onClose={closeServiceModal}>
                            <TransitionChild
                                as={Fragment}
                                enter="ease-out duration-300"
                                enterFrom="opacity-0"
                                enterTo="opacity-100"
                                leave="ease-in duration-200"
                                leaveFrom="opacity-100"
                                leaveTo="opacity-0"
                            >
                                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" />
                            </TransitionChild>

                            <div className="fixed inset-0 overflow-y-auto">
                                <div className="flex min-h-full items-center justify-center p-4 text-center sm:p-6">
                                    <TransitionChild
                                        as={Fragment}
                                        enter="ease-out duration-300"
                                        enterFrom="opacity-0 scale-95 translate-y-8"
                                        enterTo="opacity-100 scale-100 translate-y-0"
                                        leave="ease-in duration-200"
                                        leaveFrom="opacity-100 scale-100 translate-y-0"
                                        leaveTo="opacity-0 scale-95 translate-y-8"
                                    >
                                        <DialogPanel className="w-full max-w-3xl transform overflow-hidden rounded-[2rem] bg-white text-left align-middle shadow-2xl transition-all">
                                            <form onSubmit={(e) => { e.preventDefault(); setIsConfirming(true); }} className="flex flex-col max-h-[85vh]">
                                                
                                                {/* Modal Header */}
                                                <div className="px-8 py-6 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between shrink-0 sticky top-0 z-10">
                                                    <div>
                                                        <h3 className="text-2xl font-bold text-slate-900 flex items-center gap-3 tracking-tight">
                                                            Detail Kebutuhan
                                                        </h3>
                                                        <p className="text-slate-500 text-sm mt-1">
                                                            Lengkapi informasi untuk <strong>{data.request_type}</strong>
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-4">
                                                        <button 
                                                            type="button" 
                                                            onClick={closeServiceModal}
                                                            className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 transition-colors"
                                                        >
                                                            <X className="w-5 h-5" />
                                                        </button>
                                                    </div>
                                                </div>

                                                {/* Modal Body (Scrollable) */}
                                                <div className="px-8 py-8 overflow-y-auto flex-1 custom-scrollbar">
                                                    <FieldGroup>
                                                        <div className="space-y-6 animate-in fade-in duration-500">
                                                            
                                                            {data.request_type === 'Produksi Rekayasa' && (
                                                                <div className="space-y-6">
                                                                    <h3 className="font-bold text-lg text-slate-900 mb-4">Informasi Kebutuhan</h3>
                                                                    
                                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                        <Field>
                                                                            <FieldLabel>Nama Pemesan / Instansi <span className="text-red-500">*</span></FieldLabel>
                                                                            <Input 
                                                                                value={data.details.pemesan} 
                                                                                onChange={e => handleDetailChange('pemesan', e.target.value)} 
                                                                                required 
                                                                                placeholder="Masukkan Nama Pemesan / Instansi"
                                                                                className="h-11 rounded-xl bg-slate-50"
                                                                            />
                                                                        </Field>
                                                                        <Field>
                                                                            <FieldLabel>Kontak (Telp/Email) <span className="text-red-500">*</span></FieldLabel>
                                                                            <Input 
                                                                                value={data.details.kontak} 
                                                                                onChange={e => handleDetailChange('kontak', e.target.value)} 
                                                                                required 
                                                                                placeholder="Masukkan Kontak Anda"
                                                                                className="h-11 rounded-xl bg-slate-50"
                                                                            />
                                                                        </Field>
                                                                    </div>

                                                                    <Field>
                                                                        <FieldLabel>Nama Produk / Kebutuhan <span className="text-red-500">*</span></FieldLabel>
                                                                        <Input 
                                                                            value={data.details.nama_barang} 
                                                                            onChange={e => handleDetailChange('nama_barang', e.target.value)} 
                                                                            required 
                                                                            placeholder="Masukkan Nama Produk / Kebutuhan"
                                                                            className="h-11 rounded-xl bg-slate-50"
                                                                        />
                                                                    </Field>

                                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                        <Field>
                                                                            <FieldLabel>Jumlah <span className="text-red-500">*</span></FieldLabel>
                                                                            <Input 
                                                                                type="number" min="1"
                                                                                value={data.details.jumlah} 
                                                                                onChange={e => handleDetailChange('jumlah', e.target.value)} 
                                                                                required 
                                                                                placeholder="Masukkan Jumlah Unit"
                                                                                className="h-11 rounded-xl bg-slate-50"
                                                                            />
                                                                        </Field>
                                                                        <Field>
                                                                            <FieldLabel>Estimasi Berat (kg) <span className="text-red-500">*</span></FieldLabel>
                                                                            <Input 
                                                                                type="number" step="0.01" min="0"
                                                                                value={data.details.berat} 
                                                                                onChange={e => handleDetailChange('berat', e.target.value)} 
                                                                                required 
                                                                                placeholder="Masukkan Estimasi Berat"
                                                                                className="h-11 rounded-xl bg-slate-50"
                                                                            />
                                                                        </Field>
                                                                    </div>

                                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                        <Field>
                                                                            <FieldLabel>Target Delivery <span className="text-red-500">*</span></FieldLabel>
                                                                            <Popover>
                                                                                <PopoverTrigger render={
                                                                                    <Button
                                                                                        type="button"
                                                                                        variant={"outline"}
                                                                                        className={cn(
                                                                                            "w-full h-11 rounded-xl bg-slate-50 border-slate-200 justify-start text-left font-normal hover:bg-slate-100",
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
                                                                            <FieldLabel>Metode Pembayaran <span className="text-red-500">*</span></FieldLabel>
                                                                            <Select
                                                                                value={data.details.terms_of_payment}
                                                                                onValueChange={(value) => handleDetailChange('terms_of_payment', value)}
                                                                                required
                                                                            >
                                                                                <SelectTrigger className="h-11 rounded-xl bg-slate-50 border-slate-200 hover:bg-slate-100">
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
                                                                            className="rounded-xl bg-slate-50"
                                                                        />
                                                                    </Field>

                                                                    <Field>
                                                                        <FieldLabel>Unggah Gambar / Dokumen Pendukung <span className="text-slate-400 font-normal">(Opsional)</span></FieldLabel>
                                                                        <div className="p-1 border border-slate-200 rounded-xl bg-slate-50 shadow-sm flex items-center">
                                                                            <Input 
                                                                                type="file" 
                                                                                className="cursor-pointer border-none shadow-none bg-transparent"
                                                                                onChange={e => setData('attachment', e.target.files[0])}
                                                                                accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.rar,.png,.jpg,.jpeg"
                                                                            />
                                                                        </div>
                                                                        {errors.attachment && <p className="text-sm text-red-500 font-medium mt-1">{errors.attachment}</p>}
                                                                    </Field>
                                                                </div>
                                                            )}

                                                            {(data.request_type === 'Konsultasi' || data.request_type === 'Pelatihan') && (
                                                                <div className="space-y-6">
                                                                    <h3 className="font-bold text-lg text-slate-900 mb-4">Informasi Kegiatan</h3>
                                                                    
                                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                        <Field>
                                                                            <FieldLabel>Nama Pemesan / Instansi <span className="text-red-500">*</span></FieldLabel>
                                                                            <Input 
                                                                                value={data.details.pemesan} 
                                                                                onChange={e => handleDetailChange('pemesan', e.target.value)} 
                                                                                required 
                                                                                placeholder="Masukkan Nama Pemesan / Instansi"
                                                                                className="h-11 rounded-xl bg-slate-50"
                                                                            />
                                                                        </Field>
                                                                        <Field>
                                                                            <FieldLabel>Kontak (Telp/Email) <span className="text-red-500">*</span></FieldLabel>
                                                                            <Input 
                                                                                value={data.details.kontak} 
                                                                                onChange={e => handleDetailChange('kontak', e.target.value)} 
                                                                                required 
                                                                                placeholder="Masukkan Kontak Anda"
                                                                                className="h-11 rounded-xl bg-slate-50"
                                                                            />
                                                                        </Field>
                                                                    </div>

                                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                        {data.request_type === 'Pelatihan' && (
                                                                            <Field>
                                                                                <FieldLabel>Tanggal Pelaksanaan <span className="text-red-500">*</span></FieldLabel>
                                                                                <Popover>
                                                                                    <PopoverTrigger render={
                                                                                        <Button
                                                                                            type="button"
                                                                                            variant={"outline"}
                                                                                            className={cn(
                                                                                                "w-full h-11 rounded-xl bg-slate-50 border-slate-200 justify-start text-left font-normal hover:bg-slate-100",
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
                                                                            <FieldLabel>Metode Pembayaran <span className="text-red-500">*</span></FieldLabel>
                                                                            <Select
                                                                                value={data.details.terms_of_payment}
                                                                                onValueChange={(value) => handleDetailChange('terms_of_payment', value)}
                                                                                required
                                                                            >
                                                                                <SelectTrigger className="h-11 rounded-xl bg-slate-50 border-slate-200 hover:bg-slate-100">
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
                                                                            <FieldLabel>Terms of References / Materi <span className="text-red-500">*</span></FieldLabel>
                                                                            <Textarea 
                                                                                rows={3}
                                                                                value={data.details.terms_of_reference} 
                                                                                onChange={e => handleDetailChange('terms_of_reference', e.target.value)} 
                                                                                required 
                                                                                placeholder="Masukkan Referensi Kegiatan"
                                                                                className="rounded-xl bg-slate-50"
                                                                            />
                                                                        </Field>
                                                                    )}

                                                                    <div className="space-y-3 bg-slate-50 p-6 rounded-2xl border border-slate-200">
                                                                        <div className="flex justify-between items-center mb-2">
                                                                            <Label className="text-base font-bold text-slate-800">Rincian Kebutuhan <span className="text-red-500">*</span></Label>
                                                                            <Button type="button" variant="outline" size="sm" onClick={addDescriptionRow} className="gap-2 rounded-xl bg-white">
                                                                                <Plus className="w-4 h-4" /> Tambah
                                                                            </Button>
                                                                        </div>
                                                                        
                                                                        <div className="space-y-4">
                                                                            {data.details.descriptions.map((desc, idx) => (
                                                                                <div key={idx} className="flex flex-col sm:flex-row gap-4 items-start bg-white p-4 rounded-xl border border-slate-200">
                                                                                    <div className="w-full sm:w-1/3 space-y-2">
                                                                                        <Label className="text-xs font-semibold text-slate-500 uppercase">Judul Aspek</Label>
                                                                                        <Input 
                                                                                            placeholder="Masukkan Judul Aspek" 
                                                                                            value={desc.judul}
                                                                                            onChange={e => handleDescriptionChange(idx, 'judul', e.target.value)}
                                                                                            required
                                                                                            className="h-10 rounded-xl"
                                                                                        />
                                                                                    </div>
                                                                                    <div className="w-full sm:flex-1 space-y-2">
                                                                                        <Label className="text-xs font-semibold text-slate-500 uppercase">Deskripsi</Label>
                                                                                        <Textarea 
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
                                                                                            className="mt-6 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg shrink-0"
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
                                                                        <FieldLabel>Unggah Dokumen Pendukung <span className="text-slate-400 font-normal">(Opsional)</span></FieldLabel>
                                                                        <div className="p-1 border border-slate-200 rounded-xl bg-slate-50 shadow-sm flex items-center">
                                                                            <Input 
                                                                                type="file" 
                                                                                className="cursor-pointer border-none shadow-none bg-transparent"
                                                                                onChange={e => setData('attachment', e.target.files[0])}
                                                                                accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.rar"
                                                                            />
                                                                        </div>
                                                                        {errors.attachment && <p className="text-sm text-red-500 font-medium mt-1">{errors.attachment}</p>}
                                                                    </Field>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </FieldGroup>
                                                </div>

                                                {/* Modal Footer */}
                                                <div className="px-8 py-5 border-t border-slate-100 bg-white flex flex-col sm:flex-row justify-between items-center gap-4 shrink-0 rounded-b-[2rem]">
                                                    <div className="flex items-center gap-2 text-sm text-slate-500">
                                                        <CheckCircle2 className="w-5 h-5 text-blue-500" />
                                                        Semua data yang bertanda (*) wajib diisi.
                                                    </div>
                                                    <Button 
                                                        type="submit" 
                                                        className="w-full sm:w-auto h-12 text-base font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-md transition-all active:scale-[0.98] gap-2 px-8"
                                                    >
                                                        Kirim Permintaan
                                                    </Button>
                                                </div>
                                            </form>
                                        </DialogPanel>
                                    </TransitionChild>
                                </div>
                            </div>
                        </Dialog>
                    </Transition>
                    
                    <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
                        <AlertDialogContent className="rounded-2xl z-[100]">
                            <AlertDialogHeader>
                                <AlertDialogTitle className="text-xl">Konfirmasi Pengajuan</AlertDialogTitle>
                                <AlertDialogDescription className="text-base mt-2 text-slate-600">
                                    Pastikan seluruh informasi yang anda masukkan sudah benar. Pengajuan akan diteruskan kepada tim kami untuk proses peninjauan.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="mt-6">
                                <AlertDialogCancel disabled={processing} className="rounded-xl font-semibold" onClick={() => setIsConfirming(false)}>Batal</AlertDialogCancel>
                                <AlertDialogAction onClick={submit} disabled={processing} className="rounded-xl font-semibold bg-blue-600 hover:bg-blue-700 text-white">
                                    {processing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                                    Konfirmasi & Kirim
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </div>
            </div>
        </CustomerLayout>
    );
}
