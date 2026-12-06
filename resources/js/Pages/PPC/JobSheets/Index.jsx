import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, router, usePage } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PlayCircle, CheckCircle2, Clock, Wrench, Factory, Printer, Briefcase } from 'lucide-react';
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
} from '@/components/ui/alert-dialog';

export default function Index({ jobSheets }) {
    const { auth } = usePage().props;
    const isKetuaPpc = auth.user.role === 'ketua_ppc';

    const updateStatus = (id, newStatus) => {
        router.patch(route('ppc.job-sheets.status', id), {
            status: newStatus
        }, {
            preserveScroll: true
        });
    };

    const [confirmDialog, setConfirmDialog] = useState({
        isOpen: false,
        jobSheetId: null,
        newStatus: null,
        title: '',
        description: ''
    });

    const handleConfirm = () => {
        if (confirmDialog.jobSheetId && confirmDialog.newStatus) {
            updateStatus(confirmDialog.jobSheetId, confirmDialog.newStatus);
        }
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
    };

    const getColumnStyles = (statusKey) => {
        switch (statusKey) {
            case 'pending':
                return {
                    bg: 'bg-slate-50/50',
                    border: 'border-slate-200',
                    headerBg: 'bg-slate-100/50',
                    text: 'text-slate-700',
                    badge: 'bg-slate-200 text-slate-700',
                    cardBorder: 'border-slate-200',
                    cardHover: 'hover:border-slate-300 hover:shadow-slate-200'
                };
            case 'in_progress':
                return {
                    bg: 'bg-slate-50/50',
                    border: 'border-slate-200',
                    headerBg: 'bg-slate-100/50',
                    text: 'text-blue-700',
                    badge: 'bg-blue-100 text-blue-700',
                    cardBorder: 'border-slate-200',
                    cardHover: 'hover:border-blue-200 hover:shadow-blue-100'
                };
            case 'completed':
                return {
                    bg: 'bg-slate-50/50',
                    border: 'border-slate-200',
                    headerBg: 'bg-slate-100/50',
                    text: 'text-emerald-700',
                    badge: 'bg-emerald-100 text-emerald-700',
                    cardBorder: 'border-slate-200',
                    cardHover: 'hover:border-emerald-200 hover:shadow-emerald-100'
                };
            default:
                return { bg: '', border: '', headerBg: '', text: '', badge: '', cardBorder: '', cardHover: '' };
        }
    };

    const renderColumn = (title, icon, statusKey) => {
        const items = jobSheets.filter(js => js.status === statusKey);
        const styles = getColumnStyles(statusKey);
        
        return (
            <div className={`flex flex-col ${styles.bg} rounded-3xl border ${styles.border} overflow-hidden h-full shadow-sm`}>
                <div className={`p-5 border-b ${styles.border} flex items-center justify-between ${styles.headerBg}`}>
                    <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-xl bg-white shadow-sm ${styles.text}`}>
                            {icon}
                        </div>
                        <h3 className={`font-bold text-base tracking-wide ${styles.text}`}>{title}</h3>
                    </div>
                    <span className={`${styles.badge} text-xs font-extrabold px-3 py-1 rounded-full shadow-sm`}>
                        {items.length}
                    </span>
                </div>
                
                <div className="p-4 flex-1 overflow-y-auto space-y-4">
                    {items.length === 0 ? (
                        <div className={`text-center p-8 rounded-2xl border-2 border-dashed ${styles.border} bg-white/50 m-2`}>
                            <p className="text-slate-400 font-medium text-sm">Tidak ada pekerjaan</p>
                        </div>
                    ) : (
                        items.map(js => (
                            <div key={js.id} className={`bg-white rounded-2xl border ${styles.cardBorder} p-5 shadow-sm transition-all duration-200 ${styles.cardHover} group relative overflow-hidden`}>
                                {/* Top Badges */}
                                <div className="flex justify-between items-start mb-3">
                                    <div className="flex flex-col">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">No. SPK</p>
                                        <span className="font-extrabold text-slate-900 text-base">{js.job_sheet_number}</span>
                                    </div>
                                    <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-2.5 py-1 rounded-lg border border-slate-200 flex items-center gap-1 shrink-0 ml-2">
                                        <Briefcase className="w-3 h-3" />
                                        {js.purchase_order?.quotation?.inquiry?.customer?.name}
                                    </span>
                                </div>

                                <div className="mb-4">
                                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Jenis Layanan</p>
                                    <p className="text-sm font-medium text-slate-800 line-clamp-2">
                                        {js.purchase_order?.quotation?.inquiry?.request_type}
                                    </p>
                                </div>
                                
                                <div className={`pt-4 border-t ${styles.cardBorder} flex flex-col gap-2`}>
                                    <div className="flex items-center w-full gap-2">
                                        <a href={route('ppc.job-sheets.print', js.id)} target="_blank" rel="noreferrer" className="flex-1">
                                            <Button size="sm" variant="outline" className="w-full gap-2 h-9 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-semibold shadow-sm transition-all">
                                                <Printer className="w-4 h-4" /> Cetak
                                            </Button>
                                        </a>
                                        {statusKey === 'pending' && !isKetuaPpc && (
                                            <Button 
                                                size="sm" 
                                                className="flex-[2] gap-2 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold shadow-sm transition-all"
                                                onClick={() => {
                                                    setConfirmDialog({
                                                        isOpen: true,
                                                        jobSheetId: js.id,
                                                        newStatus: 'in_progress',
                                                        title: 'Mulai Produksi?',
                                                        description: 'Apakah Anda yakin ingin memulai produksi untuk Job Sheet ini? Status akan berubah menjadi Sedang Diproses.'
                                                    });
                                                }}
                                            >
                                                <PlayCircle className="w-4 h-4" /> Mulai Produksi
                                            </Button>
                                        )}
                                        {statusKey === 'in_progress' && !isKetuaPpc && (
                                            <Button 
                                                size="sm" 
                                                className="flex-[2] gap-2 h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm transition-all"
                                                onClick={() => {
                                                    setConfirmDialog({
                                                        isOpen: true,
                                                        jobSheetId: js.id,
                                                        newStatus: 'completed',
                                                        title: 'Tandai Selesai?',
                                                        description: 'Apakah Anda yakin menandai produksi Job Sheet ini telah selesai?'
                                                    });
                                                }}
                                            >
                                                <CheckCircle2 className="w-4 h-4" /> Tandai Selesai
                                            </Button>
                                        )}
                                    </div>
                                    {statusKey === 'completed' && (
                                        <div className="w-full flex justify-center mt-1">
                                            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 border border-emerald-100 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
                                                <CheckCircle2 className="w-3.5 h-3.5" /> Produksi Rampung
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
        );
    };

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Manajemen Produksi (Divisi Inhouse)</h2>
            }
        >
            <Head title="Manajemen Produksi - Divisi" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    
                    {/* Header Card */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm relative overflow-hidden mb-8">
                        <div className="absolute top-0 right-0 p-8 opacity-[0.03] pointer-events-none text-slate-900">
                            <Factory className="w-48 h-48" />
                        </div>
                        <div className="relative z-10">
                            <h3 className="text-2xl font-bold mb-2 tracking-tight flex items-center gap-3 text-slate-900">
                                <Factory className="w-7 h-7 text-primary" /> Lantai Produksi
                            </h3>
                            <p className="text-slate-500 text-sm font-medium max-w-xl">
                                Kelola dan pantau seluruh pergerakan Job Sheet berstatus eksekusi INHOUSE dalam papan Kanban.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch min-h-[600px]">
                        {/* Kolom Pending */}
                        {renderColumn(
                            'Antrean Masuk', 
                            <Clock className="w-5 h-5" />, 
                            'pending'
                        )}

                        {/* Kolom In Progress */}
                        {renderColumn(
                            'Sedang Diproses', 
                            <Wrench className="w-5 h-5" />, 
                            'in_progress'
                        )}

                        {/* Kolom Completed */}
                        {renderColumn(
                            'Selesai', 
                            <CheckCircle2 className="w-5 h-5" />, 
                            'completed'
                        )}
                    </div>

                </div>
            </div>

            {/* Confirmation Dialog */}
            <AlertDialog open={confirmDialog.isOpen} onOpenChange={(open) => setConfirmDialog(prev => ({ ...prev, isOpen: open }))}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl">{confirmDialog.title}</AlertDialogTitle>
                        <AlertDialogDescription className="text-base leading-relaxed text-slate-600 mt-2">{confirmDialog.description}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6">
                        <AlertDialogCancel className="rounded-xl h-11 px-6 font-semibold">Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={handleConfirm} className="rounded-xl h-11 px-6 font-semibold bg-slate-900 text-white hover:bg-slate-800">
                            Ya, Lanjutkan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
