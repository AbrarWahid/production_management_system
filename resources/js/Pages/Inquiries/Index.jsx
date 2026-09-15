import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { PlusCircle, Search, Clock, FileText, CheckCircle2, Pencil } from 'lucide-react';
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";

import { useState } from 'react';

export default function Index({ inquiries }) {
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const tabs = [
        { id: 'all', label: 'Semua' },
        { id: 'pending', label: 'Proses' },
        { id: 'inhouse', label: 'Inhouse' },
        { id: 'outhouse', label: 'Outhouse' },
        { id: 'selesai', label: 'Selesai' },
    ];

    const filteredInquiries = inquiries.filter(inquiry => {
        let matchesSearch = true;
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            matchesSearch = (inquiry.document_number || '').toLowerCase().includes(q) ||
                            (inquiry.request_type || '').toLowerCase().includes(q);
        }
                              
        let matchesStatus = true;
        if (statusFilter === 'pending') matchesStatus = inquiry.feasibility_status === 'pending';
        if (statusFilter === 'inhouse') matchesStatus = inquiry.feasibility_status === 'feasible_inhouse';
        if (statusFilter === 'outhouse') matchesStatus = inquiry.feasibility_status === 'feasible_outhouse';
        if (statusFilter === 'selesai') matchesStatus = ['completed', 'selesai'].includes(inquiry.feasibility_status);
        
        return matchesSearch && matchesStatus;
    });
    const getStatusColor = (status) => {
        switch (status) {
            case 'pending': return 'bg-orange-400/10 text-orange-500 hover:bg-orange-400/20 border-transparent';
            case 'feasible_inhouse': return 'bg-teal-400/10 text-teal-500 hover:bg-teal-400/20 border-transparent';
            case 'feasible_outhouse': return 'bg-purple-400/10 text-purple-500 hover:bg-purple-400/20 border-transparent';
            case 'rejected': return 'bg-red-500/10 text-red-500 hover:bg-red-500/20 border-transparent';
            case 'completed': 
            case 'selesai': 
                return 'bg-green-400/10 text-green-600 hover:bg-green-400/20 border-transparent';
            default: return 'bg-slate-100 text-slate-800 border-transparent';
        }
    };

    const getStatusText = (status) => {
        switch (status) {
            case 'pending': return 'Pending Approval';
            case 'feasible_inhouse': return 'Approved (Inhouse)';
            case 'feasible_outhouse': return 'Approved (Outhouse)';
            case 'rejected': return 'Rejected';
            case 'completed':
            case 'selesai':
                return 'Selesai';
            default: return status;
        }
    };

    const hasActiveInquiry = inquiries.some(inq => inq.feasibility_status === 'pending');

    return (
        <CustomerLayout>
            <Head title="Inquiries" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    
                    {inquiries.length === 0 ? (
                        <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                            <FileText className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                            <p className="text-slate-500 font-medium text-base mb-6">Belum ada riwayat Inquiry / RFQ.</p>
                            <Link href={route('inquiries.create')}>
                                <Button className="h-11 px-6 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground shadow-md hover:shadow-lg transition-all gap-2 font-semibold mx-auto">
                                    <PlusCircle className="w-4 h-4" />
                                    Buat Inquiry Baru
                                </Button>
                            </Link>
                        </div>
                    ) : (
                        <>
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                                <h3 className="text-2xl font-bold text-slate-800 flex items-center shrink-0">
                                    <FileText className="w-6 h-6 inline-block mr-3 text-primary" />
                                    Daftar Pengajuan
                                </h3>
                                <div className="flex flex-col xl:flex-row items-center gap-3 w-full xl:w-auto">
                                    <div className="flex bg-slate-100 p-1 rounded-xl w-full sm:w-auto overflow-x-auto">
                                        {tabs.map(tab => (
                                            <button
                                                key={tab.id}
                                                onClick={() => setStatusFilter(tab.id)}
                                                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all shrink-0 ${
                                                    statusFilter === tab.id 
                                                        ? 'bg-white text-primary shadow-sm' 
                                                        : 'text-slate-500 hover:text-slate-700'
                                                }`}
                                            >
                                                {tab.label}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                                        <div className="relative w-full sm:w-64">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                        <Input
                                            type="search"
                                            placeholder="Cari No. RFQ..."
                                            className="pl-10 h-11 bg-white rounded-xl border-slate-200"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                        />
                                    </div>
                                    <Link href={route('inquiries.create')} className="shrink-0">
                                        <Button className="h-11 px-5 gap-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground shadow-md transition-all font-semibold">
                                            <PlusCircle className="w-4 h-4" />
                                            Ajukan Layanan
                                        </Button>
                                    </Link>
                                    </div>
                                </div>
                            </div>

                            {filteredInquiries.length === 0 ? (
                                <div className="p-8 text-center bg-white rounded-2xl border border-slate-200">
                                    <p className="text-slate-500 font-medium">Tidak ada inquiry yang sesuai dengan filter/pencarian Anda.</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {filteredInquiries.map((inquiry) => (
                                    <div key={inquiry.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden group">
                                        <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex justify-between items-start gap-4">
                                            <div className="flex gap-3">
                                                <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                                    <FileText className="w-5 h-5" />
                                                </div>
                                                <div>
                                                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-0.5">NO. RFQ</p>
                                                    {inquiry.document_number ? (
                                                        <p className="font-bold text-slate-900 text-base">{inquiry.document_number}</p>
                                                    ) : (
                                                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-500 uppercase tracking-wider">Menunggu Draft</span>
                                                    )}
                                                </div>
                                            </div>
                                            <Badge className={`${getStatusColor(inquiry.feasibility_status)} shadow-none font-medium`}>
                                                {getStatusText(inquiry.feasibility_status)}
                                            </Badge>
                                        </div>
                                        <div className="p-5 space-y-4">
                                            <div>
                                                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Layanan</p>
                                                <p className="font-medium text-slate-800">{inquiry.request_type}</p>
                                            </div>
                                            
                                            <div>
                                                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Kebutuhan</p>
                                                <p className="text-sm text-slate-600 line-clamp-2">{inquiry.description || '-'}</p>
                                            </div>
                                            
                                            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                                                <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
                                                    <Clock className="w-4 h-4" />
                                                    {new Date(inquiry.created_at).toLocaleDateString('id-ID', {
                                                        day: 'numeric', month: 'short', year: 'numeric'
                                                    })}
                                                </div>
                                                {inquiry.feasibility_status === 'pending' && (
                                                    <Link href={route('inquiries.edit', inquiry.id)}>
                                                        <Button variant="outline" size="sm" className="h-8 gap-2 rounded-lg text-primary border-primary/20 hover:bg-primary/10">
                                                            <Pencil className="w-3.5 h-3.5" /> Edit
                                                        </Button>
                                                    </Link>
                                                )}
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
