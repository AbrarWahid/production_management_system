import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { FileText } from 'lucide-react';

export default function Index({ requests }) {
    const getTypeBadge = (type) => {
        const types = {
            tool_production: { label: 'Pembuatan Alat', color: 'bg-blue-100 text-blue-800' },
            teaching_aid: { label: 'Teaching Aid', color: 'bg-indigo-100 text-indigo-800' },
            training: { label: 'Pelatihan', color: 'bg-purple-100 text-purple-800' },
            certification: { label: 'Sertifikasi', color: 'bg-pink-100 text-pink-800' },
        };
        const config = types[type] || { label: type, color: 'bg-gray-100 text-gray-800' };
        return <Badge variant="outline" className={config.color}>{config.label}</Badge>;
    };

    const getStatusBadge = (status) => {
        const statuses = {
            pending: { label: 'Menunggu', color: 'bg-yellow-100 text-yellow-800 hover:bg-yellow-100' },
            approved: { label: 'Disetujui', color: 'bg-blue-100 text-blue-800 hover:bg-blue-100' },
            in_progress: { label: 'Diproses', color: 'bg-purple-100 text-purple-800 hover:bg-purple-100' },
            completed: { label: 'Selesai', color: 'bg-green-100 text-green-800 hover:bg-green-100' },
            rejected: { label: 'Ditolak', color: 'bg-red-100 text-red-800 hover:bg-red-100' },
        };
        const config = statuses[status] || { label: status, color: 'bg-gray-100 text-gray-800' };
        return <Badge className={`border-none ${config.color}`}>{config.label}</Badge>;
    };

    return (
        <AuthenticatedLayout
            header={<h2 className="font-semibold text-xl text-gray-800 leading-tight">Daftar Permintaan</h2>}
        >
            <Head title="Permintaan" />

            <div className="py-4">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    <Card className="border-none shadow-sm">
                        <CardHeader>
                            <CardTitle>Riwayat Permintaan Anda</CardTitle>
                            <CardDescription>Lihat dan pantau status semua permintaan yang telah Anda ajukan.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            {requests.length === 0 ? (
                                <div className="p-10 text-center bg-white rounded-2xl border-2 border-slate-200 border-dashed">
                                    <FileText className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                    <p className="text-slate-500 font-medium text-base">Belum ada riwayat Permintaan.</p>
                                </div>
                            ) : (
                                <div className="rounded-md border">
                                    <Table className="w-full caption-bottom text-sm min-w-3xl">
                                        <TableHeader className="bg-slate-50/50">
                                            <TableRow>
                                                <TableHead className="font-semibold text-slate-600">Judul</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Tipe</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Status</TableHead>
                                                <TableHead className="font-semibold text-slate-600">Tanggal</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {requests.map((req) => (
                                                <TableRow key={req.id}>
                                                    <TableCell className="font-bold text-primary">{req.title}</TableCell>
                                                    <TableCell>{getTypeBadge(req.type)}</TableCell>
                                                    <TableCell>{getStatusBadge(req.status)}</TableCell>
                                                    <TableCell className="text-slate-500 h-[60px] flex items-center">{new Date(req.created_at).toLocaleDateString('id-ID')}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
