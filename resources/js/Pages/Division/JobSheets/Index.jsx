import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, router } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PlayCircle, CheckCircle2, Clock, Wrench, Factory } from 'lucide-react';

export default function Index({ jobSheets }) {
    const updateStatus = (id, newStatus) => {
        router.patch(route('division.job-sheets.status', id), {
            status: newStatus
        }, {
            preserveScroll: true
        });
    };

    const renderColumn = (title, icon, statusKey, bgColor, borderColor, textColor) => {
        const items = jobSheets.filter(js => js.status === statusKey);
        
        return (
            <div className={`flex flex-col bg-slate-50/50 rounded-xl border ${borderColor} overflow-hidden h-full`}>
                <div className={`p-4 border-b ${borderColor} flex items-center justify-between bg-white`}>
                    <div className="flex items-center gap-2">
                        {icon}
                        <h3 className={`font-semibold ${textColor}`}>{title}</h3>
                    </div>
                    <span className="bg-slate-100 text-slate-600 text-xs font-bold px-2 py-1 rounded-full">
                        {items.length}
                    </span>
                </div>
                
                <div className="p-4 flex-1 overflow-y-auto space-y-4">
                    {items.length === 0 ? (
                        <div className="text-center py-8 text-slate-400 text-sm">
                            Kosong
                        </div>
                    ) : (
                        items.map(js => (
                            <Card key={js.id} className="border border-slate-200 shadow-sm hover:shadow-md transition-shadow cursor-default">
                                <CardContent className="p-4">
                                    <div className="flex justify-between items-start mb-2">
                                        <span className="font-bold text-slate-900">{js.job_sheet_number}</span>
                                        <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded border border-slate-200">
                                            {js.purchaseOrder?.quotation?.inquiry?.customer?.name}
                                        </span>
                                    </div>
                                    <p className="text-sm text-slate-600 mb-4 line-clamp-2">
                                        Proyek: {js.purchaseOrder?.quotation?.inquiry?.request_type}
                                    </p>
                                    
                                    <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                                        {statusKey === 'pending' && (
                                            <Button 
                                                size="sm" 
                                                className="w-full bg-blue-600 hover:bg-blue-700 gap-2"
                                                onClick={() => updateStatus(js.id, 'in_progress')}
                                            >
                                                <PlayCircle className="w-4 h-4" /> Mulai Produksi
                                            </Button>
                                        )}
                                        {statusKey === 'in_progress' && (
                                            <Button 
                                                size="sm" 
                                                className="w-full bg-emerald-600 hover:bg-emerald-700 gap-2"
                                                onClick={() => updateStatus(js.id, 'completed')}
                                            >
                                                <CheckCircle2 className="w-4 h-4" /> Tandai Selesai
                                            </Button>
                                        )}
                                        {statusKey === 'completed' && (
                                            <span className="text-xs font-medium text-emerald-600 flex items-center gap-1 mx-auto">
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
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">Manajemen Produksi (Divisi Inhouse)</h2>
            }
        >
            <Head title="Manajemen Produksi - Divisi" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8">
                    
                    <div className="mb-6 bg-slate-900 rounded-xl p-6 text-white flex items-center justify-between shadow-lg">
                        <div>
                            <h3 className="text-xl font-bold flex items-center gap-2 mb-1">
                                <Factory className="w-6 h-6 text-blue-400" /> Lantai Produksi
                            </h3>
                            <p className="text-slate-400 text-sm">Kelola dan pantau seluruh Job Sheet berstatus eksekusi INHOUSE.</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch min-h-[500px]">
                        {/* Kolom Pending */}
                        {renderColumn(
                            'Antrean Masuk', 
                            <Clock className="w-5 h-5 text-amber-500" />, 
                            'pending',
                            'bg-amber-50/30',
                            'border-amber-200/50',
                            'text-amber-900'
                        )}

                        {/* Kolom In Progress */}
                        {renderColumn(
                            'Sedang Diproses', 
                            <Wrench className="w-5 h-5 text-blue-500" />, 
                            'in_progress',
                            'bg-blue-50/30',
                            'border-blue-200/50',
                            'text-blue-900'
                        )}

                        {/* Kolom Completed */}
                        {renderColumn(
                            'Selesai', 
                            <CheckCircle2 className="w-5 h-5 text-emerald-500" />, 
                            'completed',
                            'bg-emerald-50/30',
                            'border-emerald-200/50',
                            'text-emerald-900'
                        )}
                    </div>

                </div>
            </div>
        </AuthenticatedLayout>
    );
}
