import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head } from '@inertiajs/react';
import { FileText, Search, Clock, CheckCircle2 } from 'lucide-react';
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";

import { useState } from 'react';

export default function Index({ purchaseOrders }) {
    const [searchQuery, setSearchQuery] = useState('');

    const filteredPurchaseOrders = purchaseOrders.filter(po => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (po.po_number || '').toLowerCase().includes(q) ||
               (po.quotation?.inquiry?.request_type || '').toLowerCase().includes(q);
    });
    return (
        <CustomerLayout>
            <Head title="Purchase Orders" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {purchaseOrders.length === 0 ? (
                        <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                            <FileText className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                            <p className="text-slate-500 font-medium text-base">Belum ada riwayat Purchase Order.</p>
                        </div>
                    ) : (
                        <>
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                                <h3 className="text-2xl font-bold text-slate-800 flex items-center">
                                    <CheckCircle2 className="w-6 h-6 inline-block mr-3 text-primary" />
                                    Daftar Purchase Orders
                                </h3>
                                <div className="relative w-full sm:w-64">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                    <Input
                                        type="search"
                                        placeholder="Cari Nomor PO..."
                                        className="pl-10 h-11 bg-white rounded-xl border-slate-200"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                    />
                                </div>
                            </div>

                            {filteredPurchaseOrders.length === 0 ? (
                                <div className="p-8 text-center bg-white rounded-2xl border border-slate-200">
                                    <p className="text-slate-500 font-medium">Tidak ada Purchase Order yang sesuai dengan pencarian Anda.</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {filteredPurchaseOrders.map((po) => (
                                        <div key={po.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden group">
                                            <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex justify-between items-start gap-4">
                                                <div className="flex gap-3">
                                                    <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                                        <FileText className="w-5 h-5" />
                                                    </div>
                                                    <div>
                                                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-0.5">NOMOR PO</p>
                                                        <p className="font-bold text-slate-900 text-base">{po.po_number}</p>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="p-5 space-y-4">
                                                <div>
                                                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Terkait Proyek</p>
                                                    <p className="font-medium text-slate-800">{po.quotation?.inquiry?.request_type || '-'}</p>
                                                </div>
                                                
                                                <div>
                                                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Total Nilai Kontrak</p>
                                                    <p className="text-xl font-extrabold text-slate-900">
                                                        <span className="text-sm text-slate-400 font-medium mr-1">Rp</span>
                                                        {Number(po.quotation?.total_amount).toLocaleString('id-ID')}
                                                    </p>
                                                </div>
                                                
                                                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                                                    <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
                                                        <Clock className="w-4 h-4" />
                                                        Tanggal Terbit: {new Date(po.issued_date).toLocaleDateString('id-ID', {
                                                            day: 'numeric', month: 'short', year: 'numeric'
                                                        })}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </CustomerLayout>
    );
}
