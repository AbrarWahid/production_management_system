import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, useForm, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldLabel, FieldError } from '@/components/ui/field';
import { Loader2, ArrowLeft, Plus, Trash2, Send, FileSignature, Briefcase, CheckCircle2, Calendar as CalendarIcon } from 'lucide-react';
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

    return (
        <CustomerLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-ink leading-tight">Edit Inquiry (RFQ)</h2>
                    <Link href={route('inquiries.index')}>
                        <Button variant="outline" size="sm" className="gap-2 rounded-xl">
                            <ArrowLeft className="w-4 h-4" />
                            Kembali
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title={`Edit Inquiry #${inquiry.id}`} />

            <div className="py-8">
                <div className="max-w-5xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Header Referensi (Premium Dark Card) */}
                    <div className="bg-surface rounded-xl p-8 sm:p-10 relative overflow-hidden border border-line">
                        <div className="absolute top-0 right-0 p-8 opacity-5 text-ink pointer-events-none">
                            <FileSignature className="w-64 h-64" />
                        </div>
                        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div>
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-canvas border border-line text-xs font-semibold text-ink-secondary mb-4 shadow-sm">
                                    <span className="w-2 h-2 rounded-full bg-primary animate-pulse shadow-sm shadow-primary/50"></span>
                                    Revisi Formulir Permintaan Penawaran
                                </div>
                                <h3 className="text-4xl font-extrabold mb-3 tracking-tight text-ink">Nomor RFQ: {inquiry.document_number}</h3>
                                <p className="text-ink-muted text-base font-medium max-w-xl">Ubah rincian permintaan Anda sebelum DPB memulai tahapan evaluasi.</p>
                            </div>
                            <div className="shrink-0 md:text-right border-t md:border-t-0 md:border-l border-line pt-4 md:pt-0 md:pl-8">
                                <p className="text-ink-muted text-xs font-semibold tracking-wider uppercase mb-2">Tipe Permintaan Saat Ini</p>
                                <span className="inline-flex items-center px-4 py-1.5 rounded-xl text-sm font-bold shadow-sm bg-primary/10 text-primary border border-primary/20">
                                    {data.request_type || 'Belum Dipilih'}
                                </span>
                            </div>
                        </div>
                    </div>

                    <form onSubmit={(e) => { e.preventDefault(); if (data.request_type) setIsConfirming(true); }} className="space-y-8">
                        <Card className="border-none shadow-sm rounded-lg overflow-hidden">
                            <CardHeader className="bg-canvas border-b border-line pb-5">
                                <CardTitle className="text-lg text-ink flex items-center gap-2">
                                    <Briefcase className="w-5 h-5 text-blue-600" />
                                    Edit Detail Permintaan (Inquiry)
                                </CardTitle>
                                <CardDescription>Ubah isian formulir pengajuan agar sesuai dengan kebutuhan terakhir.</CardDescription>
                            </CardHeader>
                            
                            <CardContent className="p-8">
                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
                                    <div className="lg:col-span-12 space-y-8">
                                        
                                        {/* Tipe Layanan */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-ink">Tipe Layanan <span className="text-status-danger-fg">*</span></FieldLabel>
                                                <p className="text-sm text-ink-muted">Ubah jenis produk atau layanan jika terdapat kesalahan pemilihan sebelumnya.</p>
                                            </div>
                                            <div className="lg:col-span-8 relative">
                                                <Select
                                                    value={data.request_type}
                                                    onValueChange={(value) => setData('request_type', value)}
                                                    required
                                                >
                                                    <SelectTrigger id="request_type" aria-label="Jenis Layanan" className={`w-full text-base rounded-xl border-line focus:ring-blue-600 focus:border-blue-600 h-12 px-4 shadow-sm bg-surface ${errors.request_type ? "border-destructive ring-destructive" : ""}`}>
                                                        <SelectValue placeholder="-- Pilih Tipe Layanan --" />
                                                    </SelectTrigger>
                                                    <SelectContent className="rounded-xl">
                                                        {requestTypes.map((type, idx) => (
                                                            <SelectItem key={idx} value={type}>{type}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                                <FieldError className="mt-2">{errors.request_type}</FieldError>
                                            </div>
                                        </div>

                                        {data.request_type && <div className="border-t border-line" />}
                                        
                                        {data.request_type === 'Produksi Rekayasa' && (
                                            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                                
                                                {/* Informasi Pemesan */}
                                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                                    <div className="lg:col-span-4 space-y-1">
                                                        <FieldLabel className="text-base font-bold text-ink">Informasi Klien / Pemesan</FieldLabel>
                                                        <p className="text-sm text-ink-muted">Data institusi atau individu yang mengajukan permohonan produksi.</p>
                                                    </div>
                                                    <div className="lg:col-span-8 space-y-4">
                                                        <div>
                                                            <Label htmlFor="inq-field-182" className="text-sm font-semibold text-ink-secondary">Nama Lengkap / Instansi <span className="text-status-danger-fg">*</span></Label>
                                                            <Input id="inq-field-182" 
                                                                value={data.details.pemesan} 
                                                                onChange={e => handleDetailChange('pemesan', e.target.value)} 
                                                                required 
                                                                placeholder="Contoh: PT Bangun Persada"
                                                                className="mt-1.5 h-12 rounded-xl border-line"
                                                            />
                                                        </div>
                                                        <div>
                                                            <Label htmlFor="inq-field-192" className="text-sm font-semibold text-ink-secondary">Kontak Pemesan (No.Telp/Email) <span className="text-status-danger-fg">*</span></Label>
                                                            <Input id="inq-field-192" 
                                                                value={data.details.kontak} 
                                                                onChange={e => handleDetailChange('kontak', e.target.value)} 
                                                                required 
                                                                placeholder="Contoh: 08123456789 / admin@bangun.co.id"
                                                                className="mt-1.5 h-12 rounded-xl border-line"
                                                            />
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="border-t border-line" />

                                                {/* Spesifikasi Pekerjaan */}
                                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                                    <div className="lg:col-span-4 space-y-1">
                                                        <FieldLabel className="text-base font-bold text-ink">Spesifikasi Pekerjaan</FieldLabel>
                                                        <p className="text-sm text-ink-muted">Detail spesifikasi objek yang akan diproduksi oleh Politeknik Astra.</p>
                                                    </div>
                                                    <div className="lg:col-span-8 space-y-4">
                                                        <div>
                                                            <Label htmlFor="inq-field-214" className="text-sm font-semibold text-ink-secondary">Nama Barang <span className="text-status-danger-fg">*</span></Label>
                                                            <Input id="inq-field-214" 
                                                                value={data.details.nama_barang} 
                                                                onChange={e => handleDetailChange('nama_barang', e.target.value)} 
                                                                required 
                                                                placeholder="Masukkan Nama Barang"
                                                                className="mt-1.5 h-12 rounded-xl border-line"
                                                            />
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-4">
                                                            <div>
                                                                <Label htmlFor="inq-field-225" className="text-sm font-semibold text-ink-secondary">Jumlah <span className="text-status-danger-fg">*</span></Label>
                                                                <Input id="inq-field-225" 
                                                                    type="number" min="1"
                                                                    value={data.details.jumlah} 
                                                                    onChange={e => handleDetailChange('jumlah', e.target.value)} 
                                                                    required 
                                                                    placeholder="Jumlah Unit"
                                                                    className="mt-1.5 h-12 rounded-xl border-line"
                                                                />
                                                            </div>
                                                            <div>
                                                                <Label htmlFor="inq-field-236" className="text-sm font-semibold text-ink-secondary">Berat (kg) <span className="text-status-danger-fg">*</span></Label>
                                                                <Input id="inq-field-236" 
                                                                    type="number" step="0.01" min="0"
                                                                    value={data.details.berat} 
                                                                    onChange={e => handleDetailChange('berat', e.target.value)} 
                                                                    required 
                                                                    placeholder="Estimasi Berat"
                                                                    className="mt-1.5 h-12 rounded-xl border-line"
                                                                />
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-4">
                                                            <div>
                                                                <Label className="text-sm font-semibold text-ink-secondary">Target Delivery <span className="text-status-danger-fg">*</span></Label>
                                                                <Popover>
                                                                    <PopoverTrigger asChild>
                                                                        <Button
                                                                            variant={"outline"}
                                                                            className={cn(
                                                                                "w-full mt-1.5 h-12 rounded-xl border-slate-200 justify-start text-left font-normal bg-white hover:bg-slate-50",
                                                                                !data.details.target_delivery && "text-muted-foreground"
                                                                            )}
                                                                        >
                                                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                                                            {data.details.target_delivery ? format(new Date(data.details.target_delivery), "PPP") : <span>Pilih Tanggal</span>}
                                                                        </Button>
                                                                    </PopoverTrigger>
                                                                    <PopoverContent className="w-auto p-0 rounded-xl" align="start">
                                                                        <Calendar
                                                                            mode="single"
                                                                            selected={data.details.target_delivery ? new Date(data.details.target_delivery) : undefined}
                                                                            onSelect={(date) => handleDetailChange('target_delivery', date ? format(date, 'yyyy-MM-dd') : '')}
                                                                            initialFocus
                                                                        />
                                                                    </PopoverContent>
                                                                </Popover>
                                                            </div>
                                                            <div>
                                                                <Label className="text-sm font-semibold text-ink-secondary">Metode Pembayaran <span className="text-status-danger-fg">*</span></Label>
                                                                <Select
                                                                    value={data.details.terms_of_payment}
                                                                    onValueChange={(value) => handleDetailChange('terms_of_payment', value)}
                                                                    required
                                                                >
                                                                    <SelectTrigger aria-label="Metode Pembayaran" className="w-full mt-1.5 h-12 rounded-xl border-line bg-surface hover:bg-canvas">
                                                                        <SelectValue placeholder="-- Pilih Pembayaran --" />
                                                                    </SelectTrigger>
                                                                    <SelectContent className="rounded-xl">
                                                                        <SelectItem value="Transfer">Transfer Bank</SelectItem>
                                                                        <SelectItem value="COD">Cash on Delivery (COD)</SelectItem>
                                                                    </SelectContent>
                                                                </Select>
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <Label htmlFor="inq-field-291" className="text-sm font-semibold text-ink-secondary">Keterangan / Informasi Lanjutan</Label>
                                                            <Textarea id="inq-field-291" 
                                                                rows={4}
                                                                value={data.details.keterangan} 
                                                                onChange={e => handleDetailChange('keterangan', e.target.value)} 
                                                                placeholder="Deskripsi tambahan atau catatan khusus untuk pesanan ini..."
                                                                className="mt-1.5 rounded-xl border-line"
                                                            />
                                                        </div>
                                                        <div>
                                                            <Label className="text-sm font-semibold text-ink-secondary">Unggah Gambar Kerja (Pengganti) <span className="text-ink-muted font-normal">(Opsional)</span></Label>
                                                            
                                                            {inquiry.attachment_path && (
                                                                <div className="mt-2 mb-3 bg-blue-50/50 p-3 rounded-lg border border-blue-100 flex justify-between items-center">
                                                                    <p className="text-sm text-blue-800">Lampiran Lama Tersimpan</p>
                                                                    <a href={`/storage/${inquiry.attachment_path}`} target="_blank" className="text-xs bg-surface text-blue-600 font-semibold px-3 py-1.5 rounded-full border border-blue-200 hover:bg-blue-600 hover:text-white transition-colors" rel="noreferrer">
                                                                        Lihat Gambar/Dokumen
                                                                    </a>
                                                                </div>
                                                            )}

                                                            <div className="p-1 border border-line rounded-xl bg-surface shadow-sm flex items-center">
                                                                <Input 
                                                                    type="file"
                                                                aria-label="Lampiran dokumen pendukung (opsional)" 
                                                                    className="cursor-pointer file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 border-none shadow-none"
                                                                    onChange={e => setData('attachment', e.target.files[0])}
                                                                    accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.rar,.png,.jpg,.jpeg"
                                                                />
                                                            </div>
                                                            <p className="text-xs text-ink-muted mt-2 ml-1">Kosongkan jika tidak ingin mengganti file. Format: PDF, Gambar, ZIP (Maks. 10MB)</p>
                                                            {errors.attachment && <p className="text-sm text-status-danger-fg font-medium mt-1">{errors.attachment}</p>}
                                                        </div>
                                                    </div>
                                                </div>

                                            </div>
                                        )}

                                        {(data.request_type === 'Konsultasi' || data.request_type === 'Pelatihan') && (
                                            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                                
                                                {/* Informasi Pemesan */}
                                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                                    <div className="lg:col-span-4 space-y-1">
                                                        <FieldLabel className="text-base font-bold text-ink">Informasi Pemesan / Instansi</FieldLabel>
                                                        <p className="text-sm text-ink-muted">Data individu atau instansi yang akan melakukan kegiatan.</p>
                                                    </div>
                                                    <div className="lg:col-span-8 space-y-4">
                                                        <div>
                                                            <Label htmlFor="inq-field-340" className="text-sm font-semibold text-ink-secondary">Nama Pemesan / Instansi <span className="text-status-danger-fg">*</span></Label>
                                                            <Input id="inq-field-340" 
                                                                value={data.details.pemesan} 
                                                                onChange={e => handleDetailChange('pemesan', e.target.value)} 
                                                                required 
                                                                placeholder="Nama instansi atau perorangan"
                                                                className="mt-1.5 h-12 rounded-xl border-line"
                                                            />
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-4">
                                                            {data.request_type === 'Pelatihan' && (
                                                                <div>
                                                                    <Label className="text-sm font-semibold text-ink-secondary">Tanggal Pelaksanaan <span className="text-status-danger-fg">*</span></Label>
                                                                    <Popover>
                                                                        <PopoverTrigger asChild>
                                                                            <Button
                                                                                variant={"outline"}
                                                                                className={cn(
                                                                                    "w-full mt-1.5 h-12 rounded-xl border-slate-200 justify-start text-left font-normal bg-white hover:bg-slate-50",
                                                                                    !data.details.tanggal_pelaksanaan && "text-muted-foreground"
                                                                                )}
                                                                            >
                                                                                <CalendarIcon className="mr-2 h-4 w-4" />
                                                                                {data.details.tanggal_pelaksanaan ? format(new Date(data.details.tanggal_pelaksanaan), "PPP") : <span>Pilih Tanggal</span>}
                                                                            </Button>
                                                                        </PopoverTrigger>
                                                                        <PopoverContent className="w-auto p-0 rounded-xl" align="start">
                                                                            <Calendar
                                                                                mode="single"
                                                                                selected={data.details.tanggal_pelaksanaan ? new Date(data.details.tanggal_pelaksanaan) : undefined}
                                                                                onSelect={(date) => handleDetailChange('tanggal_pelaksanaan', date ? format(date, 'yyyy-MM-dd') : '')}
                                                                                initialFocus
                                                                            />
                                                                        </PopoverContent>
                                                                    </Popover>
                                                                </div>
                                                            )}
                                                            <div className={data.request_type !== 'Pelatihan' ? 'md:col-span-2' : ''}>
                                                                <Label className="text-sm font-semibold text-ink-secondary">Metode Pembayaran <span className="text-status-danger-fg">*</span></Label>
                                                                <Select
                                                                    value={data.details.terms_of_payment}
                                                                    onValueChange={(value) => handleDetailChange('terms_of_payment', value)}
                                                                    required
                                                                >
                                                                    <SelectTrigger aria-label="Metode Pembayaran" className="w-full mt-1.5 h-12 rounded-xl border-line bg-surface hover:bg-canvas">
                                                                        <SelectValue placeholder="-- Pilih Pembayaran --" />
                                                                    </SelectTrigger>
                                                                    <SelectContent className="rounded-xl">
                                                                        <SelectItem value="Transfer">Transfer Bank</SelectItem>
                                                                        <SelectItem value="COD">Cash on Delivery (COD)</SelectItem>
                                                                    </SelectContent>
                                                                </Select>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="border-t border-line" />

                                                {/* Spesifikasi Kegiatan */}
                                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                                    <div className="lg:col-span-4 space-y-1">
                                                        <FieldLabel className="text-base font-bold text-ink">Spesifikasi Kegiatan</FieldLabel>
                                                        <p className="text-sm text-ink-muted">Detail referensi, deskripsi layanan, serta dokumen pendukung.</p>
                                                    </div>
                                                    <div className="lg:col-span-8 space-y-6">
                                                        {data.request_type === 'Pelatihan' && (
                                                            <div>
                                                                <Label htmlFor="inq-field-408" className="text-sm font-semibold text-ink-secondary">Terms of References / Materi <span className="text-status-danger-fg">*</span></Label>
                                                                <Textarea id="inq-field-408" 
                                                                    rows={3}
                                                                    value={data.details.terms_of_reference} 
                                                                    onChange={e => handleDetailChange('terms_of_reference', e.target.value)} 
                                                                    required 
                                                                    placeholder="Referensi kegiatan..."
                                                                    className="mt-1.5 rounded-xl border-line"
                                                                />
                                                            </div>
                                                        )}

                                                        <div className="space-y-3 bg-canvas p-6 rounded-lg border border-line shadow-inner">
                                                            <div className="flex justify-between items-center mb-2">
                                                                <Label className="text-base font-bold text-ink">Tabel Rincian Kebutuhan <span className="text-status-danger-fg">*</span></Label>
                                                                <Button type="button" variant="outline" size="sm" onClick={addDescriptionRow} className="gap-2 rounded-xl bg-surface">
                                                                    <Plus className="w-4 h-4" /> Tambah Baris
                                                                </Button>
                                                            </div>
                                                            
                                                            <div className="space-y-4">
                                                                {data.details.descriptions.map((desc, idx) => (
                                                                    <div key={idx} className="flex gap-4 items-start bg-surface p-4 rounded-xl border border-line shadow-sm">
                                                                        <div className="flex-1 space-y-2">
                                                                            <Label htmlFor="inq-field-432" className="text-xs font-semibold text-ink-muted uppercase">Judul Aspek</Label>
                                                                            <Input id="inq-field-432" 
                                                                                placeholder="Misal: Durasi" 
                                                                                value={desc.judul}
                                                                                onChange={e => handleDescriptionChange(idx, 'judul', e.target.value)}
                                                                                required
                                                                                className="h-10"
                                                                            />
                                                                        </div>
                                                                        <div className="flex-[2] space-y-2">
                                                                            <Label htmlFor="inq-field-442" className="text-xs font-semibold text-ink-muted uppercase">Deskripsi Detail</Label>
                                                                            <Textarea id="inq-field-442" 
                                                                                placeholder="Penjelasan..." 
                                                                                rows={2}
                                                                                value={desc.deskripsi}
                                                                                onChange={e => handleDescriptionChange(idx, 'deskripsi', e.target.value)}
                                                                                required
                                                                            />
                                                                        </div>
                                                                        {data.details.descriptions.length > 1 && (
                                                                            <Button 
                                                                                type="button" 
                                                                                variant="ghost" 
                                                                                size="icon" 
                                                                                className="mt-6 text-status-danger-fg hover:text-status-danger-fg hover:bg-status-danger-bg rounded-lg"
                                                                                onClick={() => removeDescriptionRow(idx)}
                                                                            >
                                                                                <Trash2 className="w-5 h-5" />
                                                                            </Button>
                                                                        )}
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>

                                                        <div>
                                                            <Label className="text-sm font-semibold text-ink-secondary">Unggah Dokumen Pendukung Lanjutan (Pengganti) <span className="text-ink-muted font-normal">(Opsional)</span></Label>
                                                            
                                                            {inquiry.attachment_path && (
                                                                <div className="mt-2 mb-3 bg-primary/10 p-3 rounded-lg border border-primary/20 flex justify-between items-center">
                                                                    <p className="text-sm text-primary">Lampiran Lama Tersimpan</p>
                                                                    <a href={`/storage/${inquiry.attachment_path}`} target="_blank" className="text-xs bg-surface text-primary font-semibold px-3 py-1.5 rounded-full border border-primary/20 hover:bg-primary hover:text-primary-foreground transition-colors" rel="noreferrer">
                                                                        Lihat Lampiran
                                                                    </a>
                                                                </div>
                                                            )}

                                                            <div className="p-1 border border-line rounded-xl bg-surface shadow-sm flex items-center">
                                                                <Input 
                                                                    type="file"
                                                                aria-label="Lampiran dokumen pendukung (opsional)" 
                                                                    className="cursor-pointer file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 border-none shadow-none"
                                                                    onChange={e => setData('attachment', e.target.files[0])}
                                                                    accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.rar"
                                                                />
                                                            </div>
                                                            <p className="text-xs text-ink-muted mt-2 ml-1">Kosongkan jika tidak ingin mengganti file. Format: PDF, Word, Excel, ZIP (Maks. 10MB)</p>
                                                            {errors.attachment && <p className="text-sm text-status-danger-fg font-medium mt-1">{errors.attachment}</p>}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Action Bar */}
                        <div className="mt-8 p-6 bg-surface shadow-xl shadow-slate-200/50 rounded-lg border border-line flex flex-col md:flex-row items-center justify-between gap-6 sticky bottom-8 z-20">
                            <div className="flex items-center gap-4 w-full md:w-auto">
                                <div className="p-3 rounded-lg shadow-inner shrink-0 bg-primary/10 text-primary">
                                    <Send className="w-6 h-6" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-ink">Perbarui RFQ ke DPB</p>
                                    <p className="text-xs text-ink-muted">
                                        Perubahan data ini akan dimutakhirkan ke antrean <strong className="text-primary">Divisi Pengembangan Bisnis</strong>.
                                    </p>
                                </div>
                            </div>
                            <Button 
                                type="submit" 
                                disabled={processing || !data.request_type} 
                                className="w-full md:w-auto h-14 px-10 text-base font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl shadow-md transition-all hover:scale-[1.02] active:scale-95 gap-2"
                            >
                                {processing ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                                Simpan Perubahan RFQ
                            </Button>
                        </div>
                    </form>
                    
                    <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
                        <AlertDialogContent className="rounded-lg">
                            <AlertDialogHeader>
                                <AlertDialogTitle className="text-xl">Simpan Perubahan Inquiry?</AlertDialogTitle>
                                <AlertDialogDescription className="text-base mt-2 text-ink-secondary">
                                    Apakah Anda yakin semua perbaikan detail formulir <strong>{data.request_type}</strong> ini sudah tepat?
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="mt-6">
                                <AlertDialogCancel disabled={processing} className="rounded-xl font-semibold">Periksa Kembali</AlertDialogCancel>
                                <AlertDialogAction onClick={submit} disabled={processing} className="rounded-xl font-semibold bg-blue-600 hover:bg-blue-700 text-white">
                                    Ya, Simpan Perubahan
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </div>
            </div>
        </CustomerLayout>
    );
}
