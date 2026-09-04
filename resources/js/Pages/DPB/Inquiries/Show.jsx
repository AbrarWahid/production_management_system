import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Loader2, CheckCircle2, XCircle, Building2, Settings, AlertCircle, Wrench, RefreshCw, PlusCircle, FileText, Box, Lightbulb, CheckSquare, XSquare, Briefcase } from 'lucide-react';
import { Field, FieldLabel, FieldGroup, FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
import { usePage } from '@inertiajs/react';

const RadioCard = ({ value, id, icon: Icon, title, description, selectedValue, disabled, className = '' }) => {
    const isSelected = selectedValue === value;
    return (
        <Label
            htmlFor={id}
            className={`group relative flex cursor-pointer rounded-2xl border p-4 transition-all focus:outline-none flex-1 hover:bg-slate-50 ${
                disabled ? 'opacity-50 cursor-not-allowed' : ''
            } ${
                isSelected 
                    ? 'border-primary ring-2 ring-primary/20 bg-primary/5 shadow-sm' 
                    : 'border-slate-200 bg-white shadow-sm'
            } ${className}`}
        >
            {isSelected && (
                <div className="absolute top-4 right-4 text-primary animate-in zoom-in duration-200">
                    <CheckCircle2 className="w-5 h-5" />
                </div>
            )}
            <div className="flex items-start gap-4 w-full">
                <div className="mt-1 shrink-0">
                    <RadioGroupItem value={value} id={id} disabled={disabled} />
                </div>
                <div className="flex flex-1 items-start gap-3 min-w-0">
                    {Icon && (
                        <div className={`rounded-xl p-2.5 shrink-0 transition-colors ${isSelected ? 'bg-primary text-primary-foreground shadow-sm' : 'bg-slate-100 text-slate-500 group-hover:bg-slate-200'}`}>
                            <Icon className="h-5 w-5" />
                        </div>
                    )}
                    <div className="flex flex-col gap-1 pt-0.5 pr-2 min-w-0">
                        <span className={`text-sm font-bold leading-tight break-words ${isSelected ? 'text-primary' : 'text-slate-700'}`}>{title}</span>
                        {description && <span className="text-xs text-slate-500 leading-snug break-words">{description}</span>}
                    </div>
                </div>
            </div>
        </Label>
    );
};

export default function Show({ inquiry, vendors }) {
    const { auth } = usePage().props;
    const isKetuaDpb = auth.user.role === 'ketua_dpb';
    const isSpecialRequest = ['Konsultasi', 'Pelatihan'].includes(inquiry.request_type);

    const { data, setData, patch, processing, errors } = useForm({
        feasibility_status: inquiry.feasibility_status,
        vendor_id: '',
        sifat_pesanan: inquiry.sifat_pesanan || '',
        jenis_pesanan: inquiry.jenis_pesanan || '',
        dasar_pesanan: inquiry.dasar_pesanan || '',
        status_gambar_kerja: inquiry.status_gambar_kerja || '',
        no_gambar: inquiry.no_gambar || '',
        contoh_benda_jadi: inquiry.contoh_benda_jadi || '',
    });

    const [showDialog, setShowDialog] = useState(false);

    const submit = () => {
        if (data.feasibility_status) {
            patch(route('dpb.inquiries.feasibility', inquiry.id), {
                onFinish: () => setShowDialog(false)
            });
        }
    };

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Feasibility Review</h2>
                    <Link href={route('dpb.inquiries.index')}>
                        <Button variant="outline" size="sm" className="gap-2">
                            <ArrowLeft className="w-4 h-4" />
                            Kembali
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title={`Evaluasi Inquiry #${inquiry.id}`} />

            <div className="py-12 bg-slate-50/50 min-h-[calc(100vh-4rem)]">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    
                    {/* HEADER HERO SECTION */}
                    <div className="mb-10 flex flex-col md:flex-row items-start md:items-end justify-between gap-6 pb-6 border-b border-slate-200">
                        <div className="space-y-2">
                            <h1 className="text-3xl font-bold tracking-tight text-slate-900">Checkout Evaluasi</h1>
                            <p className="text-slate-500 max-w-lg">Selesaikan form evaluasi di bawah dengan hati-hati. Data inquiry dapat Anda pantau di sisi kanan layar Anda.</p>
                        </div>
                    </div>

                    <div className="flex flex-col xl:flex-row gap-10 items-start">
                        {/* LEFT COLUMN: MAIN FORM */}
                        <div className="flex-1 w-full max-w-4xl space-y-8">
                            
                            {/* STEP 1: Detail Evaluasi */}
                            <Card className="border-slate-200 shadow-sm overflow-hidden rounded-3xl">
                                <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-6 px-6 sm:px-8">
                                    <div className="flex items-center gap-4">
                                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary font-bold text-xl border border-primary/20 shadow-sm">1</div>
                                        <div>
                                            <CardTitle className="text-xl">Detail Evaluasi Produksi</CardTitle>
                                            <CardDescription className="text-sm mt-1">Lengkapi parameter teknis untuk pesanan ini sebelum menentukan kelayakan.</CardDescription>
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="p-6 sm:p-8">
                                    <div className="space-y-8">
                                        
                                        {/* ROW 1: Sifat Pesanan */}
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                            <div className="lg:col-span-4 space-y-1">
                                                <FieldLabel className="text-base font-bold text-slate-900">Sifat Pesanan</FieldLabel>
                                                <p className="text-sm text-slate-500">Tentukan sifat prioritas atau jenis rekayasa pesanan.</p>
                                            </div>
                                            <div className="lg:col-span-8">
                                                <Field>
                                                    <RadioGroup
                                                        value={data.sifat_pesanan}
                                                        onValueChange={(val) => setData('sifat_pesanan', val)}
                                                        className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                                                        disabled={isKetuaDpb}
                                                    >
                                                        {isSpecialRequest ? (
                                                            <>
                                                                <RadioCard value="Pesanan Normal" id="sifat-1" title="Pesanan Normal" icon={Settings} selectedValue={data.sifat_pesanan} disabled={isKetuaDpb} />
                                                                <RadioCard value="Pesanan Khusus" id="sifat-special-2" title="Pesanan Khusus" icon={AlertCircle} selectedValue={data.sifat_pesanan} disabled={isKetuaDpb} />
                                                                <RadioCard value="Lainnya" id="sifat-special-3" title="Lainnya" icon={PlusCircle} selectedValue={data.sifat_pesanan} disabled={isKetuaDpb} />
                                                            </>
                                                        ) : (
                                                            <>
                                                                <RadioCard value="Pekerjaan Normal" id="sifat-1" title="Pekerjaan Normal" icon={Settings} selectedValue={data.sifat_pesanan} disabled={isKetuaDpb} />
                                                                <RadioCard value="Pekerjaan Rekayasa (Engineering)" id="sifat-2" title="Pekerjaan Rekayasa" icon={Wrench} selectedValue={data.sifat_pesanan} disabled={isKetuaDpb} />
                                                            </>
                                                        )}
                                                    </RadioGroup>
                                                    <FieldError>{errors.sifat_pesanan}</FieldError>
                                                </Field>
                                            </div>
                                        </div>

                                        {!isSpecialRequest && (
                                            <>
                                                <div className="border-t border-slate-100" />
                                                
                                                {/* ROW 2: Jenis Pesanan */}
                                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                                    <div className="lg:col-span-4 space-y-1">
                                                        <FieldLabel className="text-base font-bold text-slate-900">Jenis Pesanan</FieldLabel>
                                                        <p className="text-sm text-slate-500">Apakah ini pesanan ulang atau produk baru?</p>
                                                    </div>
                                                    <div className="lg:col-span-8">
                                                        <Field>
                                                            <RadioGroup
                                                                value={data.jenis_pesanan}
                                                                onValueChange={(val) => setData('jenis_pesanan', val)}
                                                                className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                                                                disabled={isKetuaDpb}
                                                            >
                                                                <RadioCard value="Pesanan ulang" id="jenis-1" title="Pesanan Ulang" icon={RefreshCw} selectedValue={data.jenis_pesanan} disabled={isKetuaDpb} />
                                                                <RadioCard value="Pesanan baru" id="jenis-2" title="Pesanan Baru" icon={PlusCircle} selectedValue={data.jenis_pesanan} disabled={isKetuaDpb} />
                                                            </RadioGroup>
                                                            <FieldError>{errors.jenis_pesanan}</FieldError>
                                                        </Field>
                                                    </div>
                                                </div>

                                                <div className="border-t border-slate-100" />

                                                {/* ROW 3: Pesanan Berdasarkan */}
                                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                                    <div className="lg:col-span-4 space-y-1">
                                                        <FieldLabel className="text-base font-bold text-slate-900">Dasar Pesanan</FieldLabel>
                                                        <p className="text-sm text-slate-500">Pilih sumber referensi utama untuk pesanan ini.</p>
                                                    </div>
                                                    <div className="lg:col-span-8 space-y-6">
                                                        <Field>
                                                            <RadioGroup
                                                                value={data.dasar_pesanan}
                                                                onValueChange={(val) => setData('dasar_pesanan', val)}
                                                                className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                                                                disabled={isKetuaDpb}
                                                            >
                                                                <RadioCard value="Gambar kerja" id="dasar-1" title="Gambar Kerja" icon={FileText} selectedValue={data.dasar_pesanan} disabled={isKetuaDpb} />
                                                                <RadioCard value="Contoh barang jadi" id="dasar-2" title="Barang Jadi" icon={Box} selectedValue={data.dasar_pesanan} disabled={isKetuaDpb} />
                                                                <RadioCard value="Ide desain produk" id="dasar-3" title="Ide Desain" icon={Lightbulb} selectedValue={data.dasar_pesanan} disabled={isKetuaDpb} />
                                                                <RadioCard value="Lainnya" id="dasar-4" title="Lainnya" icon={PlusCircle} selectedValue={data.dasar_pesanan} disabled={isKetuaDpb} />
                                                            </RadioGroup>
                                                            <FieldError>{errors.dasar_pesanan}</FieldError>
                                                        </Field>

                                                        {/* Sub-form: Gambar Kerja */}
                                                        {data.dasar_pesanan === 'Gambar kerja' && (
                                                            <div className="space-y-6 bg-slate-50/80 p-6 rounded-2xl border border-slate-100 shadow-inner animate-in fade-in duration-300">
                                                                
                                                                {inquiry.attachment_path && (
                                                                    <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100 flex items-center justify-between">
                                                                        <div className="flex items-center gap-3">
                                                                            <div className="p-2 bg-blue-100 rounded-lg text-blue-600">
                                                                                <FileText className="w-5 h-5" />
                                                                            </div>
                                                                            <div>
                                                                                <p className="text-sm font-semibold text-slate-800">Gambar Kerja Customer</p>
                                                                                <p className="text-xs text-slate-500">File referensi yang diunggah klien</p>
                                                                            </div>
                                                                        </div>
                                                                        <a href={`/storage/${inquiry.attachment_path}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 px-4 h-9 bg-white border border-blue-200 text-blue-600 hover:bg-blue-600 hover:text-white rounded-lg text-sm font-semibold transition-colors shadow-sm">
                                                                            Lihat File
                                                                        </a>
                                                                    </div>
                                                                )}

                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                                    <Field>
                                                                        <FieldLabel className="font-semibold text-slate-700">Status Gambar kerja</FieldLabel>
                                                                        <Select value={data.status_gambar_kerja} onValueChange={(v) => setData('status_gambar_kerja', v)} disabled={isKetuaDpb}>
                                                                            <SelectTrigger className="bg-white border-slate-200">
                                                                                <SelectValue placeholder="Pilih status" />
                                                                            </SelectTrigger>
                                                                            <SelectContent>
                                                                                <SelectItem value="Ok">Ok</SelectItem>
                                                                                <SelectItem value="Perlu Perbaikan">Perlu Perbaikan</SelectItem>
                                                                                <SelectItem value="Buat baru">Buat baru</SelectItem>
                                                                            </SelectContent>
                                                                        </Select>
                                                                        <FieldError>{errors.status_gambar_kerja}</FieldError>
                                                                    </Field>
                                                                    <Field>
                                                                        <FieldLabel htmlFor="no_gambar" className="font-semibold text-slate-700">No. Gambar / Bagian No</FieldLabel>
                                                                        <Input 
                                                                            id="no_gambar" 
                                                                            value={data.no_gambar} 
                                                                            onChange={e => setData('no_gambar', e.target.value)} 
                                                                            placeholder="Masukkan nomor..." 
                                                                            disabled={isKetuaDpb}
                                                                            className="bg-white border-slate-200"
                                                                        />
                                                                        <FieldError>{errors.no_gambar}</FieldError>
                                                                    </Field>
                                                                </div>
                                                            </div>
                                                        )}

                                                        {/* Sub-form: Barang Jadi */}
                                                        {data.dasar_pesanan === 'Contoh barang jadi' && (
                                                            <Field className="bg-slate-50/80 p-6 rounded-2xl border border-slate-100 shadow-inner animate-in fade-in duration-300">
                                                                <FieldLabel className="font-semibold text-slate-700 mb-2">Contoh benda jadi</FieldLabel>
                                                                <RadioGroup
                                                                    value={data.contoh_benda_jadi}
                                                                    onValueChange={(val) => setData('contoh_benda_jadi', val)}
                                                                    className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                                                                    disabled={isKetuaDpb}
                                                                >
                                                                    <RadioCard value="Ada" id="benda-1" title="Tersedia" icon={CheckSquare} selectedValue={data.contoh_benda_jadi} disabled={isKetuaDpb} />
                                                                    <RadioCard value="Tidak ada" id="benda-2" title="Tidak Tersedia" icon={XSquare} selectedValue={data.contoh_benda_jadi} disabled={isKetuaDpb} />
                                                                </RadioGroup>
                                                                <FieldError>{errors.contoh_benda_jadi}</FieldError>
                                                            </Field>
                                                        )}
                                                    </div>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>

                            {/* STEP 2: Keputusan Kelayakan */}
                            {!isKetuaDpb && !isSpecialRequest && (
                                <Card className="border-slate-200 shadow-sm overflow-hidden rounded-3xl">
                                    <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-6 px-6 sm:px-8">
                                        <div className="flex items-center gap-4">
                                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-200 text-slate-700 font-bold text-xl border border-slate-300 shadow-sm">2</div>
                                            <div>
                                                <CardTitle className="text-xl">Keputusan Kelayakan Final</CardTitle>
                                                <CardDescription className="text-sm mt-1">Tentukan metode penyelesaian pesanan ini dan konfirmasi.</CardDescription>
                                            </div>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="p-6 sm:p-8">
                                        <div className="space-y-8">
                                            
                                            {/* Final Decision Layout */}
                                            <div className="space-y-4">
                                                <div className="space-y-1">
                                                    <FieldLabel className="text-base font-bold text-slate-900">Metode Pengerjaan</FieldLabel>
                                                    <p className="text-sm text-slate-500">Pilih inhouse, vendor outhouse, atau tolak pesanan ini sepenuhnya.</p>
                                                </div>
                                                <div className="pt-2">
                                                    <RadioGroup 
                                                        value={data.feasibility_status || ''} 
                                                        onValueChange={val => setData('feasibility_status', val)}
                                                        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
                                                    >
                                                        <RadioCard
                                                            value="feasible_inhouse"
                                                            id="decision-inhouse"
                                                            icon={CheckCircle2}
                                                            title="Feasible Inhouse"
                                                            description="Dikerjakan Internal"
                                                            selectedValue={data.feasibility_status}
                                                        />
                                                        <RadioCard
                                                            value="feasible_outhouse"
                                                            id="decision-outhouse"
                                                            icon={Building2}
                                                            title="Feasible Outhouse"
                                                            description="Lempar ke Vendor"
                                                            selectedValue={data.feasibility_status}
                                                        />
                                                        <RadioCard
                                                            value="rejected"
                                                            id="decision-rejected"
                                                            icon={XCircle}
                                                            title="Tolak (Rejected)"
                                                            description="Tidak dikerjakan"
                                                            selectedValue={data.feasibility_status}
                                                        />
                                                    </RadioGroup>

                                                    {data.feasibility_status === 'feasible_outhouse' && (
                                                        <div className="animate-in slide-in-from-top-4 fade-in duration-300">
                                                            <div className="border-t border-slate-100 my-8" />
                                                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                                                                <div className="lg:col-span-4 space-y-1">
                                                                    <FieldLabel className="text-base font-bold text-slate-900 flex items-center gap-2">
                                                                        <Building2 className="w-5 h-5 text-slate-400" />
                                                                        Vendor Tujuan
                                                                    </FieldLabel>
                                                                    <p className="text-sm text-slate-500">Ketikkan nama vendor yang akan mengerjakan pesanan ini.</p>
                                                                </div>
                                                                <div className="lg:col-span-8">
                                                                    <Input
                                                                        type="text"
                                                                        className="w-full text-base rounded-xl border-slate-200 focus:ring-primary focus:border-primary bg-white h-12 px-4 shadow-sm placeholder:text-slate-400 text-slate-900"
                                                                        placeholder="Contoh: PT Vendor Maju Jaya..."
                                                                        value={data.vendor_id}
                                                                        onChange={e => setData('vendor_id', e.target.value)}
                                                                    />
                                                                    {errors.vendor_id && <p className="text-sm text-red-500 font-medium mt-2">{errors.vendor_id}</p>}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="pt-8 mt-6 border-t border-slate-100 flex justify-end">
                                                <Button 
                                                    type="button"
                                                    onClick={() => setShowDialog(true)}
                                                    disabled={processing || !data.feasibility_status}
                                                    size="lg"
                                                    className="px-10 h-14 text-base font-semibold bg-slate-900 hover:bg-slate-800 text-white shadow-xl shadow-slate-900/20 w-full sm:w-auto rounded-xl"
                                                >
                                                    {processing ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : null}
                                                    Konfirmasi Evaluasi
                                                </Button>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            )}
                            
                            {/* IF SPECIAL REQUEST BUTTON */}
                            {isSpecialRequest && !isKetuaDpb && (
                                <Card className="border-slate-200 shadow-sm overflow-hidden rounded-3xl">
                                    <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-6 px-6 sm:px-8">
                                        <div className="flex items-center gap-4">
                                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-200 text-slate-700 font-bold text-xl border border-slate-300 shadow-sm">2</div>
                                            <div>
                                                <CardTitle className="text-xl">Konfirmasi Final</CardTitle>
                                                <CardDescription className="text-sm mt-1">Konfirmasi pesanan khusus dan simpan ke sistem.</CardDescription>
                                            </div>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="p-6 sm:p-8">
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                                            <div className="lg:col-span-6 space-y-1">
                                                <p className="text-sm text-slate-500">Anda dapat langsung menyimpan evaluasi untuk pesanan khusus (Pelatihan/Konsultasi) ini. Sistem akan otomatis menandainya sebagai Feasible Inhouse.</p>
                                            </div>
                                            <div className="lg:col-span-6 flex justify-end">
                                                <Button 
                                                    type="button"
                                                    onClick={() => {
                                                        setData('feasibility_status', 'feasible_inhouse');
                                                        setShowDialog(true);
                                                    }}
                                                    disabled={processing}
                                                    size="lg"
                                                    className="px-10 h-14 text-base font-semibold w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white shadow-xl shadow-blue-900/20 rounded-xl"
                                                >
                                                    {processing ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <CheckCircle2 className="w-5 h-5 mr-2" />} 
                                                    Simpan Evaluasi Khusus
                                                </Button>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            )}
                        </div>

                        {/* RIGHT COLUMN: STICKY ORDER SUMMARY */}
                        <div className="w-full xl:w-[420px] shrink-0 xl:sticky xl:top-24 space-y-6">
                            <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm">
                                <div className="flex items-center gap-4 mb-6 pb-6 border-b border-slate-100">
                                    <div className="h-12 w-12 bg-slate-100 rounded-xl flex items-center justify-center border border-slate-200/50">
                                        <Briefcase className="w-6 h-6 text-slate-700" />
                                    </div>
                                    <div>
                                        <h4 className="font-bold text-slate-900 text-lg leading-tight">Order Summary</h4>
                                        <p className="text-xs text-slate-500 font-medium mt-0.5">RFQ: {inquiry.document_number || '-'}</p>
                                    </div>
                                </div>

                                <div className="space-y-3 mb-8">
                                    <div className="flex justify-between items-center bg-slate-50 p-3.5 rounded-xl border border-slate-100/80">
                                        <span className="text-sm text-slate-500 font-medium">Customer</span>
                                        <span className="text-sm font-semibold text-slate-900">{inquiry.customer?.name}</span>
                                    </div>
                                    <div className="flex justify-between items-center bg-slate-50 p-3.5 rounded-xl border border-slate-100/80">
                                        <span className="text-sm text-slate-500 font-medium">Tipe Layanan</span>
                                        <span className="text-sm font-semibold text-slate-900">{inquiry.request_type}</span>
                                    </div>
                                </div>

                                <div className="space-y-5">
                                    <h5 className="text-[13px] font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                                        <span className="h-px bg-slate-200 flex-1"></span>
                                        Detail Spesifikasi
                                        <span className="h-px bg-slate-200 flex-1"></span>
                                    </h5>
                                    
                                    <dl className="grid grid-cols-1 gap-y-4 text-sm">
                                        {inquiry.details?.nama_barang && (
                                            <div className="flex justify-between gap-4"><dt className="text-slate-500">Nama Barang</dt><dd className="font-medium text-right text-slate-900">{inquiry.details.nama_barang}</dd></div>
                                        )}
                                        {inquiry.details?.jumlah && (
                                            <div className="flex justify-between gap-4"><dt className="text-slate-500">Jumlah</dt><dd className="font-medium text-right text-slate-900">{inquiry.details.jumlah}</dd></div>
                                        )}
                                        {inquiry.details?.berat && (
                                            <div className="flex justify-between gap-4"><dt className="text-slate-500">Berat (kg)</dt><dd className="font-medium text-right text-slate-900">{inquiry.details.berat}</dd></div>
                                        )}
                                        {inquiry.details?.target_delivery && (
                                            <div className="flex justify-between gap-4"><dt className="text-slate-500">Target Delivery</dt><dd className="font-medium text-right text-slate-900">{inquiry.details.target_delivery}</dd></div>
                                        )}
                                    </dl>
                                </div>

                                {inquiry.details?.keterangan && (
                                    <div className="mt-8 pt-6 border-t border-slate-100">
                                        <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-3">Keterangan Tambahan</h5>
                                        <p className="text-sm text-slate-600 bg-slate-50/80 p-4 rounded-xl border border-slate-100 leading-relaxed whitespace-pre-wrap">{inquiry.details.keterangan}</p>
                                    </div>
                                )}
                                
                                {inquiry.details?.terms_of_reference && (
                                    <div className="mt-6">
                                        <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-3">Terms of Reference</h5>
                                        <p className="text-sm text-slate-600 bg-slate-50/80 p-4 rounded-xl border border-slate-100 leading-relaxed whitespace-pre-wrap">{inquiry.details.terms_of_reference}</p>
                                    </div>
                                )}

                                {inquiry.details?.descriptions?.length > 0 && inquiry.details.descriptions[0].judul && (
                                    <div className="mt-6">
                                        <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-3">Tabel Deskripsi</h5>
                                        <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                                            <table className="w-full text-xs text-left">
                                                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                                                    <tr>
                                                        <th className="px-4 py-3 font-semibold">Judul</th>
                                                        <th className="px-4 py-3 font-semibold border-l border-slate-200">Deskripsi</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 bg-white">
                                                    {inquiry.details.descriptions.map((desc, idx) => (
                                                        <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                                                            <td className="px-4 py-3 font-medium border-r border-slate-100 align-top">{desc.judul}</td>
                                                            <td className="px-4 py-3 text-slate-600 whitespace-pre-wrap align-top">{desc.deskripsi}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}

                                {inquiry.attachment_path && (
                                    <div className="mt-8 pt-6 border-t border-slate-200">
                                        <a href={`/storage/${inquiry.attachment_path}`} target="_blank" rel="noreferrer" className="flex items-center justify-center w-full gap-2 px-4 h-12 bg-blue-50 text-blue-700 hover:bg-blue-100 hover:text-blue-800 rounded-xl text-sm font-semibold transition-all border border-blue-100 shadow-sm">
                                            <FileText className="w-4 h-4" /> Buka Lampiran Dokumen
                                        </a>
                                    </div>
                                )}
                            </div>
                        </div>

                    </div>
                </div>
            </div>

            <AlertDialog open={showDialog} onOpenChange={setShowDialog}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">Konfirmasi Keputusan</AlertDialogTitle>
                        <AlertDialogDescription className="text-base leading-relaxed text-slate-600 mt-2">
                            {data.feasibility_status === 'feasible_inhouse' && "Apakah Anda yakin ingin menetapkan status Inhouse? Proyek ini akan diproses untuk dikerjakan secara internal."}
                            {data.feasibility_status === 'feasible_outhouse' && "Apakah Anda yakin ingin melempar pesanan ini ke Vendor Outhouse? Pastikan vendor tujuan yang Anda pilih sudah benar."}
                            {data.feasibility_status === 'rejected' && "Apakah Anda yakin ingin menolak pesanan ini secara permanen?"}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6">
                        <AlertDialogCancel disabled={processing} className="rounded-xl h-11 px-6 font-semibold">Batal</AlertDialogCancel>
                        <AlertDialogAction 
                            onClick={submit} 
                            disabled={processing}
                            className={`rounded-xl h-11 px-6 font-semibold text-white ${
                                data.feasibility_status === 'feasible_inhouse' ? "bg-blue-600 hover:bg-blue-700" :
                                data.feasibility_status === 'feasible_outhouse' ? "bg-purple-600 hover:bg-purple-700" :
                                "bg-red-600 hover:bg-red-700"
                            }`}
                        >
                            Ya, Simpan Keputusan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
