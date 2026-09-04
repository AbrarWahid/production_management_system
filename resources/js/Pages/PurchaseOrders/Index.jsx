import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head } from '@inertiajs/react';
import { FileText, Search } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";

export default function Index({ purchaseOrders }) {
    return (
        <AuthenticatedLayout
            header={
                <h2 className="font-semibold text-xl text-slate-800 leading-tight">List Purchase Orders</h2>
            }
        >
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
                            <div className="flex items-center justify-between">
                                <div className="relative w-64">
                                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                                    <Input
                                        type="search"
                                        placeholder="Cari Nomor PO..."
                                        className="pl-9 bg-white"
                                    />
                                </div>
                            </div>

                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                                <div className="overflow-x-auto">
                                    <Table className="w-full caption-bottom text-sm min-w-3xl">
                                        <TableHeader className="bg-slate-50/50">
                                            <TableRow>
                                                <TableHead className="font-semibold text-slate-600">Nomor PO</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Terkait Proyek</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Total Nilai Kontrak</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Tanggal Terbit</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {purchaseOrders.map((po) => (
                                                <TableRow key={po.id}>
                                                    <TableCell className="font-bold text-primary">
                                                        {po.po_number}
                                                    </TableCell>
                                                    <TableCell className="font-medium text-slate-900">
                                                        {po.quotation?.inquiry?.request_type}
                                                    </TableCell>
                                                    <TableCell className="font-semibold text-slate-900">
                                                        Rp {Number(po.quotation?.total_amount).toLocaleString('id-ID')}
                                                    </TableCell>
                                                    <TableCell className="text-slate-500 h-[60px]">
                                                        {new Date(po.issued_date).toLocaleDateString('id-ID')}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
