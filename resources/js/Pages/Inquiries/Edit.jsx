import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, ArrowLeft, Plus, Trash2 } from 'lucide-react';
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
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Edit Inquiry (RFQ)</h2>
                    <Link href={route('inquiries.index')}>
                        <Button variant="outline" size="sm" className="gap-2">
                            <ArrowLeft className="w-4 h-4" />
                            Kembali
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title={`Edit Inquiry #${inquiry.id}`} />

            <div className="py-8">
                <div className="max-w-4xl mx-auto sm:px-6 lg:px-8">
                    <Card className="border-none shadow-md">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-8">
                            <CardTitle className="text-2xl text-slate-900">Edit Form RFQ</CardTitle>
                            <CardDescription className="text-slate-500 mt-2">
                                Perbaiki detail pesanan Anda. (Nomor Dokumen: <strong>{inquiry.document_number}</strong>)
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-8">
                            <form onSubmit={submit} className="space-y-8">
                                <div className="space-y-3">
                                    <Label htmlFor="request_type" className="text-sm font-semibold text-slate-700">Tipe Layanan <span className="text-red-500">*</span></Label>
                                    <select
                                        id="request_type"
                                        className="flex h-10 w-full items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-950 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                        value={data.request_type}
                                        onChange={(e) => setData('request_type', e.target.value)}
                                        required
                                    >
                                        <option value="" disabled>-- Pilih Tipe Layanan --</option>
                                        {requestTypes.map((type, idx) => (
                                            <option key={idx} value={type}>{type}</option>
                                        ))}
                                    </select>
                                    {errors.request_type && <p className="text-sm text-red-500 font-medium">{errors.request_type}</p>}
                                </div>

                                {data.request_type === 'Produksi Rekayasa' && (
                                    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <div className="space-y-3">
                                                <Label className="text-sm font-semibold text-slate-700">Nama Lengkap / Instansi<span className="text-red-500">*</span></Label>
                                                <Input 
                                                    value={data.details.pemesan} 
                                                    onChange={e => handleDetailChange('pemesan', e.target.value)} 
                                                    required 
                                                    placeholder="Masukkan Nama Lengkap / Instansi"
                                                />
                                            </div>
                                            <div className="space-y-3">
                                                <Label className="text-sm font-semibold text-slate-700">Kontak Pemesan (No.Telp/Email) <span className="text-red-500">*</span></Label>
                                                <Input 
                                                    value={data.details.kontak} 
                                                    onChange={e => handleDetailChange('kontak', e.target.value)} 
                                                    required 
                                                    placeholder="Masukkan Kontak Pemesan"
                                                />
                                            </div>
                                            <div className="space-y-3">
                                                <Label className="text-sm font-semibold text-slate-700">Nama Barang <span className="text-red-500">*</span></Label>
                                                <Input 
                                                    value={data.details.nama_barang} 
                                                    onChange={e => handleDetailChange('nama_barang', e.target.value)} 
                                                    required 
                                                    placeholder="Masukkan Nama Barang"
                                                />
                                            </div>
                                            <div className="space-y-3">
                                                <Label className="text-sm font-semibold text-slate-700">Target Delivery <span className="text-red-500">*</span></Label>
                                                <Input 
                                                    type="date"
                                                    value={data.details.target_delivery} 
                                                    onChange={e => handleDetailChange('target_delivery', e.target.value)} 
                                                    required 
                                                />
                                            </div>
                                            <div className="space-y-3">
                                                <Label className="text-sm font-semibold text-slate-700">Jumlah <span className="text-red-500">*</span></Label>
                                                <Input 
                                                    type="number"
                                                    min="1"
                                                    value={data.details.jumlah} 
                                                    onChange={e => handleDetailChange('jumlah', e.target.value)} 
                                                    required 
                                                    placeholder="Masukkan Jumlah"
                                                />
                                            </div>
                                            <div className="space-y-3">
                                                <Label className="text-sm font-semibold text-slate-700">Berat (kg) <span className="text-red-500">*</span></Label>
                                                <Input 
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={data.details.berat} 
                                                    onChange={e => handleDetailChange('berat', e.target.value)} 
                                                    required 
                                                    placeholder="Masukkan Berat"
                                                />
                                            </div>
                                            <div className="space-y-3">
                                                <Label className="text-sm font-semibold text-slate-700">Terms of Payment <span className="text-red-500">*</span></Label>
                                                <select
                                                    className="flex h-10 w-full items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-950 focus:ring-offset-2"
                                                    value={data.details.terms_of_payment}
                                                    onChange={e => handleDetailChange('terms_of_payment', e.target.value)}
                                                    required
                                                >
                                                    <option value="" disabled>-- Pilih Pembayaran --</option>
                                                    <option value="Transfer">Transfer</option>
                                                    <option value="COD">Cash on Delivery (COD)</option>
                                                </select>
                                            </div>
                                        </div>

                                        <div className="space-y-3">
                                            <Label className="text-sm font-semibold text-slate-700">Keterangan / Informasi Lanjutan</Label>
                                            <Textarea 
                                                rows={4}
                                                value={data.details.keterangan} 
                                                onChange={e => handleDetailChange('keterangan', e.target.value)} 
                                                placeholder="Masukkan Keterangan / Informasi Lanjutan"
                                            />
                                        </div>
                                    </div>
                                )}

                                {(data.request_type === 'Konsultasi' || data.request_type === 'Pelatihan') && (
                                    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <div className="space-y-3">
                                                <Label className="text-sm font-semibold text-slate-700">Nama Pemesan / Instansi <span className="text-red-500">*</span></Label>
                                                <Input 
                                                    value={data.details.pemesan} 
                                                    onChange={e => handleDetailChange('pemesan', e.target.value)} 
                                                    required 
                                                    placeholder="Nama instansi atau perorangan"
                                                />
                                            </div>
                                            
                                            {data.request_type === 'Pelatihan' && (
                                                <div className="space-y-3">
                                                    <Label className="text-sm font-semibold text-slate-700">Tanggal Pelaksanaan <span className="text-red-500">*</span></Label>
                                                    <Input 
                                                        type="date"
                                                        value={data.details.tanggal_pelaksanaan} 
                                                        onChange={e => handleDetailChange('tanggal_pelaksanaan', e.target.value)} 
                                                        required 
                                                    />
                                                </div>
                                            )}
                                            
                                            <div className="space-y-3">
                                                <Label className="text-sm font-semibold text-slate-700">Terms of Payment <span className="text-red-500">*</span></Label>
                                                <select
                                                    className="flex h-10 w-full items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-950 focus:ring-offset-2"
                                                    value={data.details.terms_of_payment}
                                                    onChange={e => handleDetailChange('terms_of_payment', e.target.value)}
                                                    required
                                                >
                                                    <option value="" disabled>-- Pilih Pembayaran --</option>
                                                    <option value="Transfer">Transfer</option>
                                                    <option value="COD">Cash on Delivery (COD)</option>
                                                </select>
                                            </div>
                                        </div>

                                        {data.request_type === 'Pelatihan' && (
                                            <div className="space-y-3">
                                                <Label className="text-sm font-semibold text-slate-700">Terms of References / Materi Kegiatan <span className="text-red-500">*</span></Label>
                                                <Textarea 
                                                    rows={3}
                                                    value={data.details.terms_of_reference} 
                                                    onChange={e => handleDetailChange('terms_of_reference', e.target.value)} 
                                                    required 
                                                    placeholder="Referensi kegiatan..."
                                                />
                                            </div>
                                        )}

                                        <div className="space-y-3 border p-4 rounded-xl bg-slate-50/50">
                                            <div className="flex justify-between items-center mb-4">
                                                <Label className="text-sm font-semibold text-slate-700">Tabel Deskripsi <span className="text-red-500">*</span></Label>
                                                <Button type="button" variant="outline" size="sm" onClick={addDescriptionRow} className="gap-2">
                                                    <Plus className="w-4 h-4" /> Tambah Baris
                                                </Button>
                                            </div>
                                            
                                            {data.details.descriptions.map((desc, idx) => (
                                                <div key={idx} className="flex gap-4 items-start bg-white p-3 rounded-lg border border-slate-200">
                                                    <div className="flex-1 space-y-2">
                                                        <Input 
                                                            placeholder="Judul" 
                                                            value={desc.judul}
                                                            onChange={e => handleDescriptionChange(idx, 'judul', e.target.value)}
                                                            required
                                                        />
                                                    </div>
                                                    <div className="flex-[2] space-y-2">
                                                        <Textarea 
                                                            placeholder="Deskripsi" 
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
                                                            className="text-red-500 hover:text-red-700 hover:bg-red-50"
                                                            onClick={() => removeDescriptionRow(idx)}
                                                        >
                                                            <Trash2 className="w-5 h-5" />
                                                        </Button>
                                                    )}
                                                </div>
                                            ))}
                                        </div>

                                        <div className="space-y-3">
                                            <Label className="text-sm font-semibold text-slate-700">Ganti Catatan / Keterangan (Opsional)</Label>
                                            {inquiry.attachment_path && (
                                                <p className="text-xs text-slate-500 mb-2">File saat ini: <a href={`/storage/${inquiry.attachment_path}`} target="_blank" className="text-blue-500 underline" rel="noreferrer">Lihat Lampiran</a></p>
                                            )}
                                            <Input 
                                                type="file" 
                                                className="cursor-pointer file:mr-4 file:py-1 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                                                onChange={e => setData('attachment', e.target.files[0])}
                                                accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.rar"
                                            />
                                            {errors.attachment && <p className="text-sm text-red-500 font-medium">{errors.attachment}</p>}
                                        </div>
                                    </div>
                                )}

                                <div className="pt-6 border-t border-slate-100 flex justify-end">
                                    <Button 
                                        type="button" 
                                        onClick={() => {
                                            if (data.request_type) setIsConfirming(true);
                                        }}
                                        disabled={processing || !data.request_type} 
                                        className="min-w-[140px] bg-blue-600 hover:bg-blue-700 text-white"
                                    >
                                        {processing ? (
                                            <>
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                Memproses...
                                            </>
                                        ) : (
                                            'Simpan Perubahan'
                                        )}
                                    </Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>
                </div>
            </div>

            <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Konfirmasi Perubahan Inquiry</AlertDialogTitle>
                        <AlertDialogDescription>
                            Apakah Anda yakin detail pesanan dan deskripsi yang baru ini sudah benar? Tim kami akan meninjau perubahan ini.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Periksa Kembali</AlertDialogCancel>
                        <AlertDialogAction onClick={submit} disabled={processing} className="bg-blue-600 hover:bg-blue-700 text-white">
                            Ya, Simpan Perubahan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
