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

    const [decisionAction, setDecisionAction] = useState(null);

    const submit = () => {
        if (decisionAction) {
            setData('feasibility_status', decisionAction);
            patch(route('dpb.inquiries.feasibility', inquiry.id), {
                onFinish: () => setDecisionAction(null)
            });
        }
    };

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Evaluasi Kelayakan (Feasibility)</h2>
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
                            <CardTitle className="text-xl">Feasibility Produksi (Diisi Staff DPB)</CardTitle>
                            <CardDescription>
                                Administrasi Pesanan (Produk Elektrik/Elektronika) (AE)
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
                                        onClick={() => setDecisionAction('feasible_inhouse')}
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
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="space-y-4">
                                    <Button 
                                        type="button"
                                        onClick={() => setDecisionAction('feasible_inhouse')}
                                        disabled={processing}
                                        className="w-full h-auto py-4 flex flex-col items-center gap-2 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
                                        variant="outline"
                                    >
                                        <CheckCircle2 className="w-8 h-8" />
                                        <span className="font-semibold text-lg">Feasible Inhouse</span>
                                        <span className="text-xs text-blue-600 font-normal">Dikerjakan oleh Divisi Internal</span>
                                    </Button>
                                </div>

                                <div className="space-y-4">
                                    <Button 
                                        type="button"
                                        onClick={() => setDecisionAction('rejected')}
                                        disabled={processing}
                                        className="w-full h-auto py-4 flex flex-col items-center gap-2 bg-red-50 text-red-700 hover:bg-red-100 border border-red-200"
                                        variant="outline"
                                    >
                                        <XCircle className="w-8 h-8" />
                                        <span className="font-semibold text-lg">Tolak (Rejected)</span>
                                        <span className="text-xs text-red-600 font-normal">Tidak dapat dikerjakan</span>
                                    </Button>
                                </div>

                                <div className="space-y-4 border p-4 rounded-xl border-purple-200 bg-purple-50/50">
                                    <div className="text-center mb-2">
                                        <Building2 className="w-8 h-8 mx-auto text-purple-700 mb-2" />
                                        <span className="font-semibold text-lg text-purple-700">Feasible Outhouse</span>
                                        <p className="text-xs text-purple-600 mt-1">Dilempar ke Vendor Pihak Ketiga</p>
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-xs text-purple-700">Pilih Vendor Tujuan:</Label>
                                        <select
                                            className="w-full text-sm rounded-md border-purple-200 bg-white"
                                            value={data.vendor_id}
                                            onChange={e => setData('vendor_id', e.target.value)}
                                        >
                                            <option value="">-- Pilih Vendor --</option>
                                            {vendors.map(v => (
                                                <option key={v.id} value={v.id}>{v.name}</option>
                                            ))}
                                        </select>
                                        {errors.vendor_id && <p className="text-xs text-red-500">{errors.vendor_id}</p>}
                                    </div>
                                    <Button 
                                        type="button"
                                        onClick={() => setDecisionAction('feasible_outhouse')}
                                        disabled={processing}
                                        className="w-full bg-purple-600 hover:bg-purple-700 text-white"
                                    >
                                        {processing && data.feasibility_status === 'feasible_outhouse' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : 'Minta Penawaran Vendor'}
                                    </Button>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                    )}
                </div>
            </div>

            <AlertDialog open={!!decisionAction} onOpenChange={(open) => !open && setDecisionAction(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Konfirmasi Keputusan</AlertDialogTitle>
                        <AlertDialogDescription>
                            {decisionAction === 'feasible_inhouse' && "Apakah Anda yakin ingin menetapkan status Inhouse? Proyek ini akan diproses untuk dikerjakan secara internal."}
                            {decisionAction === 'feasible_outhouse' && "Apakah Anda yakin ingin melempar pesanan ini ke Vendor Outhouse? Pastikan vendor tujuan yang Anda pilih sudah benar."}
                            {decisionAction === 'rejected' && "Apakah Anda yakin ingin menolak pesanan ini secara permanen?"}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={processing}>Batal</AlertDialogCancel>
                        <AlertDialogAction 
                            onClick={submit} 
                            disabled={processing}
                            className={
                                decisionAction === 'feasible_inhouse' ? "bg-blue-600 hover:bg-blue-700" :
                                decisionAction === 'feasible_outhouse' ? "bg-purple-600 hover:bg-purple-700" :
                                "bg-red-600 hover:bg-red-700 text-white"
                            }
                        >
                            Ya, Lanjutkan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
