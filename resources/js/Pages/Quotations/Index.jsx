import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { FileText, ArrowRight, CheckCircle2, Clock, XCircle, Search, Eye, Printer } from 'lucide-react';
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";

import { useState } from 'react';

export default function Index({ quotations }) {
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const tabs = [
        { id: 'all', label: 'Semua' },
        { id: 'pending', label: 'Menunggu' },
        { id: 'approved', label: 'Disetujui' },
        { id: 'rejected', label: 'Ditolak' },
    ];

    const filteredQuotations = quotations.filter(quote => {
        let matchesSearch = true;
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            matchesSearch = (quote.inquiry?.request_type || '').toLowerCase().includes(q) ||
                            (quote.status || '').toLowerCase().includes(q);
        }
        
        let matchesStatus = true;
        if (statusFilter === 'pending') matchesStatus = quote.status === 'pending_customer_approval';
        if (statusFilter === 'approved') matchesStatus = quote.status === 'approved';
        if (statusFilter === 'rejected') matchesStatus = quote.status === 'rejected';
        
        return matchesSearch && matchesStatus;
    });
    
    const getStatusColor = (status) => {
        switch (status) {
            case 'pending_customer_approval': return 'bg-orange-400/10 text-status-warning-fg hover:bg-orange-400/20 border-transparent';
            case 'approved': return 'bg-teal-400/10 text-status-success-fg hover:bg-teal-400/20 border-transparent';
            case 'rejected': return 'bg-red-500/10 text-status-danger-fg hover:bg-red-500/20 border-transparent';
            default: return 'bg-slate-100 text-slate-800 border-transparent';
        }
    };

    const getStatusText = (status) => {
        switch (status) {
            case 'pending_customer_approval': return 'Menunggu Persetujuan Anda';
            case 'approved': return 'Disetujui';
            case 'rejected': return 'Ditolak';
            default: return status;
        }
    };

    return (
        <CustomerLayout>
            <Head title="Quotations" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {quotations.length === 0 ? (
                        <div className="p-10 text-center bg-surface rounded-lg border-2 border-line border-dashed">
                            <FileText className="w-12 h-12 text-ink-subtle mx-auto mb-4" />
                            <p className="text-ink-muted font-medium text-base">Belum ada riwayat Quotation.</p>
                        </div>
                    ) : (
                        <>
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                                <h3 className="text-2xl font-bold text-ink flex items-center shrink-0">
                                    <FileText className="w-6 h-6 inline-block mr-3 text-primary" />
                                    Daftar Quotation / Penawaran Harga
                                </h3>
                                <div className="flex flex-col xl:flex-row items-center gap-3 w-full xl:w-auto">
                                    <div className="flex bg-surface-sunken p-1 rounded-xl w-full sm:w-auto overflow-x-auto">
                                        {tabs.map(tab => (
                                            <button
                                                key={tab.id}
                                                onClick={() => setStatusFilter(tab.id)}
                                                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all shrink-0 ${
                                                    statusFilter === tab.id 
                                                        ? 'bg-surface text-primary shadow-sm' 
                                                        : 'text-ink-muted hover:text-ink-secondary'
                                                }`}
                                            >
                                                {tab.label}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                                        <div className="relative w-full sm:w-64">
                                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
                                            <Input
                                                type="search"
                                                placeholder="Cari Quotation..."
                                                className="pl-10 h-11 bg-surface rounded-xl border-line"
                                                value={searchQuery}
                                                onChange={(e) => setSearchQuery(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {filteredQuotations.length === 0 ? (
                                <div className="p-8 text-center bg-surface rounded-lg border border-line">
                                    <p className="text-ink-muted font-medium">Tidak ada quotation yang sesuai dengan pencarian Anda.</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {filteredQuotations.map((quote) => (
                                        <div key={quote.id} className="bg-surface rounded-lg border border-line shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden group">
                                            {/* Bagian Atas: Tipe Layanan & Badge */}
                                            <div className="px-5 pt-4 pb-3 border-b border-line bg-canvas flex items-start gap-3">
                                                <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                                    <FileText className="w-5 h-5" />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center justify-between gap-2 mb-1">
                                                        <p className="text-xs font-bold text-ink-muted uppercase tracking-wider whitespace-nowrap">TIPE LAYANAN</p>
                                                        <Badge className={`${getStatusColor(quote.status)} shadow-none font-medium shrink-0 whitespace-nowrap`}>
                                                            {getStatusText(quote.status)}
                                                        </Badge>
                                                    </div>
                                                    <p className="font-bold text-ink text-base leading-snug">
                                                        {quote.inquiry?.request_type || '-'}
                                                    </p>
                                                </div>
                                            </div>
                                            
                                            {/* Bagian Bawah: Total Penawaran & Footer */}
                                            <div className="px-5 pt-3 pb-4 flex flex-col">
                                                <div className="mb-3">
                                                    <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-0.5">Total Penawaran</p>
                                                    <p className="text-xl font-extrabold text-ink">
                                                        <span className="text-sm text-ink-muted font-medium mr-1">Rp</span>
                                                        {Number(quote.total_amount).toLocaleString('id-ID')}
                                                    </p>
                                                </div>
                                                
                                                <div className="pt-3 border-t border-line flex items-center justify-between mt-auto">
                                                    <div className="flex items-center gap-2 text-ink-muted text-xs font-medium">
                                                        <Clock className="w-4 h-4" />
                                                        {new Date(quote.created_at).toLocaleDateString('id-ID', {
                                                            day: 'numeric', month: 'short', year: 'numeric'
                                                        })}
                                                    </div>
                                                    <div className="flex gap-2">
                                                        <a href={route('quotations.print', quote.id)} target="_blank" rel="noopener noreferrer">
                                                            <Button variant="outline" size="sm" className="h-8 gap-2 rounded-lg text-ink-muted border-line hover:bg-surface-sunken">
                                                                <Printer className="w-3.5 h-3.5" /> Cetak
                                                            </Button>
                                                        </a>
                                                        <Link href={route('quotations.show', quote.id)}>
                                                            <Button variant="outline" size="sm" className="h-8 gap-2 rounded-lg text-primary border-primary/20 hover:bg-primary/10">
                                                                <Eye className="w-3.5 h-3.5" /> Detail
                                                            </Button>
                                                        </Link>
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