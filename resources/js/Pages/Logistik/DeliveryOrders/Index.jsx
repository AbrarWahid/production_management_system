import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Truck, ArrowRight, CheckCircle2, User, FileText, Printer, Search, Pencil } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

import { useState } from 'react';

export default function Index({ pendingJobSheets, completedDos }) {
    const [searchQuery, setSearchQuery] = useState('');

    const filteredDos = completedDos.filter(doItem => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (doItem.do_number || '').toLowerCase().includes(q) ||
               (doItem.job_sheet?.job_sheet_number || '').toLowerCase().includes(q) ||
               (doItem.job_sheet?.purchase_order?.quotation?.inquiry?.customer?.name || '').toLowerCase().includes(q);
    });
    const { auth } = usePage().props;
    const isKetuaLogistik = auth.user.role === 'ketua_logistik';

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Pengiriman (Delivery Orders)</h2>
            }
        >
            <Head title="Pengiriman (DO) - Logistik" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Daftar Job Sheet yang belum di DO */}
                    <div className="space-y-4">
                        <h3 className="font-semibold text-lg text-slate-900 flex items-center gap-2">
                            <FileText className="w-5 h-5 text-primary" />
                            Siap Kirim (Antrean DO)
                        </h3>
                        <div className="space-y-4">
                            {pendingJobSheets.length === 0 ? (
                                <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                    <FileText className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                    <p className="text-slate-500 font-medium text-base">Hore! Saat ini tidak ada Job Sheet yang telah selesai diproduksi dan menunggu pengiriman.</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {pendingJobSheets.map(job => (
                                        <div key={job.id} className="group relative bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg hover:border-emerald-500/40 transition-all duration-300 flex flex-col md:flex-row md:items-center justify-between gap-6 overflow-hidden">
                                            {/* Decorative Background Element */}
                                            <div className="absolute top-1/2 -translate-y-1/2 -right-10 w-32 h-32 bg-emerald-500/5 rounded-full blur-2xl transition-all duration-500 group-hover:bg-emerald-500/10 group-hover:scale-150 pointer-events-none" />
                                            
                                            <div className="relative z-10 flex-1">
                                                <div className="flex flex-wrap items-center gap-3 mb-2">
                                                    <span className="font-semibold text-slate-900">{job.purchase_order?.quotation?.inquiry?.customer?.name}</span>
                                                    <span className="text-slate-300 hidden sm:inline">•</span>
                                                    <span className={`shrink-0 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                                                        job.execution_type === 'inhouse' 
                                                            ? 'bg-blue-50 text-blue-700 border border-blue-200' 
                                                            : 'bg-purple-50 text-purple-700 border border-purple-200'
                                                    }`}>
                                                        {job.execution_type === 'inhouse' ? 'Inhouse' : 'Outhouse'}
                                                    </span>
                                                    <span className="text-slate-300 hidden sm:inline">•</span>
                                                    <span className="text-xs font-medium text-slate-400 bg-slate-50 px-2 py-1 rounded-md border border-slate-100">
                                                        Ref SPK: {job.job_sheet_number}
                                                    </span>
                                                </div>
                                                
                                                <h4 className="text-lg font-bold text-slate-900 mb-1 leading-tight group-hover:text-emerald-500 transition-colors">
                                                    {job.purchase_order?.quotation?.inquiry?.request_type}
                                                </h4>
                                                
                                                <p className="text-sm text-slate-500 line-clamp-1 leading-relaxed">
                                                    {job.purchase_order?.quotation?.inquiry?.description || 'Tidak ada deskripsi spesifik yang diberikan.'}
                                                </p>
                                            </div>
                                            
                                            <div className="relative z-10 shrink-0 md:pl-6 md:border-l md:border-slate-100 flex items-center justify-end w-full md:w-auto">
                                                {!isKetuaLogistik && (
                                                    <Link href={route('logistik.delivery-orders.create', job.id)} className="w-full md:w-auto">
                                                        <Button size="sm" className="w-full md:w-auto gap-2 rounded-xl bg-slate-900 hover:bg-emerald-500 shadow-sm hover:shadow-md h-10 px-6 transition-all hover:scale-105 active:scale-95 text-white">
                                                            Buat DO <ArrowRight className="w-4 h-4" />
                                                        </Button>
                                                    </Link>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Riwayat DO */}
                    <div className="space-y-4 pt-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <h3 className="font-semibold text-lg text-slate-900 flex items-center gap-2">
                                <Truck className="w-5 h-5 text-primary" />
                                Riwayat Delivery Order
                            </h3>
                            <div className="relative w-full sm:w-64">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                                <Input 
                                    type="search" 
                                    placeholder="Cari No. DO atau Customer..." 
                                    className="pl-9 bg-white" 
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                        </div>

                        {completedDos.length === 0 ? (
                            <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                <FileText className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                <p className="text-slate-500 font-medium text-base">Belum ada riwayat dokumen Delivery Order.</p>
                            </div>
                        ) : (
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                                <div className="overflow-x-auto">
                                    <Table className="w-full caption-bottom text-sm min-w-3xl">
                                        <TableHeader className="bg-slate-50/50">
                                            <TableRow>
                                                <TableHead className="font-semibold text-slate-600 w-[20%]">Tujuan (Customer)</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[15%]">No DO</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[20%]">No SPK (Ref)</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[15%]">Tanggal Kirim</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[15%]">Status</TableHead>
                                                <TableHead className="font-semibold text-slate-600 text-right w-[15%]">Aksi</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredDos.map((doItem) => (
                                                <TableRow key={doItem.id}>
                                                    <TableCell className="font-bold text-primary">
                                                        <div className="flex items-center gap-3">
                                                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 font-semibold text-[10px] border border-slate-200 shrink-0">
                                                                {doItem.job_sheet?.purchase_order?.quotation?.inquiry?.customer?.name?.substring(0, 2).toUpperCase() || 'NA'}
                                                            </div>
                                                            <div>
                                                                <p className="text-sm font-bold text-primary">{doItem.job_sheet?.purchase_order?.quotation?.inquiry?.customer?.name}</p>
                                                            </div>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="text-slate-600 font-semibold">
                                                        {doItem.do_number}
                                                    </TableCell>
                                                    <TableCell className="text-slate-500">
                                                        {doItem.job_sheet?.job_sheet_number}
                                                    </TableCell>
                                                    <TableCell className="text-slate-500">
                                                        {new Date(doItem.delivery_date).toLocaleDateString('id-ID')}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge className="bg-teal-400/10 text-teal-500 hover:bg-teal-400/20 border-transparent shadow-none font-medium">
                                                            <CheckCircle2 className="w-3 h-3 mr-1" /> {doItem.status}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right flex items-center justify-end gap-3 h-[60px]">
                                                        {!isKetuaLogistik && (
                                                            <Link href={route('logistik.delivery-orders.edit', doItem.id)}>
                                                                <Pencil className="w-4 h-4 cursor-pointer text-slate-400 hover:text-emerald-600 transition-colors inline-block" title="Edit DO" />
                                                            </Link>
                                                        )}
                                                        <a href={route('delivery-orders.print', doItem.id)} target="_blank" rel="noreferrer">
                                                            <Printer className="w-4 h-4 cursor-pointer text-slate-400 hover:text-blue-600 transition-colors inline-block" title="Cetak DO" />
                                                        </a>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            </div>
                        )}
                    </div>

                </div>
            </div>
        </AuthenticatedLayout>
    );
}
