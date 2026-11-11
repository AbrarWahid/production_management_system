import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { LayoutDashboard, ArrowRight, ClipboardList, ShoppingCart, CheckCircle2, Factory, Pencil, Truck, Search } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useState } from 'react';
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

export default function Index({ pendingJobSheets, outboundPos }) {
    const { auth } = usePage().props;
    const isKetuaLogistik = auth.user.role === 'ketua_logistik';
    const [searchQuery, setSearchQuery] = useState('');

    const filteredOutboundPos = outboundPos.filter(po => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (po.po_number || '').toLowerCase().includes(q) ||
               (po.vendor?.name || '').toLowerCase().includes(q) ||
               (po.job_sheet?.job_sheet_number || '').toLowerCase().includes(q);
    });
    const updateStatus = (id, newStatus) => {
        router.patch(route('logistik.outbound-pos.status', id), {
            status: newStatus
        }, {
            preserveScroll: true
        });
    };

    const [confirmId, setConfirmId] = useState(null);

    const handleConfirm = () => {
        if (confirmId) {
            updateStatus(confirmId, 'completed');
            setConfirmId(null);
        }
    };

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Pengadaan Vendor</h2>
            }
        >
            <Head title="Pengadaan Vendor" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {/* Antrean Eksekusi Outhouse */}
                    {/* Antrean Eksekusi Outhouse */}
                    <div className="space-y-4">
                        <h3 className="font-semibold text-lg text-slate-900 flex items-center gap-2">
                            <ShoppingCart className="w-5 h-5 text-primary" />
                            Antrean PO Vendor
                        </h3>
                        <div className="space-y-4">
                            {pendingJobSheets.length === 0 ? (
                                <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                    <ShoppingCart className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                    <p className="text-slate-500 font-medium text-base">Belum ada pesanan yang perlu dibuatkan PO vendor.</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {pendingJobSheets.map(js => (
                                        <div key={js.id} className="group relative bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg hover:border-primary/40 transition-all duration-300 flex flex-col md:flex-row md:items-center justify-between gap-6 overflow-hidden">
                                            {/* Decorative Background Element */}
                                            <div className="absolute top-1/2 -translate-y-1/2 -right-10 w-32 h-32 bg-primary/5 rounded-full blur-2xl transition-all duration-500 group-hover:bg-primary/10 group-hover:scale-150 pointer-events-none" />
                                            
                                            <div className="relative z-10 flex-1">
                                                <div className="flex flex-wrap items-center gap-3 mb-2">
                                                    <span className="font-semibold text-slate-900">{js.purchase_order?.quotation?.inquiry?.customer?.name}</span>
                                                    <span className="text-slate-300 hidden sm:inline">•</span>
                                                    <span className="shrink-0 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
                                                        OUTHOUSE
                                                    </span>
                                                    <span className="text-slate-300 hidden sm:inline">•</span>
                                                    <span className="text-xs font-medium text-slate-400 bg-slate-50 px-2 py-1 rounded-md border border-slate-100">
                                                        Ref SPK: {js.job_sheet_number}
                                                    </span>
                                                </div>
                                                
                                                <h4 className="text-lg font-bold text-slate-900 mb-1 leading-tight group-hover:text-primary transition-colors">
                                                    {js.purchase_order?.quotation?.inquiry?.request_type}
                                                </h4>
                                                
                                                <p className="text-sm text-slate-500 line-clamp-1 leading-relaxed">
                                                    {js.purchase_order?.quotation?.inquiry?.description || 'Tidak ada deskripsi spesifik yang diberikan.'}
                                                </p>
                                            </div>
                                            
                                            <div className="relative z-10 shrink-0 md:pl-6 md:border-l md:border-slate-100 flex items-center justify-end w-full md:w-auto">
                                                {!isKetuaLogistik && (
                                                    <Link href={route('logistik.outbound-pos.create', js.id)} className="w-full md:w-auto">
                                                        <Button size="sm" className="w-full md:w-auto gap-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm hover:shadow-md h-10 px-6 transition-all hover:scale-105 active:scale-95">
                                                            Terbitkan Outbound PO <ArrowRight className="w-4 h-4" />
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

                    {/* Riwayat Outbound PO */}
                    <div className="space-y-4 pt-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <h3 className="font-semibold text-lg text-slate-900 flex items-center gap-2">
                                <Truck className="w-5 h-5 text-primary" />
                                Riwayat PO Vendor
                            </h3>
                            <div className="relative w-full sm:w-72">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                                <Input 
                                    type="search" 
                                    placeholder="Cari No. PO, Vendor, atau No. SPK..." 
                                    className="pl-9 bg-white" 
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                        </div>

                        {outboundPos.length === 0 ? (
                            <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                <ClipboardList className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                <p className="text-slate-500 font-medium text-base">Belum ada riwayat PO vendor.</p>
                            </div>
                        ) : filteredOutboundPos.length === 0 ? (
                            <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                <p className="text-slate-500 font-medium text-base">Tidak ditemukan riwayat PO vendor untuk pencarian tersebut.</p>
                            </div>
                        ) : (
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                                <div className="overflow-x-auto">
                                    <Table className="w-full caption-bottom text-sm min-w-3xl">
                                        <TableHeader className="bg-slate-50/50">
                                            <TableRow>
                                                <TableHead className="font-semibold text-slate-600 w-[20%]">Nomor PO Keluar</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[20%]">Vendor (Pihak Ke-3)</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[15%]">Referensi JS</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[15%]">Nilai (Rp)</TableHead>
                                                <TableHead className="font-semibold text-slate-600 w-[15%]">Status</TableHead>
                                                <TableHead className="font-semibold text-slate-600 text-right w-[15%]">Aksi</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredOutboundPos.map((po) => (
                                                <TableRow key={po.id}>
                                                    <TableCell className="font-bold text-primary">
                                                        {po.po_number}
                                                    </TableCell>
                                                    <TableCell className="text-slate-900 font-medium">
                                                        {po.vendor?.name}
                                                    </TableCell>
                                                    <TableCell className="text-slate-600">
                                                        {po.job_sheet?.job_sheet_number}
                                                    </TableCell>
                                                    <TableCell className="font-semibold">
                                                        {Number(po.amount).toLocaleString('id-ID')}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge className={`${
                                                            po.status === 'completed' ? 'bg-teal-400/10 text-teal-500 hover:bg-teal-400/20 border-transparent' : 'bg-orange-400/10 text-orange-500 hover:bg-orange-400/20 border-transparent'
                                                        } shadow-none font-medium`}>
                                                            {po.status === 'completed' ? 'Selesai Diterima' : 'Menunggu Vendor'}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right flex items-center justify-end gap-3 h-[60px]">
                                                        {po.status === 'pending' && !isKetuaLogistik && (
                                                            <>
                                                                <Link href={route('logistik.outbound-pos.edit', po.id)}>
                                                                    <Pencil 
                                                                        className="w-4 h-4 cursor-pointer text-slate-400 hover:text-primary transition-colors inline-block" 
                                                                        title="Edit Outbound PO"
                                                                    />
                                                                </Link>
                                                                <CheckCircle2 
                                                                    className="w-5 h-5 cursor-pointer text-slate-400 hover:text-primary transition-colors inline-block" 
                                                                    title="Konfirmasi Terima Barang"
                                                                    onClick={() => setConfirmId(po.id)}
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

            <AlertDialog open={!!confirmId} onOpenChange={(open) => !open && setConfirmId(null)}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">Konfirmasi Terima Barang</AlertDialogTitle>
                        <AlertDialogDescription className="text-base mt-2 text-slate-600">
                            Apakah Anda yakin Vendor telah menyelesaikan pesanannya dan barang telah diterima dengan baik? 
                            Aksi ini tidak dapat dibatalkan.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6">
                        <AlertDialogCancel className="rounded-xl font-semibold">Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={handleConfirm} className="rounded-xl font-semibold bg-primary hover:bg-primary/90 text-primary-foreground">
                            Ya, Sudah Diterima
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
