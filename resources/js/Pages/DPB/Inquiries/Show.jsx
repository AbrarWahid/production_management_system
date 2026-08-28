import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Loader2, CheckCircle2, XCircle, Building2 } from 'lucide-react';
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
                            Back
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title={`Evaluasi Inquiry #${inquiry.id}`} />

            <div className="py-8">
                <div className="max-w-4xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100">
                            <CardTitle className="text-xl text-slate-900">Detail Inquiry</CardTitle>
                            <CardDescription>
                                Dikirim oleh <strong>{inquiry.customer?.name}</strong> pada {new Date(inquiry.created_at).toLocaleString('id-ID')}
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-6 space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div>
                                    <h4 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-2">Tipe Layanan</h4>
                                    <p className="text-slate-900 font-medium text-lg">{inquiry.request_type}</p>
                                </div>
                                <div>
                                    <h4 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-2">Nomor RFQ</h4>
                                    <p className="text-slate-900 font-medium text-lg">{inquiry.document_number || '-'}</p>
                                </div>
                            </div>
                            
                            <div className="bg-slate-50 p-6 rounded-lg border border-slate-100">
                                <h4 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-4 border-b pb-2">Detail Spesifikasi</h4>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-y-4 gap-x-8">
                                    {inquiry.details?.pemesan && (
                                        <div><span className="block text-xs text-slate-400">Pemesan</span><span className="font-medium">{inquiry.details.pemesan}</span></div>
                                    )}
                                    {inquiry.details?.kontak && (
                                        <div><span className="block text-xs text-slate-400">Kontak</span><span className="font-medium">{inquiry.details.kontak}</span></div>
                                    )}
                                    {inquiry.details?.nama_barang && (
                                        <div><span className="block text-xs text-slate-400">Nama Barang</span><span className="font-medium">{inquiry.details.nama_barang}</span></div>
                                    )}
                                    {inquiry.details?.jumlah && (
                                        <div><span className="block text-xs text-slate-400">Jumlah</span><span className="font-medium">{inquiry.details.jumlah}</span></div>
                                    )}
                                    {inquiry.details?.berat && (
                                        <div><span className="block text-xs text-slate-400">Berat (kg)</span><span className="font-medium">{inquiry.details.berat}</span></div>
                                    )}
                                    {inquiry.details?.target_delivery && (
                                        <div><span className="block text-xs text-slate-400">Target Delivery</span><span className="font-medium">{inquiry.details.target_delivery}</span></div>
                                    )}
                                    {inquiry.details?.tanggal_pelaksanaan && (
                                        <div><span className="block text-xs text-slate-400">Tanggal Pelaksanaan</span><span className="font-medium">{inquiry.details.tanggal_pelaksanaan}</span></div>
                                    )}
                                    {inquiry.details?.terms_of_payment && (
                                        <div><span className="block text-xs text-slate-400">Terms of Payment</span><span className="font-medium">{inquiry.details.terms_of_payment}</span></div>
                                    )}
                                </div>

                                {inquiry.details?.keterangan && (
                                    <div className="mt-4"><span className="block text-xs text-slate-400 mb-1">Keterangan / Informasi Lanjutan</span><p className="font-medium text-sm whitespace-pre-wrap">{inquiry.details.keterangan}</p></div>
                                )}
                                {inquiry.details?.terms_of_reference && (
                                    <div className="mt-4"><span className="block text-xs text-slate-400 mb-1">Terms of References</span><p className="font-medium text-sm whitespace-pre-wrap">{inquiry.details.terms_of_reference}</p></div>
                                )}
                                
                                {inquiry.details?.descriptions?.length > 0 && inquiry.details.descriptions[0].judul && (
                                    <div className="mt-6">
                                        <span className="block text-xs text-slate-400 mb-2">Tabel Deskripsi</span>
                                        <div className="border rounded-md overflow-hidden">
                                            <table className="w-full text-sm text-left">
                                                <thead className="bg-slate-100 text-slate-600">
                                                    <tr>
                                                        <th className="px-4 py-2 font-semibold border-b">Judul</th>
                                                        <th className="px-4 py-2 font-semibold border-b">Deskripsi</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y bg-white">
                                                    {inquiry.details.descriptions.map((desc, idx) => (
                                                        <tr key={idx}>
                                                            <td className="px-4 py-2 font-medium border-r">{desc.judul}</td>
                                                            <td className="px-4 py-2 text-slate-600 whitespace-pre-wrap">{desc.deskripsi}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}

                                {inquiry.attachment_path && (
                                    <div className="mt-6 pt-4 border-t">
                                        <span className="block text-xs text-slate-400 mb-2">Lampiran Dokumen</span>
                                        <a href={`/storage/${inquiry.attachment_path}`} target="_blank" rel="noreferrer" className="inline-flex items-center px-4 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-md text-sm font-medium transition-colors">
                                            Unduh / Lihat Dokumen
                                        </a>
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-none shadow-sm">
                        <CardHeader>
                            <CardTitle className="text-xl">Production Feasibility</CardTitle>
                            <CardDescription>
                                Order Administration (AE)
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <FieldGroup>
                                <Field>
                                    <FieldLabel>Divisi Terkait</FieldLabel>
                                    <Input value="AE" readOnly className="bg-slate-50 cursor-not-allowed max-w-sm" />
                                </Field>

                                <Field>
                                    <FieldLabel>Sifat Pesanan</FieldLabel>
                                    <RadioGroup
                                        value={data.sifat_pesanan}
                                        onValueChange={(val) => setData('sifat_pesanan', val)}
                                        className="flex flex-row space-x-4 mt-2"
                                        disabled={isKetuaDpb}
                                    >
                                        {isSpecialRequest ? (
                                            <>
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="Pesanan Normal" id="sifat-1" />
                                                    <Label htmlFor="sifat-1" className="font-normal cursor-pointer">Pesanan Normal</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="Pesanan Khusus" id="sifat-special-2" />
                                                    <Label htmlFor="sifat-special-2" className="font-normal cursor-pointer">Pesanan Khusus</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="Lainnya" id="sifat-special-3" />
                                                    <Label htmlFor="sifat-special-3" className="font-normal cursor-pointer">Lainnya</Label>
                                                </div>
                                            </>
                                        ) : (
                                            <>
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="Pekerjaan Normal" id="sifat-1" />
                                                    <Label htmlFor="sifat-1" className="font-normal cursor-pointer">Pekerjaan Normal</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="Pekerjaan Rekayasa (Engineering)" id="sifat-2" />
                                                    <Label htmlFor="sifat-2" className="font-normal cursor-pointer">Pekerjaan Rekayasa (Engineering)</Label>
                                                </div>
                                            </>
                                        )}
                                    </RadioGroup>
                                    <FieldError>{errors.sifat_pesanan}</FieldError>
                                </Field>

                                {!isSpecialRequest && (
                                    <>
                                        <Field>
                                            <FieldLabel>Jenis Pesanan</FieldLabel>
                                            <RadioGroup
                                                value={data.jenis_pesanan}
                                                onValueChange={(val) => setData('jenis_pesanan', val)}
                                                className="flex flex-row space-x-4 mt-2"
                                                disabled={isKetuaDpb}
                                            >
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="Pesanan ulang" id="jenis-1" />
                                                    <Label htmlFor="jenis-1" className="font-normal cursor-pointer">Pesanan ulang</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="Pesanan baru" id="jenis-2" />
                                                    <Label htmlFor="jenis-2" className="font-normal cursor-pointer">Pesanan baru</Label>
                                                </div>
                                            </RadioGroup>
                                            <FieldError>{errors.jenis_pesanan}</FieldError>
                                        </Field>

                                        <Field>
                                            <FieldLabel>Pesanan berdasarkan</FieldLabel>
                                            <RadioGroup
                                                value={data.dasar_pesanan}
                                                onValueChange={(val) => setData('dasar_pesanan', val)}
                                                className="flex flex-row flex-wrap gap-4 mt-2"
                                                disabled={isKetuaDpb}
                                            >
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="Gambar kerja" id="dasar-1" />
                                                    <Label htmlFor="dasar-1" className="font-normal cursor-pointer">Gambar kerja</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="Contoh barang jadi" id="dasar-2" />
                                                    <Label htmlFor="dasar-2" className="font-normal cursor-pointer">Contoh barang jadi</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="Ide desain produk" id="dasar-3" />
                                                    <Label htmlFor="dasar-3" className="font-normal cursor-pointer">Ide desain produk</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="Lainnya" id="dasar-4" />
                                                    <Label htmlFor="dasar-4" className="font-normal cursor-pointer">Lainnya</Label>
                                                </div>
                                            </RadioGroup>
                                            <FieldError>{errors.dasar_pesanan}</FieldError>
                                        </Field>

                                        {data.dasar_pesanan === 'Gambar kerja' && (
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <Field>
                                                    <FieldLabel>Status Gambar kerja</FieldLabel>
                                                    <Select value={data.status_gambar_kerja} onValueChange={(v) => setData('status_gambar_kerja', v)} disabled={isKetuaDpb}>
                                                        <SelectTrigger>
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
                                                    <FieldLabel htmlFor="no_gambar">No. Gambar / Bagian No</FieldLabel>
                                                    <Input 
                                                        id="no_gambar" 
                                                        value={data.no_gambar} 
                                                        onChange={e => setData('no_gambar', e.target.value)} 
                                                        placeholder="Input nomor" 
                                                        disabled={isKetuaDpb}
                                                    />
                                                    <FieldError>{errors.no_gambar}</FieldError>
                                                </Field>
                                            </div>
                                        )}

                                        {data.dasar_pesanan === 'Contoh barang jadi' && (
                                            <Field>
                                                <FieldLabel>Contoh benda jadi</FieldLabel>
                                                <RadioGroup
                                                    value={data.contoh_benda_jadi}
                                                    onValueChange={(val) => setData('contoh_benda_jadi', val)}
                                                    className="flex flex-row space-x-4 mt-2"
                                                    disabled={isKetuaDpb}
                                                >
                                                    <div className="flex items-center space-x-2">
                                                        <RadioGroupItem value="Ada" id="benda-1" />
                                                        <Label htmlFor="benda-1" className="font-normal cursor-pointer">Ada</Label>
                                                    </div>
                                                    <div className="flex items-center space-x-2">
                                                        <RadioGroupItem value="Tidak ada" id="benda-2" />
                                                        <Label htmlFor="benda-2" className="font-normal cursor-pointer">Tidak ada</Label>
                                                    </div>
                                                </RadioGroup>
                                                <FieldError>{errors.contoh_benda_jadi}</FieldError>
                                            </Field>
                                        )}
                                    </>
                                )}
                            </FieldGroup>

                            {isSpecialRequest && !isKetuaDpb && (
                                <div className="mt-6 pt-6 border-t flex justify-end">
                                    <Button 
                                        type="button"
                                        onClick={() => {
                                            setData('feasibility_status', 'feasible_inhouse');
                                            setShowDialog(true);
                                        }}
                                        disabled={processing}
                                        className="gap-2 bg-blue-600 hover:bg-blue-700 text-white"
                                    >
                                        <CheckCircle2 className="w-4 h-4" /> Simpan Evaluasi
                                    </Button>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {!isKetuaDpb && !isSpecialRequest && (
                        <Card className="border-none shadow-sm mt-6">
                        <CardHeader>
                            <CardTitle className="text-xl">Keputusan Kelayakan</CardTitle>
                            <CardDescription>
                                Setelah melengkapi data Feasibility, tentukan apakah proyek ini dapat dikerjakan secara Inhouse, perlu Outhouse ke Vendor, atau Ditolak.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-6 mt-4">
                                <RadioGroup 
                                    value={data.feasibility_status || ''} 
                                    onValueChange={val => setData('feasibility_status', val)}
                                    className="grid grid-cols-1 md:grid-cols-3 gap-4"
                                >
                                    {/* Inhouse Card */}
                                    <Label 
                                        htmlFor="decision-inhouse" 
                                        className={`cursor-pointer border-2 rounded-2xl p-6 flex flex-col items-center gap-4 transition-all duration-200 ${data.feasibility_status === 'feasible_inhouse' ? 'border-blue-500 bg-blue-50/50 shadow-md ring-4 ring-blue-500/10 scale-[1.02]' : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'}`}
                                    >
                                        <RadioGroupItem value="feasible_inhouse" id="decision-inhouse" className="sr-only" />
                                        <div className={`p-4 rounded-full ${data.feasibility_status === 'feasible_inhouse' ? 'bg-blue-100' : 'bg-slate-100'}`}>
                                            <CheckCircle2 className={`w-8 h-8 ${data.feasibility_status === 'feasible_inhouse' ? 'text-blue-600' : 'text-slate-400'}`} />
                                        </div>
                                        <div className="text-center">
                                            <div className={`font-bold text-lg mb-1 ${data.feasibility_status === 'feasible_inhouse' ? 'text-blue-700' : 'text-slate-700'}`}>Feasible Inhouse</div>
                                            <div className="text-xs text-slate-500 font-medium">Dikerjakan oleh Divisi Internal</div>
                                        </div>
                                    </Label>

                                    {/* Outhouse Card */}
                                    <Label 
                                        htmlFor="decision-outhouse" 
                                        className={`cursor-pointer border-2 rounded-2xl p-6 flex flex-col items-center gap-4 transition-all duration-200 ${data.feasibility_status === 'feasible_outhouse' ? 'border-purple-500 bg-purple-50/50 shadow-md ring-4 ring-purple-500/10 scale-[1.02]' : 'border-slate-200 hover:border-purple-300 hover:bg-slate-50'}`}
                                    >
                                        <RadioGroupItem value="feasible_outhouse" id="decision-outhouse" className="sr-only" />
                                        <div className={`p-4 rounded-full ${data.feasibility_status === 'feasible_outhouse' ? 'bg-purple-100' : 'bg-slate-100'}`}>
                                            <Building2 className={`w-8 h-8 ${data.feasibility_status === 'feasible_outhouse' ? 'text-purple-600' : 'text-slate-400'}`} />
                                        </div>
                                        <div className="text-center">
                                            <div className={`font-bold text-lg mb-1 ${data.feasibility_status === 'feasible_outhouse' ? 'text-purple-700' : 'text-slate-700'}`}>Feasible Outhouse</div>
                                            <div className="text-xs text-slate-500 font-medium">Dilempar ke Vendor Pihak Ketiga</div>
                                        </div>
                                    </Label>

                                    {/* Reject Card */}
                                    <Label 
                                        htmlFor="decision-rejected" 
                                        className={`cursor-pointer border-2 rounded-2xl p-6 flex flex-col items-center gap-4 transition-all duration-200 ${data.feasibility_status === 'rejected' ? 'border-red-500 bg-red-50/50 shadow-md ring-4 ring-red-500/10 scale-[1.02]' : 'border-slate-200 hover:border-red-300 hover:bg-slate-50'}`}
                                    >
                                        <RadioGroupItem value="rejected" id="decision-rejected" className="sr-only" />
                                        <div className={`p-4 rounded-full ${data.feasibility_status === 'rejected' ? 'bg-red-100' : 'bg-slate-100'}`}>
                                            <XCircle className={`w-8 h-8 ${data.feasibility_status === 'rejected' ? 'text-red-600' : 'text-slate-400'}`} />
                                        </div>
                                        <div className="text-center">
                                            <div className={`font-bold text-lg mb-1 ${data.feasibility_status === 'rejected' ? 'text-red-700' : 'text-slate-700'}`}>Tolak (Rejected)</div>
                                            <div className="text-xs text-slate-500 font-medium">Tidak dapat dikerjakan</div>
                                        </div>
                                    </Label>
                                </RadioGroup>

                                {/* Vendor Selection (Animates in when outhouse selected) */}
                                {data.feasibility_status === 'feasible_outhouse' && (
                                    <div className="bg-gradient-to-r from-purple-50 to-fuchsia-50 border border-purple-100 rounded-xl p-6 shadow-inner animate-in slide-in-from-top-4 fade-in duration-300">
                                        <div className="max-w-lg mx-auto space-y-3">
                                            <Label className="text-purple-900 font-semibold flex items-center gap-2">
                                                <Building2 className="w-4 h-4" />
                                                Pilih Vendor Tujuan Anda
                                            </Label>
                                            <select
                                                className="w-full text-sm rounded-lg border-purple-200 focus:ring-purple-500 focus:border-purple-500 bg-white py-3 shadow-sm transition-shadow"
                                                value={data.vendor_id}
                                                onChange={e => setData('vendor_id', e.target.value)}
                                            >
                                                <option value="">-- Pilih Vendor Rekanan --</option>
                                                {vendors.map(v => (
                                                    <option key={v.id} value={v.id}>{v.name}</option>
                                                ))}
                                            </select>
                                            {errors.vendor_id && <p className="text-sm text-red-500 font-medium mt-1">{errors.vendor_id}</p>}
                                        </div>
                                    </div>
                                )}

                                <div className="pt-8 flex justify-end">
                                    <Button 
                                        type="button"
                                        onClick={() => setShowDialog(true)}
                                        disabled={processing || !data.feasibility_status}
                                        size="lg"
                                        className="px-10 h-12 text-base font-semibold bg-slate-900 hover:bg-slate-800 text-white shadow-lg shadow-slate-900/20"
                                    >
                                        {processing ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : null}
                                        Simpan Keputusan Kelayakan
                                    </Button>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                    )}
                </div>
            </div>

            <AlertDialog open={showDialog} onOpenChange={setShowDialog}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Konfirmasi Keputusan</AlertDialogTitle>
                        <AlertDialogDescription>
                            {data.feasibility_status === 'feasible_inhouse' && "Apakah Anda yakin ingin menetapkan status Inhouse? Proyek ini akan diproses untuk dikerjakan secara internal."}
                            {data.feasibility_status === 'feasible_outhouse' && "Apakah Anda yakin ingin melempar pesanan ini ke Vendor Outhouse? Pastikan vendor tujuan yang Anda pilih sudah benar."}
                            {data.feasibility_status === 'rejected' && "Apakah Anda yakin ingin menolak pesanan ini secara permanen?"}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Batal</AlertDialogCancel>
                        <AlertDialogAction 
                            onClick={submit} 
                            disabled={processing}
                            className={
                                data.feasibility_status === 'feasible_inhouse' ? "bg-blue-600 hover:bg-blue-700" :
                                data.feasibility_status === 'feasible_outhouse' ? "bg-purple-600 hover:bg-purple-700" :
                                "bg-red-600 hover:bg-red-700 text-white"
                            }
                        >
                            Ya, Simpan Keputusan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
