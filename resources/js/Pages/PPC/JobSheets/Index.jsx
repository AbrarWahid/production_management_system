import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, router, usePage } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PlayCircle, CheckCircle2, Clock, Wrench, Factory, Printer } from 'lucide-react';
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

    const renderColumn = (title, icon, statusKey, bgColor, borderColor, textColor) => {
        const items = jobSheets.filter(js => js.status === statusKey);
        
        return (
            <div className={`flex flex-col ${bgColor} rounded-xl border ${borderColor} overflow-hidden h-full`}>
                <div className={`p-4 border-b ${borderColor} flex items-center justify-between bg-card text-card-foreground`}>
                    <div className="flex items-center gap-2">
                        {icon}
                        <h3 className={`font-semibold ${textColor}`}>{title}</h3>
                    </div>
                    <span className="bg-secondary text-secondary-foreground text-xs font-bold px-2 py-1 rounded-full">
                        {items.length}
                    </span>
                </div>
                
                <div className="p-4 flex-1 overflow-y-auto space-y-4">
                    {items.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground text-sm">
                            Kosong
                        </div>
                    ) : (
                        items.map(js => (
                            <Card key={js.id} className="border-border shadow-sm hover:shadow-md transition-shadow cursor-default bg-card text-card-foreground">
                                <CardContent className="p-4">
                                    <div className="flex justify-between items-start mb-2">
                                        <span className="font-bold">{js.job_sheet_number}</span>
                                        <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded border border-border">
                                            {js.purchaseOrder?.quotation?.inquiry?.customer?.name}
                                        </span>
                                    </div>
                                    <p className="text-sm text-muted-foreground mb-4 line-clamp-2">
                                        Proyek: {js.purchaseOrder?.quotation?.inquiry?.request_type}
                                    </p>
                                    
                                    <div className="pt-3 border-t border-border flex flex-col gap-2">
                                        <div className="flex items-center w-full gap-2">
                                            <a href={route('ppc.job-sheets.print', js.id)} target="_blank" rel="noreferrer" className="flex-1">
                                                <Button size="sm" variant="outline" className="w-full gap-2 border-blue-200 text-blue-700 hover:bg-blue-50">
                                                    <Printer className="w-4 h-4" /> Cetak SPK
                                                </Button>
                                            </a>
                                            {statusKey === 'pending' && !isKetuaPpc && (
                                                <Button 
                                                    size="sm" 
                                                    className="flex-1 gap-2 bg-slate-900 hover:bg-slate-800 text-white"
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
                                                    className="flex-1 gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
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
                                            <span className="text-xs font-medium text-emerald-600 flex items-center gap-1 mx-auto mt-2">
                                                <CheckCircle2 className="w-4 h-4" /> Produksi Rampung
                                            </span>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        ))
                    )}
                </div>
            </div>
        );
    };

    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-foreground leading-tight">Manajemen Produksi (Divisi Inhouse)</h2>
            }
        >
            <Head title="Manajemen Produksi - Divisi" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8">
                    
                    <div className="mb-6 bg-primary text-primary-foreground rounded-xl p-6 flex items-center justify-between shadow-lg">
                        <div>
                            <h3 className="text-xl font-bold flex items-center gap-2 mb-1">
                                <Factory className="w-6 h-6 opacity-80" /> Lantai Produksi
                            </h3>
                            <p className="text-primary-foreground/80 text-sm">Kelola dan pantau seluruh Job Sheet berstatus eksekusi INHOUSE.</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch min-h-[500px]">
                        {/* Kolom Pending */}
                        {renderColumn(
                            'Antrean Masuk', 
                            <Clock className="w-5 h-5 text-muted-foreground" />, 
                            'pending',
                            'bg-muted/30',
                            'border-border',
                            'text-foreground'
                        )}

                        {/* Kolom In Progress */}
                        {renderColumn(
                            'Sedang Diproses', 
                            <Wrench className="w-5 h-5 text-primary" />, 
                            'in_progress',
                            'bg-muted/30',
                            'border-border',
                            'text-foreground'
                        )}

                        {/* Kolom Completed */}
                        {renderColumn(
                            'Selesai', 
                            <CheckCircle2 className="w-5 h-5 text-emerald-600" />, 
                            'completed',
                            'bg-muted/30',
                            'border-border',
                            'text-foreground'
                        )}
                    </div>

                </div>
            </div>

            {/* Confirmation Dialog */}
            <AlertDialog open={confirmDialog.isOpen} onOpenChange={(open) => setConfirmDialog(prev => ({ ...prev, isOpen: open }))}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{confirmDialog.title}</AlertDialogTitle>
                        <AlertDialogDescription>{confirmDialog.description}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={handleConfirm} className="bg-slate-900 text-white hover:bg-slate-800">
                            Ya, Lanjutkan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AuthenticatedLayout>
    );
}
