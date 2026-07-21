import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Loader2, CheckCircle2, XCircle, Building2 } from 'lucide-react';
import { useState } from 'react';

export default function Show({ inquiry, vendors }) {
    const { data, setData, patch, processing, errors } = useForm({
        feasibility_status: inquiry.feasibility_status,
        vendor_id: ''
    });

    const submit = (status) => {
        setData('feasibility_status', status);
        patch(route('upm.inquiries.feasibility', inquiry.id));
    };

    return (
        <AuthenticatedLayout
            header={
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-xl text-slate-800 leading-tight">Evaluasi Kelayakan (Feasibility)</h2>
                    <Link href={route('upm.inquiries.index')}>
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
                            <div>
                                <h4 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-2">Tipe Layanan</h4>
                                <p className="text-slate-900 font-medium text-lg">{inquiry.request_type}</p>
                            </div>
                            <div>
                                <h4 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-2">Deskripsi Kebutuhan</h4>
                                <div className="bg-slate-50 p-4 rounded-lg border border-slate-100">
                                    <p className="text-slate-700 whitespace-pre-wrap">{inquiry.description}</p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-none shadow-sm">
                        <CardHeader>
                            <CardTitle className="text-xl">Keputusan Kelayakan (Feasibility)</CardTitle>
                            <CardDescription>
                                Tentukan apakah proyek ini dapat dikerjakan secara Inhouse, perlu Outhouse ke Vendor, atau Ditolak.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="space-y-4">
                                    <Button 
                                        type="button"
                                        onClick={() => submit('feasible_inhouse')}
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
                                        onClick={() => submit('rejected')}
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
                                        onClick={() => submit('feasible_outhouse')}
                                        disabled={processing || !data.vendor_id}
                                        className="w-full bg-purple-600 hover:bg-purple-700 text-white"
                                    >
                                        {processing && data.feasibility_status === 'feasible_outhouse' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : 'Minta Penawaran Vendor'}
                                    </Button>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
