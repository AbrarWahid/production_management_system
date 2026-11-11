import ApplicationLogo from '@/Components/ApplicationLogo';
import { Link, usePage, router } from '@inertiajs/react';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { 
    LayoutDashboard, 
    History, 
    LogOut, 
    Menu, 
    X, 
    User,
    Wrench,
    BookOpen,
    GraduationCap,
    Award,
    PenTool,
    ShoppingCart,
    Truck,
    ChevronDown,
    ChevronRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function AuthenticatedLayout({ header, children }) {
    const user = usePage().props.auth.user;
    const { flash } = usePage().props;
    const [sidebarOpen, setSidebarOpen] = useState(false);
    
    const handleToggleMenu = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsMenuOpen(prev => !prev);
    };

    // Initialize menu to be open if they are on any related route
    const [isMenuOpen, setIsMenuOpen] = useState(
        route().current('dashboard') || 
        route().current('inquiries.*') || 
        route().current('quotations.*') || 
        route().current('purchase-orders.*') || 
        route().current('customer.invoices.*') ||
        route().current('dpb.*') ||
        route().current('ppc.*') ||
        route().current('logistik.*') ||
        route().current('finance.*')
    );

    useEffect(() => {
        if (flash?.status) {
            toast.success(flash.status);
        }
        if (flash?.error) {
            toast.error(flash.error);
        }
    }, [flash]);

    const handleLogout = (e) => {
        e.preventDefault();
        router.post(route('logout'));
    };

    const roleLabels = {
        staff_dpb: 'Staff DPB',
        ketua_dpb: 'Ketua DPB',
        staff_ppc: 'Staff PPC',
        ketua_ppc: 'Ketua PPC',
        staff_logistik: 'Staff Logistik',
        ketua_logistik: 'Ketua Logistik',
        staff_finance: 'Staff Finance',
        ketua_finance: 'Ketua Finance',
        customer: 'Customer',
    };

    const formattedRole = roleLabels[user.role] || (user.role || '').replace(/_/g, ' ');

    const getMobilePageTitle = () => {
        if (route().current('dashboard')) return 'Dashboard';
        if (route().current('dpb.inquiries.*')) return 'Kajian Kelayakan';
        if (route().current('dpb.quotations.*')) return 'Penawaran Harga';
        if (route().current('dpb.job-sheets.*')) return 'Registrasi Job Sheet (SPK)';
        if (route().current('ppc.job-sheets.*')) return 'Eksekusi Job Sheet';
        if (route().current('logistik.outbound-pos.*')) return 'Pengadaan Vendor';
        if (route().current('logistik.delivery-orders.*')) return 'Surat Jalan (DO)';
        if (route().current('finance.invoices.*')) return 'Invoice';
        if (route().current('finance.receipts.*')) return 'Kuitansi';
        if (route().current('finance.vendor-payments.*')) return 'Pembayaran Vendor';
        if (route().current('inquiries.*')) return 'Pengajuan (RFQ)';
        if (route().current('quotations.*')) return 'Penawaran Harga';
        if (route().current('purchase-orders.*')) return 'Purchase Order';
        if (route().current('customer.invoices.*')) return 'Tagihan (Invoice)';
        if (route().current('profile.*')) return 'Profil Pengguna';
        return 'Dashboard';
    };

    const NavItem = ({ href, active, icon: Icon, children }) => {
        const isActive = active;
        return (
            <Link
                href={href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-md transition-all text-sm font-medium ${
                    isActive 
                    ? 'bg-primary text-primary-foreground shadow-sm' 
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
                onClick={() => setSidebarOpen(false)}
            >
                <Icon className={`w-5 h-5 ${isActive ? 'text-primary-foreground' : 'text-slate-500'}`} />
                {children}
            </Link>
        );
    };

    return (
        <div className="flex h-screen overflow-hidden bg-slate-50/50">
            {/* Mobile Sidebar Overlay */}
            {sidebarOpen && (
                <div 
                    className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden transition-opacity"
                    onClick={() => setSidebarOpen(false)}
                />
            )}

            {/* Sidebar */}
            <aside 
                className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 transform transition-transform duration-300 lg:translate-x-0 lg:static lg:flex lg:flex-col ${
                    sidebarOpen ? 'translate-x-0' : '-translate-x-full'
                }`}
            >
                {/* Sidebar Header */}
                <div className="flex h-16 shrink-0 items-center justify-between px-6 border-b border-slate-100">
                    <Link href="/" className="flex items-center gap-2">
                        <img src="/images/logo-polman-teks.webp" alt="Logo Polman" className="h-6 w-auto object-contain" />
                        <img src="/images/logo-blu-speed.png" alt="Logo BLU Speed" className="h-7 w-auto object-contain" />
                    </Link>
                    <button 
                        className="lg:hidden text-slate-500 hover:text-slate-700"
                        onClick={() => setSidebarOpen(false)}
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Sidebar Navigation */}
                <div className="flex-1 overflow-y-auto py-6 px-4">
                    <div className="space-y-6">
                        {/* Role-based navigation */}
                        {user.role === 'customer' && (
                            <div className="space-y-1">
                                <p className="px-3 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-4">
                                    Menu Customer
                                </p>
                                
                                <div className="space-y-1">
                                    <div className={`flex items-center justify-between rounded-md transition-all group ${isMenuOpen ? 'bg-slate-100' : 'hover:bg-slate-100'}`}>
                                        <Link 
                                            href={route('dashboard')} 
                                            className={`flex-1 flex items-center gap-3 px-3 py-2.5 text-sm font-medium ${route().current('dashboard') ? 'text-primary' : 'text-slate-600 group-hover:text-slate-900'}`}
                                            onClick={() => setSidebarOpen(false)}
                                        >
                                            <LayoutDashboard className={`w-5 h-5 ${route().current('dashboard') ? 'text-primary' : 'text-slate-500 group-hover:text-slate-700'}`} />
                                            Dashboard
                                        </Link>
                                        <button 
                                            onClick={handleToggleMenu}
                                            className="p-2.5 text-slate-400 hover:text-slate-600 rounded-r-md flex items-center justify-center cursor-pointer"
                                        >
                                            {isMenuOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                        </button>
                                    </div>
                                    
                                    <div className={`grid transition-all duration-300 ease-in-out ${isMenuOpen ? 'grid-rows-[1fr] opacity-100 mt-1' : 'grid-rows-[0fr] opacity-0 mt-0'}`}>
                                        <div className="overflow-hidden">
                                            <div className="pl-4 ml-4 space-y-1 border-l-2 border-slate-100 py-1">
                                            <NavItem 
                                                href={route('inquiries.index')} 
                                                active={route().current('inquiries.*')} 
                                                icon={PenTool}
                                            >
                                                Inquiries
                                            </NavItem>
                                            <NavItem 
                                                href={route('quotations.index')} 
                                                active={route().current('quotations.*')} 
                                                icon={BookOpen}
                                            >
                                                Quotations
                                            </NavItem>
                                            <NavItem 
                                                href={route('purchase-orders.index')} 
                                                active={route().current('purchase-orders.*')} 
                                                icon={Award}
                                            >
                                                Purchase Orders
                                            </NavItem>
                                            <NavItem 
                                                href={route('customer.invoices.index')} 
                                                active={route().current('customer.invoices.*')} 
                                                icon={History}
                                            >
                                                Invoices
                                            </NavItem>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {['staff_dpb', 'ketua_dpb'].includes(user.role) && (
                            <div className="space-y-1">
                                <p className="px-3 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-4">
                                    DPB
                                </p>
                                
                                <div className="space-y-1">
                                    <div className={`flex items-center justify-between rounded-md transition-all group ${isMenuOpen ? 'bg-slate-100' : 'hover:bg-slate-100'}`}>
                                        <Link 
                                            href={route('dashboard')} 
                                            className={`flex-1 flex items-center gap-3 px-3 py-2.5 text-sm font-medium ${route().current('dashboard') ? 'text-primary' : 'text-slate-600 group-hover:text-slate-900'}`}
                                            onClick={() => setSidebarOpen(false)}
                                        >
                                            <LayoutDashboard className={`w-5 h-5 ${route().current('dashboard') ? 'text-primary' : 'text-slate-500 group-hover:text-slate-700'}`} />
                                            Dashboard
                                        </Link>
                                        <button 
                                            onClick={handleToggleMenu}
                                            className="p-2.5 text-slate-400 hover:text-slate-600 rounded-r-md flex items-center justify-center cursor-pointer"
                                        >
                                            {isMenuOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                        </button>
                                    </div>
                                    
                                    <div className={`grid transition-all duration-300 ease-in-out ${isMenuOpen ? 'grid-rows-[1fr] opacity-100 mt-1' : 'grid-rows-[0fr] opacity-0 mt-0'}`}>
                                        <div className="overflow-hidden">
                                            <div className="pl-4 ml-4 space-y-1 border-l-2 border-slate-100 py-1">
                                            <NavItem 
                                                href={route('dpb.inquiries.index')} 
                                                active={route().current('dpb.inquiries.*')} 
                                                icon={History}
                                            >
                                                Inquiry
                                            </NavItem>
                                            <NavItem 
                                                href={route('dpb.quotations.index')} 
                                                active={route().current('dpb.quotations.*')} 
                                                icon={PenTool}
                                            >
                                                Quotation
                                            </NavItem>
                                            <NavItem 
                                                href={route('dpb.job-sheets.index')} 
                                                active={route().current('dpb.job-sheets.*')} 
                                                icon={LayoutDashboard}
                                            >
                                                Job Sheet
                                            </NavItem>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {['staff_ppc', 'ketua_ppc'].includes(user.role) && (
                            <div className="space-y-1">
                                <p className="px-3 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-4">
                                    Menu Divisi Produksi (PPC)
                                </p>
                                
                                <div className="space-y-1">
                                    <div className={`flex items-center justify-between rounded-md transition-all group ${isMenuOpen ? 'bg-slate-100' : 'hover:bg-slate-100'}`}>
                                        <Link 
                                            href={route('dashboard')} 
                                            className={`flex-1 flex items-center gap-3 px-3 py-2.5 text-sm font-medium ${route().current('dashboard') ? 'text-primary' : 'text-slate-600 group-hover:text-slate-900'}`}
                                            onClick={() => setSidebarOpen(false)}
                                        >
                                            <LayoutDashboard className={`w-5 h-5 ${route().current('dashboard') ? 'text-primary' : 'text-slate-500 group-hover:text-slate-700'}`} />
                                            Dashboard
                                        </Link>
                                        <button 
                                            onClick={handleToggleMenu}
                                            className="p-2.5 text-slate-400 hover:text-slate-600 rounded-r-md flex items-center justify-center cursor-pointer"
                                        >
                                            {isMenuOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                        </button>
                                    </div>
                                    
                                    
                                    <div className={`grid transition-all duration-300 ease-in-out ${isMenuOpen ? 'grid-rows-[1fr] opacity-100 mt-1' : 'grid-rows-[0fr] opacity-0 mt-0'}`}>
                                        <div className="overflow-hidden">
                                            <div className="pl-4 ml-4 space-y-1 border-l-2 border-slate-100 py-1">
                                            <NavItem 
                                                href={route('ppc.job-sheets.index')} 
                                                active={route().current('ppc.job-sheets.*')} 
                                                icon={LayoutDashboard}
                                            >
                                                Manajemen Produksi
                                            </NavItem>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {['staff_logistik', 'ketua_logistik'].includes(user.role) && (
                            <div className="space-y-1">
                                <p className="px-3 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-4">
                                    Logistik
                                </p>
                                
                                <div className="space-y-1">
                                    <div className={`flex items-center justify-between rounded-md transition-all group ${isMenuOpen ? 'bg-slate-100' : 'hover:bg-slate-100'}`}>
                                        <Link 
                                            href={route('dashboard')} 
                                            className={`flex-1 flex items-center gap-3 px-3 py-2.5 text-sm font-medium ${route().current('dashboard') ? 'text-primary' : 'text-slate-600 group-hover:text-slate-900'}`}
                                            onClick={() => setSidebarOpen(false)}
                                        >
                                            <LayoutDashboard className={`w-5 h-5 ${route().current('dashboard') ? 'text-primary' : 'text-slate-500 group-hover:text-slate-700'}`} />
                                            Dashboard
                                        </Link>
                                        <button 
                                            onClick={handleToggleMenu}
                                            className="p-2.5 text-slate-400 hover:text-slate-600 rounded-r-md flex items-center justify-center cursor-pointer"
                                        >
                                            {isMenuOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                        </button>
                                    </div>
                                    
                                    <div className={`grid transition-all duration-300 ease-in-out ${isMenuOpen ? 'grid-rows-[1fr] opacity-100 mt-1' : 'grid-rows-[0fr] opacity-0 mt-0'}`}>
                                        <div className="overflow-hidden">
                                            <div className="pl-4 ml-4 space-y-1 border-l-2 border-slate-100 py-1">
                                            <NavItem 
                                                href={route('logistik.outbound-pos.index')} 
                                                active={route().current('logistik.outbound-pos.*')} 
                                                icon={ShoppingCart}
                                            >
                                                Manajemen Vendor
                                            </NavItem>
                                            <NavItem 
                                                href={route('logistik.delivery-orders.index')} 
                                                active={route().current('logistik.delivery-orders.*')} 
                                                icon={Truck}
                                            >
                                                Pengiriman (DO)
                                            </NavItem>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {['staff_finance', 'ketua_finance'].includes(user.role) && (
                            <div className="space-y-1">
                                <p className="px-3 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-4">
                                    Finance
                                </p>
                                
                                <div className="space-y-1">
                                    <div className={`flex items-center justify-between rounded-md transition-all group ${isMenuOpen ? 'bg-slate-100' : 'hover:bg-slate-100'}`}>
                                        <Link 
                                            href={route('dashboard')} 
                                            className={`flex-1 flex items-center gap-3 px-3 py-2.5 text-sm font-medium ${route().current('dashboard') ? 'text-primary' : 'text-slate-600 group-hover:text-slate-900'}`}
                                            onClick={() => setSidebarOpen(false)}
                                        >
                                            <LayoutDashboard className={`w-5 h-5 ${route().current('dashboard') ? 'text-primary' : 'text-slate-500 group-hover:text-slate-700'}`} />
                                            Dashboard
                                        </Link>
                                        <button 
                                            onClick={handleToggleMenu}
                                            className="p-2.5 text-slate-400 hover:text-slate-600 rounded-r-md flex items-center justify-center cursor-pointer"
                                        >
                                            {isMenuOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                        </button>
                                    </div>
                                    
                                    <div className={`grid transition-all duration-300 ease-in-out ${isMenuOpen ? 'grid-rows-[1fr] opacity-100 mt-1' : 'grid-rows-[0fr] opacity-0 mt-0'}`}>
                                        <div className="overflow-hidden">
                                            <div className="pl-4 ml-4 space-y-1 border-l-2 border-slate-100 py-1">
                                            <NavItem 
                                                href={route('finance.invoices.index')} 
                                                active={route().current('finance.invoices.*')} 
                                                icon={Award}
                                            >
                                                Invoice
                                            </NavItem>
                                            <NavItem 
                                                href={route('finance.receipts.index')} 
                                                active={route().current('finance.receipts.*')} 
                                                icon={History}
                                            >
                                                Kuitansi
                                            </NavItem>
                                            <NavItem 
                                                href={route('finance.vendor-payments.index')} 
                                                active={route().current('finance.vendor-payments.*')} 
                                                icon={Truck}
                                            >
                                                Pembayaran Vendor
                                            </NavItem>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                    </div>
                </div>
                {/* Sidebar Footer (Profile & Logout) */}
                <div className="shrink-0 border-t border-slate-200 p-4">
                    <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-100">
                        <div className="flex items-center gap-3 overflow-hidden">
                            <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold shrink-0">
                                {user.name.charAt(0).toUpperCase()}
                            </div>
                            <div className="flex flex-col min-w-0">
                                <span className="text-sm font-semibold text-slate-900 truncate">{user.name}</span>
                                <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-bold text-primary tracking-wide">{formattedRole}</span>
                                </div>
                            </div>
                        </div>
                        <button 
                            onClick={handleLogout}
                            className="p-2 text-slate-400 hover:text-destructive transition-colors shrink-0 ml-2"
                            title="Log Out"
                        >
                            <LogOut className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 flex flex-col min-w-0 overflow-y-auto bg-slate-50/50">
                {/* Top Header (Visible mainly for Mobile Toggle & Page Title) */}
                <header className="flex h-16 shrink-0 items-center gap-x-4 border-b border-slate-200 bg-white/80 backdrop-blur-md px-4 shadow-sm sm:gap-x-6 sm:px-6 lg:px-8 lg:hidden sticky top-0 z-30">
                    <button
                        type="button"
                        className="-m-2.5 p-2.5 text-slate-700 lg:hidden"
                        onClick={() => setSidebarOpen(true)}
                    >
                        <span className="sr-only">Buka sidebar</span>
                        <Menu className="h-6 w-6" aria-hidden="true" />
                    </button>
                    <div className="flex-1 text-sm font-semibold leading-6 text-slate-900 truncate">
                        {/* Mobile Title */}
                        {getMobilePageTitle()}
                    </div>
                    {/* Mobile Profile Avatar */}
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0 lg:hidden">
                        <User className="w-4 h-4 text-primary" />
                    </div>
                </header>

                {/* Desktop Page Title (from props) */}
                {header && (
                    <div className="hidden lg:block pt-8 pb-4">
                        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                            {header}
                        </div>
                    </div>
                )}

                <div className="flex-1">
                    {children}
                </div>
            </main>
        </div>
    );
}
