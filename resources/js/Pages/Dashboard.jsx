import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, Link } from '@inertiajs/react';
import { Card, CardContent } from '@/components/ui/card';
import { Activity, BookOpen, PenTool, Award, Receipt, Factory, Clock, Wrench, CheckCircle2, ShoppingCart, Truck, Wallet, FileText } from 'lucide-react';

export default function Dashboard({ auth, stats: statCounts }) {
    const role = auth.user.role;
    const isCustomer = role === 'customer';
    const isDpb = ['staff_dpb', 'ketua_dpb'].includes(role);
    const isPpc = ['staff_ppc', 'ketua_ppc'].includes(role);
    const isLogistik = ['staff_logistik', 'ketua_logistik'].includes(role);
    const isFinance = ['staff_finance', 'ketua_finance'].includes(role);

    const customerMenus = [
        {
            title: "Permintaan (Inquiries)",
            description: "Ajukan dan pantau status permintaan produk Anda.",
            icon: BookOpen,
            color: "text-blue-600",
            bg: "bg-blue-100",
            route: route('inquiries.index')
        },
        {
            title: "Penawaran (Quotations)",
            description: "Lihat dan tinjau penawaran yang diberikan untuk kebutuhan Anda.",
            icon: PenTool,
            color: "text-indigo-600",
            bg: "bg-indigo-100",
            route: route('quotations.index')
        },
        {
            title: "Order Pembelian (PO)",
            description: "Kelola pesanan dan dokumen pemesanan Anda.",
            icon: Award,
            color: "text-purple-600",
            bg: "bg-purple-100",
            route: route('purchase-orders.index')
        },
        {
            title: "Tagihan & Pembayaran",
            description: "Lihat tagihan dan pantau status pembayaran Anda.",
            icon: Receipt,
            color: "text-pink-600",
            bg: "bg-pink-100",
            route: route('customer.invoices.index')
        }
    ];

    const divisionConfig = {
        dpb: {
            menus: [
                {
                    title: "Inquiry",
                    description: "Kelola pengajuan dan kebutuhan layanan dari customer.",
                    icon: BookOpen,
                    color: "text-emerald-600",
                    bg: "bg-emerald-100",
                    route: route('dpb.inquiries.index')
                },
                {
                    title: "Quotation",
                    description: "Kelola penawaran dan estimasi layanan kepada customer.",
                    icon: PenTool,
                    color: "text-amber-600",
                    bg: "bg-amber-100",
                    route: route('dpb.quotations.index')
                },
                {
                    title: "Job Sheet",
                    description: "Kelola pelaksanaan dan progres pekerjaan layanan.",
                    icon: Activity,
                    color: "text-sky-600",
                    bg: "bg-sky-100",
                    route: route('dpb.job-sheets.index')
                }
            ],
            stats: [
                {
                    title: "Total Pengajuan",
                    value: statCounts?.total_inquiries ?? 0,
                    description: "Permintaan masuk bulan ini",
                    icon: BookOpen,
                    color: "text-blue-600",
                    bg: "bg-blue-100",
                },
                {
                    title: "Quotation Aktif",
                    value: statCounts?.active_quotations ?? 0,
                    description: "Penawaran menunggu persetujuan customer",
                    icon: PenTool,
                    color: "text-indigo-600",
                    bg: "bg-indigo-100",
                },
                {
                    title: "PO Menunggu Proses",
                    value: statCounts?.pending_pos ?? 0,
                    description: "PO yang belum dibuatkan Job Sheet",
                    icon: Award,
                    color: "text-purple-600",
                    bg: "bg-purple-100",
                },
                {
                    title: "Job Sheet Aktif",
                    value: statCounts?.active_job_sheets ?? 0,
                    description: "Pekerjaan yang sedang berjalan",
                    icon: Activity,
                    color: "text-pink-600",
                    bg: "bg-pink-100",
                }
            ]
        },
        ppc: {
            menus: [
                {
                    title: "Manajemen Produksi",
                    description: "Pantau dan perbarui status pengerjaan Job Sheet Inhouse pada papan Kanban.",
                    icon: Factory,
                    color: "text-blue-600",
                    bg: "bg-blue-100",
                    route: route('ppc.job-sheets.index')
                }
            ],
            stats: [
                {
                    title: "Antrean Masuk",
                    value: statCounts?.ppc_pending ?? 0,
                    description: "Job Sheet Inhouse menunggu produksi",
                    icon: Clock,
                    color: "text-amber-600",
                    bg: "bg-amber-100",
                },
                {
                    title: "Sedang Diproses",
                    value: statCounts?.ppc_in_progress ?? 0,
                    description: "Pekerjaan Inhouse sedang berjalan",
                    icon: Wrench,
                    color: "text-blue-600",
                    bg: "bg-blue-100",
                },
                {
                    title: "Produksi Selesai",
                    value: statCounts?.ppc_completed ?? 0,
                    description: "Job Sheet Inhouse telah rampung",
                    icon: CheckCircle2,
                    color: "text-emerald-600",
                    bg: "bg-emerald-100",
                }
            ]
        },
        logistik: {
            menus: [
                {
                    title: "Manajemen Vendor",
                    description: "Kelola penerbitan Outbound PO dan penerimaan barang dari vendor pihak ketiga.",
                    icon: ShoppingCart,
                    color: "text-indigo-600",
                    bg: "bg-indigo-100",
                    route: route('logistik.outbound-pos.index')
                },
                {
                    title: "Pengiriman (Delivery Order)",
                    description: "Terbitkan dan cetak Surat Jalan (DO) untuk pekerjaan yang telah selesai.",
                    icon: Truck,
                    color: "text-emerald-600",
                    bg: "bg-emerald-100",
                    route: route('logistik.delivery-orders.index')
                }
            ],
            stats: [
                {
                    title: "Antrean PO Vendor",
                    value: statCounts?.logistik_pending_vendor_pos ?? 0,
                    description: "Job Sheet Outhouse belum diterbitkan PO",
                    icon: ShoppingCart,
                    color: "text-amber-600",
                    bg: "bg-amber-100",
                },
                {
                    title: "Menunggu Vendor",
                    value: statCounts?.logistik_active_vendor_pos ?? 0,
                    description: "PO Vendor sedang dikerjakan",
                    icon: Clock,
                    color: "text-blue-600",
                    bg: "bg-blue-100",
                },
                {
                    title: "Siap Kirim (Antrean DO)",
                    value: statCounts?.logistik_ready_for_do ?? 0,
                    description: "Produksi selesai menunggu Surat Jalan",
                    icon: Truck,
                    color: "text-purple-600",
                    bg: "bg-purple-100",
                },
                {
                    title: "DO Terbit",
                    value: statCounts?.logistik_completed_dos ?? 0,
                    description: "Total Surat Jalan diterbitkan",
                    icon: CheckCircle2,
                    color: "text-emerald-600",
                    bg: "bg-emerald-100",
                }
            ]
        },
        finance: {
            menus: [
                {
                    title: "Invoice",
                    description: "Terbitkan tagihan untuk pesanan yang telah dikirim kepada customer.",
                    icon: FileText,
                    color: "text-blue-600",
                    bg: "bg-blue-100",
                    route: route('finance.invoices.index')
                },
                {
                    title: "Kuitansi",
                    description: "Verifikasi pembayaran customer dan terbitkan kuitansi resmi.",
                    icon: Receipt,
                    color: "text-emerald-600",
                    bg: "bg-emerald-100",
                    route: route('finance.receipts.index')
                },
                {
                    title: "Pembayaran Vendor",
                    description: "Kelola pelunasan tagihan PO vendor yang telah selesai.",
                    icon: Wallet,
                    color: "text-purple-600",
                    bg: "bg-purple-100",
                    route: route('finance.vendor-payments.index')
                }
            ],
            stats: [
                {
                    title: "Antrean Invoice",
                    value: statCounts?.finance_pending_invoices ?? 0,
                    description: "DO terbit yang belum dibuatkan Invoice",
                    icon: FileText,
                    color: "text-amber-600",
                    bg: "bg-amber-100",
                },
                {
                    title: "Verifikasi Pembayaran",
                    value: statCounts?.finance_pending_verification ?? 0,
                    description: "Menunggu pengecekan bukti bayar",
                    icon: Clock,
                    color: "text-blue-600",
                    bg: "bg-blue-100",
                },
                {
                    title: "Invoice Belum Lunas",
                    value: statCounts?.finance_unpaid_invoices ?? 0,
                    description: "Total tagihan customer belum lunas",
                    icon: Receipt,
                    color: "text-pink-600",
                    bg: "bg-pink-100",
                },
                {
                    title: "Tagihan Vendor",
                    value: statCounts?.finance_unpaid_vendors ?? 0,
                    description: "PO Vendor selesai yang belum dibayar",
                    icon: Wallet,
                    color: "text-purple-600",
                    bg: "bg-purple-100",
                }
            ]
        }
    };

    const activeDivision = isDpb
        ? divisionConfig.dpb
        : isPpc
            ? divisionConfig.ppc
            : isLogistik
                ? divisionConfig.logistik
                : isFinance
                    ? divisionConfig.finance
                    : divisionConfig.dpb;

    const activeMenus = activeDivision.menus;
    const stats = activeDivision.stats;

    const Layout = isCustomer ? CustomerLayout : AuthenticatedLayout;

    return (
        <Layout
            header={<h2 className="font-semibold text-xl text-slate-800 leading-tight">Beranda</h2>}
        >
            <Head title="Dashboard" />

            <div className="py-8">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-8">
                    
                    {isCustomer ? (
                        <>
                            <div className="mb-6">
                                <h3 className="text-lg font-medium text-slate-900">Selamat Datang di Beranda</h3>
                                <p className="text-sm text-slate-500">Kelola kebutuhan layanan Anda, mulai dari permintaan, penawaran, hingga proses pemesanan dan pembayaran.</p>
                            </div>
                            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                                {customerMenus.map((menu, index) => {
                                    const Icon = menu.icon;
                                    return (
                                        <Link key={index} href={menu.route} className="block group h-full">
                                            <Card className="border-none shadow-sm h-full transition-all duration-200 group-hover:shadow-md group-hover:-translate-y-1">
                                                <CardContent className="p-6 h-full flex flex-col items-center text-center justify-center space-y-4">
                                                    <div className={`flex h-16 w-16 items-center justify-center rounded-2xl ${menu.bg} ${menu.color} transition-transform group-hover:scale-110`}>
                                                        <Icon className="h-8 w-8" />
                                                    </div>
                                                    <div>
                                                        <h3 className="text-lg font-bold text-slate-900 mb-2">{menu.title}</h3>
                                                        <p className="text-sm text-slate-500">{menu.description}</p>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        </Link>
                                    );
                                })}
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="mb-10">
                                <div className="mb-6">
                                    <h3 className="text-lg font-medium text-slate-900">Menu Utama</h3>
                                    <p className="text-sm text-slate-500">Kelola dan pantau seluruh proses layanan sesuai divisi Anda secara terintegrasi.</p>
                                </div>
                                <div className={`grid grid-cols-1 gap-6 sm:grid-cols-2 ${activeMenus.length >= 3 ? 'lg:grid-cols-3' : activeMenus.length === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-1 max-w-md'}`}>
                                    {activeMenus.map((menu, index) => {
                                        const Icon = menu.icon;
                                        return (
                                            <Link key={index} href={menu.route} className="block group h-full">
                                                <Card className="border-none shadow-sm h-full transition-all duration-200 group-hover:shadow-md group-hover:-translate-y-1">
                                                    <CardContent className="p-6 h-full flex flex-col items-center text-center justify-center space-y-4">
                                                        <div className={`flex h-16 w-16 items-center justify-center rounded-2xl ${menu.bg} ${menu.color} transition-transform group-hover:scale-110`}>
                                                            <Icon className="h-8 w-8" />
                                                        </div>
                                                        <div>
                                                            <h3 className="text-lg font-bold text-slate-900 mb-2">{menu.title}</h3>
                                                            <p className="text-sm text-slate-500">{menu.description}</p>
                                                        </div>
                                                    </CardContent>
                                                </Card>
                                            </Link>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Stats Grid */}
                            <div className={`grid grid-cols-1 gap-6 sm:grid-cols-2 ${stats.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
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
                        </>
                    )}
                </div>
            </div>
        </Layout>
    );
}
