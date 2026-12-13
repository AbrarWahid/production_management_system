import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/primitives/button';
import { Label } from '@/components/primitives/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/primitives/card';
import { ArrowLeft, Loader2, CheckCircle2, XCircle, Building2, Settings, AlertCircle, Wrench, RefreshCw, PlusCircle, FileText, Box, Lightbulb, CheckSquare, XSquare, Briefcase, Lock } from 'lucide-react';
import { Field, FieldLabel, FieldGroup, FieldError } from '@/components/primitives/field';
import { Input } from '@/components/primitives/input';
import { RadioGroup, RadioGroupItem } from '@/components/primitives/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/primitives/select';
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
import { useState } from 'react';
import { DocNumber, PageHeader, StatusBadge } from '@/components/system';
import { buttonVariants } from '@/components/primitives/button';
import { usePage } from '@inertiajs/react';

const RadioCard = ({ value, id, icon: Icon, title, description, selectedValue, disabled, className = '' }) => {
    const isSelected = selectedValue === value;
    return (
        <Label
            htmlFor={id}
            className={`group relative flex flex-1 cursor-pointer rounded-lg border p-4 transition-ui has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40 ${
                disabled ? 'cursor-not-allowed opacity-60' : 'hover:border-line-strong'
            } ${
                isSelected ? 'border-signal bg-signal-tint' : 'border-line bg-surface'
            } ${className}`}
        >
            <div className="flex w-full items-start gap-4">
                <div className="mt-1 shrink-0">
                    <RadioGroupItem value={value} id={id} disabled={disabled} />
                </div>
                <div className="flex min-w-0 flex-1 items-start gap-3">
                    {Icon && (
                        <div className={`shrink-0 rounded-md p-2.5 transition-ui ${isSelected ? 'bg-signal text-signal-foreground' : 'bg-surface-sunken text-ink-muted'}`}>
                            <Icon aria-hidden="true" className="size-5" />
                        </div>
                    )}
                    <div className="flex min-w-0 flex-col gap-1 pt-0.5 pr-2">
                        <span className={`text-body-sm font-medium [overflow-wrap:normal] hyphens-auto ${isSelected ? 'text-signal-hover' : 'text-ink'}`}>{title}</span>
                        {description && <span className="text-caption [overflow-wrap:normal] hyphens-auto text-ink-muted">{description}</span>}
                    </div>
                </div>
            </div>
        </Label>
    );
};

