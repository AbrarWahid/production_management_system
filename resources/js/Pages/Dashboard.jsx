import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link } from '@inertiajs/react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Activity, BookOpen, PenTool, Award, ArrowRight } from 'lucide-react';

export default function Dashboard({ auth }) {
    const stats = [
        {
            title: "Produksi Alat",
            value: "12",
            description: "Permintaan aktif",
            icon: PenTool,
            color: "text-blue-600",
            bg: "bg-blue-100",
        },
        {
            title: "Teaching Aid",
            value: "8",
            description: "Standar dalam proses",
            icon: BookOpen,
            color: "text-indigo-600",
            bg: "bg-indigo-100",
        },
        {
            title: "Pelatihan",
            value: "24",
            description: "Peserta terdaftar",
            icon: Activity,
            color: "text-purple-600",
            bg: "bg-purple-100",
        },
        {
            title: "Sertifikasi",
            value: "5",
            description: "Menunggu jadwal",
            icon: Award,
            color: "text-pink-600",
            bg: "bg-pink-100",
        }
    ];

    return (
        <AuthenticatedLayout
            header={<h2 className="font-semibold text-xl text-slate-800 leading-tight">Beranda</h2>}
        >
            <Head title="Dashboard" />

            <div className="py-4">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    {/* Stats Grid */}
                    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                        {stats.map((stat, index) => {
                            const Icon = stat.icon;
                            return (
                                <Card key={index} className="border-none shadow-sm h-full">
                                    <CardContent className="p-6 h-full flex flex-col justify-between">
                                        <div className="flex items-center justify-between">
                                            <div className="space-y-1">
                                                <p className="text-sm font-medium text-slate-500">{stat.title}</p>
                                                <p className="text-3xl font-bold text-slate-900">{stat.value}</p>
                                            </div>
                                            <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${stat.bg} ${stat.color}`}>
                                                <Icon className="h-6 w-6" />
                                            </div>
                                        </div>
                                        <div className="mt-4 flex items-center text-sm text-slate-500">
                                            <span>{stat.description}</span>
                                        </div>
                                    </CardContent>
                                </Card>
                            );
                        })}
                    </div>

                    {/* Quick Access Area */}
                    <div className="grid grid-cols-1 gap-6">
                        <Card className="border-none shadow-sm">
                            <CardHeader>
                                <CardTitle>Aktivitas Terakhir</CardTitle>
                                <CardDescription>Pembaruan terbaru dari permintaan Anda.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="space-y-4">
                                    <div className="flex items-center gap-4 text-sm">
                                        <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                                        <p className="flex-1 text-slate-700">Permintaan <span className="font-semibold">Pembuatan Alat CNC</span> telah disetujui.</p>
                                        <span className="text-slate-400">2 jam lalu</span>
                                    </div>
                                    <div className="flex items-center gap-4 text-sm">
                                        <div className="w-2 h-2 rounded-full bg-yellow-500"></div>
                                        <p className="flex-1 text-slate-700">Sertifikasi <span className="font-semibold">K3 Umum</span> sedang diverifikasi.</p>
                                        <span className="text-slate-400">1 hari lalu</span>
                                    </div>
                                    <div className="flex items-center gap-4 text-sm">
                                        <div className="w-2 h-2 rounded-full bg-green-500"></div>
                                        <p className="flex-1 text-slate-700">Pelatihan <span className="font-semibold">Leadership</span> telah selesai.</p>
                                        <span className="text-slate-400">3 hari lalu</span>
                                    </div>
                                </div>
                                <Link href={route('requests.index')} className="mt-6 flex items-center text-sm text-primary font-medium hover:underline">
                                    Lihat semua permintaan <ArrowRight className="w-4 h-4 ml-1" />
                                </Link>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
