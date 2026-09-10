import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage, router } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { LayoutDashboard, ArrowRight, ClipboardList, Pencil, Trash2, Search } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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

export default function Index({ pendingPOs, jobSheets }) {
    const { auth } = usePage().props;
    const isKetuaDpb = auth.user.role === 'ketua_dpb';
    const [jobSheetToDelete, setJobSheetToDelete] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');

    const filteredJobSheets = jobSheets.filter(js => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (js.job_sheet_number || '').toLowerCase().includes(q) ||
               (js.purchase_order?.po_number || '').toLowerCase().includes(q) ||
               (js.execution_type || '').toLowerCase().includes(q);
    });

    const executeDelete = () => {
        if (jobSheetToDelete) {
            router.delete(route('dpb.job-sheets.destroy', jobSheetToDelete), {
                onFinish: () => setJobSheetToDelete(null)
            });
        }
    };
    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Work Order Registration</h2>
            }
        >
            <Head title="Work Order Registration - DPB" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Antrean PO dari Customer */}
                    <div className="space-y-4">
                        <h3 className="font-semibold text-lg text-slate-900 flex items-center gap-2">
                            <LayoutDashboard className="w-5 h-5 text-emerald-600" />
                            List Registrasion Work Order
                        </h3>
                        <div className="w-full">
                            {pendingPOs.length === 0 ? (
                                <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                    <ClipboardList className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                    <p className="text-slate-500 font-medium text-base">Hore! Tidak ada antrean Purchase Order baru dari Klien.</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {pendingPOs.map(po => (
                                        <div key={po.id} className="group relative bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg hover:border-emerald-500/40 transition-all duration-300 flex flex-col md:flex-row md:items-center justify-between gap-6 overflow-hidden">
                                            {/* Decorative Background Element */}
                                            <div className="absolute top-1/2 -translate-y-1/2 -right-10 w-32 h-32 bg-emerald-500/5 rounded-full blur-2xl transition-all duration-500 group-hover:bg-emerald-500/10 group-hover:scale-150 pointer-events-none" />
                                            
                                            <div className="relative z-10 flex-1">
                                                <div className="flex flex-wrap items-center gap-3 mb-2">
                                                    <span className="font-semibold text-slate-900">{po.quotation?.inquiry?.customer?.name}</span>
                                                    <span className="text-slate-300 hidden sm:inline">•</span>
                                                    <span className={`shrink-0 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                                                        po.quotation?.inquiry?.feasibility_status === 'feasible_inhouse' 
                                                            ? 'bg-blue-50 text-blue-700 border border-blue-200' 
                                                            : 'bg-purple-50 text-purple-700 border border-purple-200'
                                                    }`}>
                                                        {po.quotation?.inquiry?.feasibility_status === 'feasible_inhouse' ? 'Inhouse' : 'Outhouse'}
                                                    </span>
                                                    <span className="text-slate-300 hidden sm:inline">•</span>
                                                    <span className="text-xs font-medium text-slate-400 bg-slate-50 px-2 py-1 rounded-md border border-slate-100">
                                                        Ref PO: {po.po_number}
                                                    </span>
                                                </div>
                                                
                                                <h4 className="text-lg font-bold text-slate-900 mb-1 leading-tight group-hover:text-emerald-500 transition-colors">
                                                    {po.quotation?.inquiry?.request_type}
                                                </h4>
                                                
                                                <p className="text-sm text-slate-500 line-clamp-1 leading-relaxed">
                                                    {po.quotation?.inquiry?.description || 'Tidak ada deskripsi spesifik yang diberikan.'}
                                                </p>
                                            </div>
                                            
                                            <div className="relative z-10 shrink-0 md:pl-6 md:border-l md:border-slate-100 flex items-center justify-end w-full md:w-auto">
                                                {!isKetuaDpb && (
                                                    <Link href={route('dpb.job-sheets.create', po.id)} className="w-full md:w-auto">
                                                        <Button size="sm" className="w-full md:w-auto gap-2 rounded-xl bg-slate-900 hover:bg-emerald-500 shadow-sm hover:shadow-md h-10 px-6 transition-all hover:scale-105 active:scale-95 text-white">
                                                            Registrasi <ArrowRight className="w-4 h-4" />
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

                    {/* Riwayat Job Sheet */}
                    <div className="space-y-4 pt-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <h3 className="font-semibold text-lg text-slate-900 flex items-center gap-2">
                                <ClipboardList className="w-5 h-5 text-primary" />
                                Work Order History
                            </h3>
                            <div className="relative w-full sm:w-64">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                                <Input 
                                    type="search" 
                                    placeholder="Cari Nomor SPK..." 
                                    className="pl-9 bg-white" 
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                        </div>

                        {jobSheets.length === 0 ? (
                            <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                <ClipboardList className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                <p className="text-slate-500 font-medium text-base">Belum ada riwayat Job Sheet yang diregistrasi.</p>
                            </div>
                        ) : (
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                                <div className="overflow-x-auto">
                                    <Table className="w-full caption-bottom text-sm min-w-3xl">
                                        <TableHeader className="bg-slate-50/50">
                                            <TableRow>
                                                <TableHead className="font-semibold text-slate-600 w-[25%]">Nomor SPK</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[20%]">Terkait PO</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[15%]">Tipe Eksekusi</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[25%]">Status</TableHead>
                                                <TableHead className="font-semibold text-slate-600 text-right w-[15%]">Aksi</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredJobSheets.map((js) => (
                                                <TableRow key={js.id}>
                                                    <TableCell className="font-bold text-primary">
                                                        {js.job_sheet_number}
                                                    </TableCell>
                                                    <TableCell className="text-slate-600">
                                                        {js.purchase_order?.po_number}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge className={`${js.execution_type === 'inhouse' ? 'bg-teal-400/10 text-teal-500 hover:bg-teal-400/20 border-transparent' : 'bg-purple-400/10 text-purple-500 hover:bg-purple-400/20 border-transparent'} shadow-none font-medium`}>
                                                            {js.execution_type.toUpperCase()}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge className={`${
                                                            js.status === 'pending' ? 'bg-orange-400/10 text-orange-500 hover:bg-orange-400/20 border-transparent' :
                                                            js.status === 'in_progress' ? 'bg-blue-400/10 text-blue-500 hover:bg-blue-400/20 border-transparent' :
                                                            'bg-teal-400/10 text-teal-500 hover:bg-teal-400/20 border-transparent'
                                                        } shadow-none font-medium`}>
                                                            {js.status === 'pending' ? 'Pending (Menunggu Logistik)' : 
                                                             js.status === 'in_progress' ? 'Sedang Dikerjakan' : 'Selesai'}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right flex items-center justify-end gap-3 h-[60px]">
                                                        {js.status === 'pending' && !isKetuaDpb && (
                                                            <>
                                                                <Link href={route('dpb.job-sheets.edit', js.id)}>
                                                                    <Pencil className="w-4 h-4 cursor-pointer text-slate-400 hover:text-blue-600 transition-colors inline-block" title="Edit" />
                                                                </Link>
                                                                <Trash2 
                                                                    className="w-4 h-4 cursor-pointer text-slate-400 hover:text-red-500 transition-colors inline-block" 
                                                                    title="Hapus"
                                                                    onClick={() => setJobSheetToDelete(js.id)}
                                                                />
                                                            </>
                                                        )}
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

            <AlertDialog open={!!jobSheetToDelete} onOpenChange={(open) => !open && setJobSheetToDelete(null)}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">Hapus Registrasi Job Sheet?</AlertDialogTitle>
                        <AlertDialogDescription className="text-base leading-relaxed text-slate-600 mt-2">
                            Tindakan ini tidak dapat dibatalkan. Data Job Sheet akan dihapus dan PO akan kembali berstatus "Menunggu Registrasi".
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6">
                        <AlertDialogCancel className="rounded-xl h-11 px-6 font-semibold">Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={executeDelete} className="rounded-xl h-11 px-6 font-semibold bg-red-600 hover:bg-red-700 text-white">
                            Ya, Hapus
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