export default function Show({ inquiry, vendors, feasibilityLocked = false }) {
    const { auth } = usePage().props;
    const isKetuaDpb = auth.user.role === 'ketua_dpb';
    // CP11I: once a quotation exists the whole feasibility form (step 1 evaluation included) is read-only, as for Ketua DPB.
    const evaluationReadOnly = isKetuaDpb || feasibilityLocked;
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
        <AuthenticatedLayout>
            <Head title={`Evaluasi Inquiry #${inquiry.id}`} />

            <div className="py-8">
                <div className="mx-auto max-w-content px-gutter">
                    
                    <PageHeader
                        className="mb-8"
                        eyebrow={<span className="inline-flex flex-wrap items-center gap-2">DPB · Evaluasi Kelayakan · <DocNumber value={inquiry.document_number} placeholder="Draft" /></span>}
                        title="Evaluasi Kelayakan Pesanan"
                        description="Evaluasi detail pesanan dan tentukan metode pengerjaan yang sesuai."
                        actions={
                            <>
                                <StatusBadge domain="inquiry" value={inquiry.feasibility_status} />
                                <Link href={route('dpb.inquiries.index')} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
                                    <ArrowLeft aria-hidden="true" /> Kembali
                                </Link>
                            </>
                        }
                    />

                    <div className="flex flex-col xl:flex-row gap-10 items-start">
                        {/* LEFT COLUMN: MAIN FORM */}
                        <div className="flex-1 w-full max-w-4xl space-y-8">
                            
                            {/* STEP 1: Detail Evaluasi */}
                            <Card className="border-line shadow-sm overflow-hidden rounded-xl">
                                <CardHeader className="bg-canvas border-b border-line pb-6 px-6 sm:px-8">
                                    <div className="flex items-center gap-4">
                                        <div aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-md border border-line bg-surface numeric text-body text-signal">01</div>
                                        <div>
                                            <CardTitle className="text-xl">Detail Evaluasi Produksi</CardTitle>
                                            <CardDescription className="text-sm mt-1">Lengkapi informasi pesanan untuk menentukan kelayakan produksi.</CardDescription>
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="p-6 sm:p-8">
                                    <div className="space-y-8">
                                        
                                        {/* ROW 1: Sifat Pesanan */}
                                        <div className="grid grid-cols-1 2xl:grid-cols-12 gap-4 2xl:gap-8 items-start">
                                            <div className="2xl:col-span-4 space-y-1">
                                                <FieldLabel id="sifat-label" className="text-body font-medium text-ink">Jenis Pekerjaan</FieldLabel>
                                                <p className="text-sm text-ink-muted">Tentukan jenis pekerjaan yang sesuai dengan kebutuhan pesanan.</p>
                                            </div>
                                            <div className="2xl:col-span-8">
                                                <Field>
                                                    <RadioGroup
                                                        aria-labelledby="sifat-label"
                                                        value={data.sifat_pesanan}
                                                        onValueChange={(val) => setData('sifat_pesanan', val)}
                                                        className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                                                        disabled={evaluationReadOnly}
                                                    >
                                                        {isSpecialRequest ? (
                                                            <>
                                                                <RadioCard value="Pesanan Normal" id="sifat-1" title="Pesanan Normal" icon={Settings} selectedValue={data.sifat_pesanan} disabled={evaluationReadOnly} />
                                                                <RadioCard value="Pesanan Khusus" id="sifat-special-2" title="Pesanan Khusus" icon={AlertCircle} selectedValue={data.sifat_pesanan} disabled={evaluationReadOnly} />
                                                                <RadioCard value="Lainnya" id="sifat-special-3" title="Lainnya" icon={PlusCircle} selectedValue={data.sifat_pesanan} disabled={evaluationReadOnly} />
                                                            </>
                                                        ) : (
                                                            <>
                                                                <RadioCard value="Pekerjaan Normal" id="sifat-1" title="Pekerjaan Normal" icon={Settings} selectedValue={data.sifat_pesanan} disabled={evaluationReadOnly} />
                                                                <RadioCard value="Pekerjaan Rekayasa (Engineering)" id="sifat-2" title="Pekerjaan Rekayasa" icon={Wrench} selectedValue={data.sifat_pesanan} disabled={evaluationReadOnly} />
                                                            </>
                                                        )}
                                                    </RadioGroup>
                                                    <FieldError>{errors.sifat_pesanan}</FieldError>
                                                </Field>
                                            </div>
                                        </div>

                                        {!isSpecialRequest && (
                                            <>
                                                <div className="border-t border-line" />
                                                
                                                {/* ROW 2: Jenis Pesanan */}
                                                <div className="grid grid-cols-1 2xl:grid-cols-12 gap-4 2xl:gap-8 items-start">
                                                    <div className="2xl:col-span-4 space-y-1">
                                                        <FieldLabel id="jenis-label" className="text-body font-medium text-ink">Tipe Pesanan</FieldLabel>
                                                        <p className="text-sm text-ink-muted">Pilih apakah pesanan merupakan produk baru atau pesanan ulang.</p>
                                                    </div>
                                                    <div className="2xl:col-span-8">
                                                        <Field>
                                                            <RadioGroup
                                                                aria-labelledby="jenis-label"
                                                        value={data.jenis_pesanan}
                                                                onValueChange={(val) => setData('jenis_pesanan', val)}
                                                                className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                                                                disabled={evaluationReadOnly}
                                                            >
                                                                <RadioCard value="Pesanan ulang" id="jenis-1" title="Pesanan Ulang" icon={RefreshCw} selectedValue={data.jenis_pesanan} disabled={evaluationReadOnly} />
                                                                <RadioCard value="Pesanan baru" id="jenis-2" title="Pesanan Baru" icon={PlusCircle} selectedValue={data.jenis_pesanan} disabled={evaluationReadOnly} />
                                                            </RadioGroup>
                                                            <FieldError>{errors.jenis_pesanan}</FieldError>
                                                        </Field>
                                                    </div>
                                                </div>

                                                <div className="border-t border-line" />

                                                {/* ROW 3: Pesanan Berdasarkan */}
                                                <div className="grid grid-cols-1 2xl:grid-cols-12 gap-4 2xl:gap-8 items-start">
                                                    <div className="2xl:col-span-4 space-y-1">
                                                        <FieldLabel id="dasar-label" className="text-body font-medium text-ink">Acuan Pengerjaan</FieldLabel>
                                                        <p className="text-sm text-ink-muted">Pilih referensi yang menjadi dasar pengerjaan pesanan.</p>
                                                    </div>
                                                    <div className="2xl:col-span-8 space-y-6">
                                                        <Field>
                                                            <RadioGroup
                                                                aria-labelledby="dasar-label"
                                                        value={data.dasar_pesanan}
                                                                onValueChange={(val) => setData('dasar_pesanan', val)}
                                                                className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                                                                disabled={evaluationReadOnly}
                                                            >
                                                                <RadioCard value="Gambar kerja" id="dasar-1" title="Gambar Kerja" icon={FileText} selectedValue={data.dasar_pesanan} disabled={evaluationReadOnly} />
                                                                <RadioCard value="Contoh barang jadi" id="dasar-2" title="Barang Jadi" icon={Box} selectedValue={data.dasar_pesanan} disabled={evaluationReadOnly} />
                                                                <RadioCard value="Ide desain produk" id="dasar-3" title="Ide Desain" icon={Lightbulb} selectedValue={data.dasar_pesanan} disabled={evaluationReadOnly} />
                                                                <RadioCard value="Lainnya" id="dasar-4" title="Lainnya" icon={PlusCircle} selectedValue={data.dasar_pesanan} disabled={evaluationReadOnly} />
                                                            </RadioGroup>
                                                            <FieldError>{errors.dasar_pesanan}</FieldError>
                                                        </Field>

                                                        {/* Sub-form: Gambar Kerja */}
                                                        {data.dasar_pesanan === 'Gambar kerja' && (
                                                            <div className="space-y-6 bg-canvas p-6 rounded-lg border border-line shadow-inner animate-in fade-in duration-300">
                                                                
                                                                {inquiry.attachment_path && (
                                                                    <div className="bg-signal-tint p-4 rounded-xl border border-line flex items-center justify-between">
                                                                        <div className="flex items-center gap-3">
                                                                            <div className="p-2 bg-signal-tint rounded-lg text-signal">
                                                                                <FileText className="w-5 h-5" />
                                                                            </div>
                                                                            <div>
                                                                                <p className="text-sm font-semibold text-ink">Gambar Kerja Customer</p>
                                                                                <p className="text-xs text-ink-muted">File referensi yang diunggah klien</p>
                                                                            </div>
                                                                        </div>
                                                                        <a href={`/storage/${inquiry.attachment_path}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 px-4 h-9 bg-surface border border-line text-signal hover:bg-signal hover:text-white rounded-lg text-sm font-semibold transition-colors shadow-sm">
                                                                            Lihat File
                                                                        </a>
                                                                    </div>
                                                                )}

                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                                    <Field>
                                                                        <FieldLabel id="status-gambar-label" className="font-medium text-ink">Status Gambar kerja</FieldLabel>
                                                                        <Select value={data.status_gambar_kerja} onValueChange={(v) => setData('status_gambar_kerja', v)} disabled={evaluationReadOnly}>
                                                                            <SelectTrigger aria-labelledby="status-gambar-label" className="w-full">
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
                                                                        <FieldLabel htmlFor="no_gambar" className="font-semibold text-ink-secondary">No. Gambar / Bagian No</FieldLabel>
                                                                        <Input 
                                                                            id="no_gambar" 
                                                                            value={data.no_gambar} 
                                                                            onChange={e => setData('no_gambar', e.target.value)} 
                                                                            placeholder="Masukkan nomor..." 
                                                                            disabled={evaluationReadOnly}
                                                                            className="bg-surface border-line"
                                                                        />
                                                                        <FieldError>{errors.no_gambar}</FieldError>
                                                                    </Field>
                                                                </div>
                                                            </div>
                                                        )}

                                                        {/* Sub-form: Barang Jadi */}
                                                        {data.dasar_pesanan === 'Contoh barang jadi' && (
                                                            <Field className="bg-canvas p-6 rounded-lg border border-line shadow-inner animate-in fade-in duration-300">
                                                                <FieldLabel id="contoh-label" className="mb-2 font-medium text-ink">Contoh benda jadi</FieldLabel>
                                                                <RadioGroup
                                                                    aria-labelledby="contoh-label"
                                                        value={data.contoh_benda_jadi}
                                                                    onValueChange={(val) => setData('contoh_benda_jadi', val)}
                                                                    className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                                                                    disabled={evaluationReadOnly}
                                                                >
                                                                    <RadioCard value="Ada" id="benda-1" title="Tersedia" icon={CheckSquare} selectedValue={data.contoh_benda_jadi} disabled={evaluationReadOnly} />
                                                                    <RadioCard value="Tidak ada" id="benda-2" title="Tidak Tersedia" icon={XSquare} selectedValue={data.contoh_benda_jadi} disabled={evaluationReadOnly} />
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

                            {/* CP11H: the decision is locked once a quotation exists (the backend enforces it too) */}
                            {feasibilityLocked && !isKetuaDpb && (
                                <div role="status" className="flex items-start gap-3 rounded-xl border border-line bg-canvas p-5 text-body-sm text-ink-secondary">
                                    <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-signal" />
                                    <div className="space-y-2">
                                        <p className="font-medium text-ink">Keputusan kelayakan dikunci</p>
                                        <p>Inquiry ini sudah memiliki Quotation, sehingga feasibility tidak dapat diubah. Untuk koreksi sebelum customer menyetujui, hapus Quotation yang masih pending atau ditolak terlebih dahulu.</p>
                                        <StatusBadge domain="inquiry" value={inquiry.feasibility_status} />
                                    </div>
                                </div>
                            )}

                            {/* STEP 2: Keputusan Kelayakan */}
                            {!isKetuaDpb && !feasibilityLocked && !isSpecialRequest && (
                                <Card className="border-line shadow-sm overflow-hidden rounded-xl">
                                    <CardHeader className="bg-canvas border-b border-line pb-6 px-6 sm:px-8">
                                        <div className="flex items-center gap-4">
                                            <div aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-md border border-line bg-surface numeric text-body text-signal">02</div>
                                            <div>
                                                <CardTitle className="text-xl">Keputusan Kelayakan</CardTitle>
                                                <CardDescription className="text-sm mt-1">Tentukan metode penyelesaian berdasarkan hasil evaluasi kelayakan pesanan.</CardDescription>
                                            </div>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="p-6 sm:p-8">
                                        <div className="space-y-8">
                                            
                                            {/* Final Decision Layout */}
                                            <div className="space-y-4">
                                                <div className="space-y-1">
                                                    <FieldLabel id="decision-label" className="text-body font-medium text-ink">Metode Penyelesaian</FieldLabel>
                                                    <p className="text-sm text-ink-muted">Tentukan metode penyelesaian pesanan berdasarkan hasil evaluasi kelayakan.</p>
                                                </div>
                                                <div className="pt-2">
                                                    <RadioGroup 
                                                        aria-labelledby="decision-label"
                                                        value={data.feasibility_status || ''} 
                                                        onValueChange={val => setData('feasibility_status', val)}
                                                        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
                                                    >
                                                        <RadioCard
                                                            value="feasible_inhouse"
                                                            id="decision-inhouse"
                                                            icon={CheckCircle2}
                                                            title="Internal"
                                                            description="Dikerjakan oleh tim internal."
                                                            selectedValue={data.feasibility_status}
                                                        />
                                                        <RadioCard
                                                            value="feasible_outhouse"
                                                            id="decision-outhouse"
                                                            icon={Building2}
                                                            title="Eksternal"
                                                            description="Dikerjakan oleh vendor eksternal."
                                                            selectedValue={data.feasibility_status}
                                                        />
                                                        <RadioCard
                                                            value="rejected"
                                                            id="decision-rejected"
                                                            icon={XCircle}
                                                            title="Tidak Dilanjutkan"
                                                            description="Pesanan tidak dapat diproses lebih lanjut."
                                                            selectedValue={data.feasibility_status}
                                                        />
                                                    </RadioGroup>

                                                    {data.feasibility_status === 'feasible_outhouse' && (
                                                        <div className="animate-in slide-in-from-top-4 fade-in duration-300">
                                                            <div className="border-t border-line my-8" />
                                                            <div className="grid grid-cols-1 2xl:grid-cols-12 gap-4 2xl:gap-8 items-start">
                                                                <div className="2xl:col-span-4 space-y-1">
                                                                    <FieldLabel htmlFor="vendor_id" className="flex items-center gap-2 text-body font-medium text-ink">
                                                                        <Building2 className="w-5 h-5 text-ink-muted" />
                                                                        Vendor Tujuan
                                                                    </FieldLabel>
                                                                    <p className="text-sm text-ink-muted">Ketikkan nama vendor yang akan mengerjakan pesanan ini.</p>
                                                                </div>
                                                                <div className="2xl:col-span-8">
                                                                    <Input
                                                                        type="text"
                                                                        className="w-full text-base rounded-xl border-line focus:ring-primary focus:border-primary bg-surface h-12 px-4 shadow-sm placeholder:text-ink-muted text-ink"
                                                                        id="vendor_id"
                                                                        aria-invalid={errors.vendor_id ? true : undefined}
                                                                        aria-describedby={errors.vendor_id ? 'vendor_id-error' : undefined}
                                                                        placeholder="Masukkan Nama Vendor"
                                                                        value={data.vendor_id}
                                                                        onChange={e => setData('vendor_id', e.target.value)}
                                                                    />
                                                                    {errors.vendor_id && <p id="vendor_id-error" role="alert" className="mt-2 text-body-sm text-status-danger-fg">{errors.vendor_id}</p>}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="pt-8 mt-6 border-t border-line flex justify-end">
                                                <Button 
                                                    type="button"
                                                    onClick={() => setShowDialog(true)}
                                                    disabled={processing || !data.feasibility_status}
                                                    size="lg"
                                                    className="px-10 h-14 text-base font-semibold w-full sm:w-auto rounded-xl shadow-lg"
                                                >
                                                    {processing ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : null}
                                                    Konfirmasi
                                                </Button>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            )}
                            
                            {/* IF SPECIAL REQUEST BUTTON */}
                            {isSpecialRequest && !isKetuaDpb && !feasibilityLocked && (
                                <Card className="border-line shadow-sm overflow-hidden rounded-xl">
                                    <CardHeader className="bg-canvas border-b border-line pb-6 px-6 sm:px-8">
                                        <div className="flex items-center gap-4">
                                            <div aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-md border border-line bg-surface numeric text-body text-signal">02</div>
                                            <div>
                                                <CardTitle className="text-xl">Konfirmasi Final</CardTitle>
                                                <CardDescription className="text-sm mt-1">Konfirmasi pesanan khusus dan simpan ke sistem.</CardDescription>
                                            </div>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="p-6 sm:p-8">
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                                            <div className="lg:col-span-6 space-y-1">
                                                <p className="text-sm text-ink-muted">Anda dapat langsung menyimpan evaluasi untuk pesanan khusus (Pelatihan/Konsultasi) ini. Sistem akan otomatis menandainya sebagai Feasible Inhouse.</p>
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
                                                    className="px-10 h-14 text-base font-semibold w-full sm:w-auto rounded-xl shadow-lg"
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
                            <div className="bg-surface border border-line rounded-xl p-6 sm:p-8 shadow-sm">
                                <div className="flex items-center gap-4 mb-6 pb-6 border-b border-line">
                                    <div className="h-12 w-12 bg-surface-sunken rounded-xl flex items-center justify-center border border-line">
                                        <Briefcase className="w-6 h-6 text-ink-secondary" />
                                    </div>
                                    <div>
                                        <h4 className="font-bold text-ink text-lg leading-tight">Order Summary</h4>
                                        <p className="text-xs text-ink-muted font-medium mt-0.5">RFQ: {inquiry.document_number || '-'}</p>
                                    </div>
                                </div>

                                <div className="space-y-3 mb-8">
                                    <div className="flex justify-between items-center bg-canvas p-3.5 rounded-xl border border-line">
                                        <span className="text-sm text-ink-muted font-medium">Customer</span>
                                        <span className="text-sm font-semibold text-ink">{inquiry.customer?.name}</span>
                                    </div>
                                    <div className="flex justify-between items-center bg-canvas p-3.5 rounded-xl border border-line">
                                        <span className="text-sm text-ink-muted font-medium">Tipe Layanan</span>
                                        <span className="text-sm font-semibold text-ink">{inquiry.request_type}</span>
                                    </div>
                                </div>

                                <div className="space-y-5">
                                    <h5 className="text-[13px] font-bold text-ink uppercase tracking-wider flex items-center gap-2">
                                        <span className="h-px bg-line flex-1"></span>
                                        Detail Spesifikasi
                                        <span className="h-px bg-line flex-1"></span>
                                    </h5>
                                    
                                    <dl className="grid grid-cols-1 gap-y-4 text-sm">
                                        {inquiry.details?.nama_barang && (
                                            <div className="flex justify-between gap-4"><dt className="text-ink-muted">Nama Barang</dt><dd className="font-medium text-right text-ink">{inquiry.details.nama_barang}</dd></div>
                                        )}
                                        {inquiry.details?.jumlah && (
                                            <div className="flex justify-between gap-4"><dt className="text-ink-muted">Jumlah</dt><dd className="font-medium text-right text-ink">{inquiry.details.jumlah}</dd></div>
                                        )}
                                        {inquiry.details?.berat && (
                                            <div className="flex justify-between gap-4"><dt className="text-ink-muted">Berat (kg)</dt><dd className="font-medium text-right text-ink">{inquiry.details.berat}</dd></div>
                                        )}
                                        {inquiry.details?.target_delivery && (
                                            <div className="flex justify-between gap-4"><dt className="text-ink-muted">Target Delivery</dt><dd className="font-medium text-right text-ink">{inquiry.details.target_delivery}</dd></div>
                                        )}
                                    </dl>
                                </div>

                                {inquiry.details?.keterangan && (
                                    <div className="mt-8 pt-6 border-t border-line">
                                        <h5 className="text-xs font-bold text-ink uppercase tracking-wider mb-3">Keterangan Tambahan</h5>
                                        <p className="text-sm text-ink-secondary bg-canvas p-4 rounded-xl border border-line leading-relaxed whitespace-pre-wrap">{inquiry.details.keterangan}</p>
                                    </div>
                                )}
                                
                                {inquiry.details?.terms_of_reference && (
                                    <div className="mt-6">
                                        <h5 className="text-xs font-bold text-ink uppercase tracking-wider mb-3">Terms of Reference</h5>
                                        <p className="text-sm text-ink-secondary bg-canvas p-4 rounded-xl border border-line leading-relaxed whitespace-pre-wrap">{inquiry.details.terms_of_reference}</p>
                                    </div>
                                )}

                                {inquiry.details?.descriptions?.length > 0 && inquiry.details.descriptions[0].judul && (
                                    <div className="mt-6">
                                        <h5 className="text-xs font-bold text-ink uppercase tracking-wider mb-3">Tabel Deskripsi</h5>
                                        <div className="border border-line rounded-xl overflow-hidden shadow-sm">
                                            <table className="w-full text-xs text-left">
                                                <thead className="bg-canvas text-ink-secondary border-b border-line">
                                                    <tr>
                                                        <th className="px-4 py-3 font-semibold">Judul</th>
                                                        <th className="px-4 py-3 font-semibold border-l border-line">Deskripsi</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-line bg-surface">
                                                    {inquiry.details.descriptions.map((desc, idx) => (
                                                        <tr key={idx} className="hover:bg-canvas transition-colors">
                                                            <td className="px-4 py-3 font-medium border-r border-line align-top">{desc.judul}</td>
                                                            <td className="px-4 py-3 text-ink-secondary whitespace-pre-wrap align-top">{desc.deskripsi}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}

                                {inquiry.attachment_path && (
                                    <div className="mt-8 pt-6 border-t border-line">
                                        <a href={`/storage/${inquiry.attachment_path}`} target="_blank" rel="noreferrer" className="flex items-center justify-center w-full gap-2 px-4 h-12 bg-signal-tint text-signal-hover hover:bg-signal-tint hover:text-signal-hover rounded-xl text-sm font-semibold transition-all border border-line shadow-sm">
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
                <AlertDialogContent className="rounded-lg">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">Konfirmasi Keputusan</AlertDialogTitle>
                        <AlertDialogDescription className="text-base leading-relaxed text-ink-secondary mt-2">
                            {data.feasibility_status === 'feasible_inhouse' && "Apakah Anda yakin memilih Dikerjakan Internal? Pesanan ini akan diproses oleh tim internal."}
                            {data.feasibility_status === 'feasible_outhouse' && "Apakah Anda yakin memilih Dikerjakan Eksternal? Pesanan ini akan diproses melalui vendor atau mitra eksternal. Pastikan vendor yang dipilih sudah sesuai."}
                            {data.feasibility_status === 'rejected' && "Apakah Anda yakin memilih Tidak Dilanjutkan? Pesanan ini tidak akan dilanjutkan ke tahap selanjutnya."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6">
                        <AlertDialogCancel disabled={processing} className="rounded-xl h-11 px-6 font-semibold">Batal</AlertDialogCancel>
                        <AlertDialogAction 
                            onClick={submit} 
                            loading={processing}
                            className="rounded-xl h-11 px-6 font-semibold bg-primary hover:bg-primary/90 text-primary-foreground"
                        >
                            Simpan Keputusan    
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
