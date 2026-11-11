import ApplicationLogo from '@/Components/ApplicationLogo';
import { Link, usePage, router } from '@inertiajs/react';
import { useState, useEffect, Fragment } from 'react';
import { toast } from 'sonner';
import { 
    LayoutDashboard, 
    History, 
    LogOut, 
    Menu as MenuIcon, 
    X, 
    User,
    PenTool,
    BookOpen,
    Award,
    ChevronDown,
    Settings,
    Receipt
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Menu, Transition } from '@headlessui/react';

export default function CustomerLayout({ header, children }) {
    const user = usePage().props.auth.user;
    const { flash } = usePage().props;
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

    const navigation = [
        { name: 'Beranda', href: route('dashboard'), current: route().current('dashboard'), icon: LayoutDashboard },
        { name: 'Inquiries', href: route('inquiries.index'), current: route().current('inquiries.*'), icon: PenTool },
        { name: 'Quotations', href: route('quotations.index'), current: route().current('quotations.*'), icon: BookOpen },
        { name: 'Purchase Orders', href: route('purchase-orders.index'), current: route().current('purchase-orders.*'), icon: Award },
        { name: 'Tagihan', href: route('customer.invoices.index'), current: route().current('customer.invoices.*'), icon: Receipt },
    ];

    return (
        <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
            {/* Top Navigation */}
            <header className="sticky top-0 z-50 w-full bg-slate-50/80 backdrop-blur-md">
                <div className="flex items-center justify-between px-4 lg:px-8 py-4 max-w-7xl mx-auto">
                    {/* Left: Brand Logo */}
                    <Link href="/" className="flex-shrink-0 flex items-center gap-3">
                        <img src="/images/logo-polman-teks.webp" alt="Logo Polman" className="h-7 w-auto object-contain" />
                        <img src="/images/logo-blu-speed.png" alt="Logo BLU Speed" className="h-8 w-auto object-contain" />
                    </Link>

                    {/* Center: Floating Pill Navigation (Desktop) */}
                    <nav className="hidden lg:flex items-center gap-1 p-1 rounded-full bg-zinc-200/60 backdrop-blur-sm border border-zinc-300/40">
                        {navigation.map((item) => (
                            <Link
                                key={item.name}
                                href={item.href}
                                className={`group px-4 py-2 text-sm font-medium rounded-full transition-all duration-200 flex items-center gap-2 ${
                                    item.current 
                                        ? 'bg-white text-primary shadow-sm ring-1 ring-primary/20' 
                                        : 'text-zinc-600 hover:text-primary hover:bg-white/50'
                                }`}
                            >
                                <item.icon className={`w-4 h-4 transition-colors ${item.current ? 'text-primary' : 'text-zinc-400 group-hover:text-primary/70'}`} />
                                {item.name}
                            </Link>
                        ))}
                    </nav>

                    {/* Right: CTA Profile Button (Desktop) */}
                    <div className="hidden lg:flex items-center justify-end">
                        <Menu as="div" className="relative">
                            <div>
                                <Menu.Button className="group relative flex items-center h-10 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-medium overflow-hidden cursor-pointer shadow-md w-full sm:w-auto">
                                    <div className="absolute right-1 group-hover:right-[calc(100%-36px)] flex items-center justify-center w-8 h-8 rounded-full bg-primary-foreground text-primary transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] z-10">
                                        <User className="w-4 h-4" />
                                    </div>
                                    <span className="whitespace-nowrap font-bold pl-4 pr-11 group-hover:translate-x-9 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]">
                                        Halo, {user.name.split(' ')[0]}
                                    </span>
                                </Menu.Button>
                            </div>
                            <Transition
                                as={Fragment}
                                enter="transition ease-out duration-100"
                                enterFrom="transform opacity-0 scale-95"
                                enterTo="transform opacity-100 scale-100"
                                leave="transition ease-in duration-75"
                                leaveFrom="transform opacity-100 scale-100"
                                leaveTo="transform opacity-0 scale-95"
                            >
                                <Menu.Items className="absolute right-0 z-50 mt-3 w-56 origin-top-right rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-black/5 focus:outline-none border border-zinc-200">
                                    <div className="px-3 py-3 border-b border-zinc-100 mb-1">
                                        <p className="text-sm font-bold text-zinc-900 truncate">{user.name}</p>
                                        <p className="text-xs font-medium text-zinc-500 truncate">{user.email}</p>
                                    </div>
                                    <Menu.Item>
                                        {({ active }) => (
                                            <Link
                                                href={route('profile.edit')}
                                                className={`${active ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-700'} flex items-center w-full px-3 py-2 text-sm font-medium rounded-lg transition-colors`}
                                            >
                                                <Settings className="mr-3 h-4 w-4 text-zinc-500" /> Profil
                                            </Link>
                                        )}
                                    </Menu.Item>
                                    <Menu.Item>
                                        {({ active }) => (
                                            <button
                                                onClick={handleLogout}
                                                className={`${active ? 'bg-red-50 text-red-600' : 'text-zinc-700'} flex items-center w-full px-3 py-2 text-sm font-medium rounded-lg transition-colors mt-1`}
                                            >
                                                <LogOut className="mr-3 h-4 w-4 text-red-500" /> Keluar
                                            </button>
                                        )}
                                    </Menu.Item>
                                </Menu.Items>
                            </Transition>
                        </Menu>
                    </div>

                    {/* Mobile menu button */}
                    <div className="flex items-center lg:hidden">
                        <button
                            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                            className="w-10 h-10 rounded-full bg-white border border-zinc-200 flex items-center justify-center text-zinc-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-zinc-500 transition-all"
                        >
                            
                            <span className="sr-only">Buka menu utama</span>
                            {mobileMenuOpen ? (
                                <X className="block h-5 w-5" aria-hidden="true" />
                            ) : (
                                <MenuIcon className="block h-5 w-5" aria-hidden="true" />
                            )}
                        </button>
                    </div>
                </div>

                {/* Mobile Menu */}
                <Transition
                    show={mobileMenuOpen}
                    enter="transition duration-200 ease-out"
                    enterFrom="opacity-0 -translate-y-2"
                    enterTo="opacity-100 translate-y-0"
                    leave="transition duration-150 ease-in"
                    leaveFrom="opacity-100 translate-y-0"
                    leaveTo="opacity-0 -translate-y-2"
                >
                    <div className="lg:hidden bg-white border-b border-zinc-200 absolute w-full shadow-lg z-40">
                        <div className="pt-2 pb-3 space-y-1 px-4">
                            {navigation.map((item) => (
                                <Link
                                    key={item.name}
                                    href={item.href}
                                    className={`group flex items-center gap-3 px-3 py-3 rounded-xl text-base font-semibold transition-colors ${
                                        item.current
                                        ? 'bg-primary/10 text-primary'
                                        : 'text-slate-600 hover:bg-slate-50 hover:text-primary'
                                    }`}
                                >
                                    <item.icon className={`w-5 h-5 transition-colors ${item.current ? 'text-primary' : 'text-slate-400 group-hover:text-primary/70'}`} />
                                    {item.name}
                                </Link>
                            ))}
                        </div>
                        <div className="pt-4 pb-4 border-t border-slate-200 px-4">
                            <div className="flex items-center px-3 mb-4">
                                <div className="flex-shrink-0">
                                    <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-bold border border-blue-200">
                                        {user.name.charAt(0).toUpperCase()}
                                    </div>
                                </div>
                                <div className="ml-3">
                                    <div className="text-base font-bold text-slate-800">{user.name}</div>
                                    <div className="text-sm font-medium text-slate-500">{user.email}</div>
                                </div>
                            </div>
                            <div className="space-y-1">
                                <Link
                                    href={route('profile.edit')}
                                    className="flex items-center gap-3 px-3 py-3 rounded-xl text-base font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                                >
                                    <Settings className="w-5 h-5 text-slate-400" /> Profil
                                </Link>
                                <button
                                    onClick={handleLogout}
                                    className="flex w-full items-center gap-3 px-3 py-3 rounded-xl text-base font-semibold text-red-600 hover:bg-red-50"
                                >
                                    <LogOut className="w-5 h-5 text-red-500" /> Keluar
                                </button>
                            </div>
                        </div>
                    </div>
                </Transition>
            </header>

            {/* Desktop Page Title / Header (if any) */}
            {header && (
                <div className="bg-white/50 border-b border-slate-100 hidden">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
                        {header}
                    </div>
                </div>
            )}

            {/* Main Content */}
            <main>
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                    {children}
                </div>
            </main>
        </div>
    );
}
