import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Loader2, Award, Building2 } from 'lucide-react';

export default function Create({ quotation }) {
    const { data, setData, post, processing, errors } = useForm({
        quotation_id: quotation.id,
        po_number: '',
        issued_date: new Date().toISOString().split('T')[0]
    });

    const submit = (e) => {
        e.preventDefault();
        post(route('purchase-orders.store'));
    };

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Penerbitan Purchase Order</h2>
                    <Link href={route('quotations.index')}>
                        <Button variant="outline" size="sm" className="gap-2">
                            <ArrowLeft className="w-4 h-4" />
                            Batal
                        </Button>
                    </Link>
                </div>
            }
        >
            <Head title="Terbitkan PO" />

            <div className="py-8">
                <div className="max-w-3xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {/* Referensi Penawaran */}
                    <Card className="border-none shadow-sm bg-slate-900 text-white">
                        <CardContent className="p-6">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div>
                                    <p className="text-slate-400 text-sm font-medium mb-1">REFERENSI PENAWARAN</p>
                                    <h3 className="text-xl font-semibold mb-1">Proyek: {quotation.inquiry?.request_type}</h3>
                                    <p className="text-emerald-400 font-bold text-lg">
                                        Total: Rp {Number(quotation.total_amount).toLocaleString('id-ID')}
                                    </p>
                                </div>
                                <div className="shrink-0 md:text-right">
                                    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                        QUOTATION DISETUJUI
                                    </span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Form PO */}
                    <Card className="border-none shadow-sm">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-8">
                            <CardTitle className="text-xl text-slate-900 flex items-center gap-2">
                                <Building2 className="w-5 h-5 text-primary" />
                                Detail Purchase Order Internal Anda
                            </CardTitle>
                            <CardDescription>
                                Masukkan rincian Purchase Order resmi dari instansi/perusahaan Anda untuk memulai proyek ini.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-8">
                            <form onSubmit={submit} className="space-y-6">
                                <div className="space-y-3">
                                    <Label htmlFor="po_number" className="text-sm font-semibold text-slate-700">Nomor Surat Purchase Order <span className="text-red-500">*</span></Label>
                                    <Input
                                        id="po_number"
                                        type="text"
                                        className="h-11"
                                        placeholder="Contoh: PO/2026/XI/142"
                                        value={data.po_number}
                                        onChange={(e) => setData('po_number', e.target.value)}
                                        required
                                    />
                                    {errors.po_number && <p className="text-sm text-red-500 font-medium">{errors.po_number}</p>}
                                </div>

                                <div className="space-y-3">
                                    <Label htmlFor="issued_date" className="text-sm font-semibold text-slate-700">Tanggal Terbit PO <span className="text-red-500">*</span></Label>
                                    <Input
                                        id="issued_date"
                                        type="date"
                                        className="h-11"
                                        value={data.issued_date}
                                        onChange={(e) => setData('issued_date', e.target.value)}
                                        required
                                    />
                                    {errors.issued_date && <p className="text-sm text-red-500 font-medium">{errors.issued_date}</p>}
                                </div>

                                <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 flex gap-3 text-sm text-blue-800">
                                    <Award className="w-5 h-5 shrink-0 text-blue-600" />
                                    <p>Dengan menerbitkan Purchase Order, Anda mengonfirmasi pesanan ini secara resmi. Pihak POLMAN akan segera memproses *Job Sheet* untuk divisi produksi.</p>
                                </div>

                                <div className="pt-6 border-t border-slate-100 flex justify-end">
                                    <Button type="submit" disabled={processing} className="min-w-[160px] gap-2 h-11 text-base bg-emerald-600 hover:bg-emerald-700">
                                        {processing ? (
                                            <>
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                Memproses...
                                            </>
                                        ) : (
                                            <>
                                                Terbitkan PO <Award className="w-5 h-5" />
                                            </>
                                        )}
                                    </Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
