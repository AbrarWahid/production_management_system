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
                                    
                                    <div className="pt-3 border-t border-border flex justify-end gap-2">
                                        {statusKey === 'pending' && (
                                            <Button 
                                                size="sm" 
                                                className="w-full gap-2"
                                                onClick={() => updateStatus(js.id, 'in_progress')}
                                            >
                                                <PlayCircle className="w-4 h-4" /> Mulai Produksi
                                            </Button>
                                        )}
                                        {statusKey === 'in_progress' && (
                                            <Button 
                                                size="sm" 
                                                variant="secondary"
                                                className="w-full gap-2"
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
        </AuthenticatedLayout>
    );
}
