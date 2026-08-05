import { useState } from "react";
import { Link, usePage } from "@inertiajs/react";
import {
    BookOpen,
    LayoutDashboard,
    User,
    PanelLeftClose,
    PanelLeft,
} from "lucide-react";

const NAV_ITEMS = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/modul", label: "Modul", icon: BookOpen },
    { href: "/profile", label: "Profil", icon: User },
];

export default function Sidebar() {
    const { url } = usePage();
    const [open, setOpen] = useState(true);

    return (
        <aside
            className={`sticky top-0 flex h-screen shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-300 ease-out ${
                open ? "w-72" : "w-20"
            }`}
        >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5">
                <div
                    className={`flex min-w-0 items-center gap-3 overflow-hidden transition-all ${
                        open ? "opacity-100" : "w-0 opacity-0"
                    }`}
                >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F6D88] text-white shadow-sm shadow-[#0F6D88]/30">
                        <BookOpen size={19} />
                    </div>
                    <div className="min-w-0 whitespace-nowrap">
                        <h1 className="truncate text-[15px] font-semibold leading-tight tracking-tight text-slate-800">
                            Production System
                        </h1>
                        <p className="text-xs text-slate-400">
                            Modul &amp; Pelatihan
                        </p>
                    </div>
                </div>

                <button
                    onClick={() => setOpen((v) => !v)}
                    aria-label="Buka/tutup sidebar"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-[#0F6D88]/30 hover:bg-[#0F6D88]/5 hover:text-[#0F6D88]"
                >
                    {open ? (
                        <PanelLeftClose size={17} />
                    ) : (
                        <PanelLeft size={17} />
                    )}
                </button>
            </div>

            {/* Nav */}
            <nav className="flex-1 overflow-y-auto px-3 py-5">
                <p
                    className={`mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 transition-opacity ${
                        open ? "opacity-100" : "opacity-0"
                    }`}
                >
                    Menu
                </p>

                <div className="space-y-1">
                    {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                        const isActive =
                            url === href || url.startsWith(`${href}/`);
                        return (
                            <Link
                                key={href}
                                href={href}
                                title={!open ? label : undefined}
                                className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200 ${
                                    isActive
                                        ? "bg-gradient-to-r from-[#0F6D88] to-teal-600 text-white shadow-md shadow-[#0F6D88]/20"
                                        : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                                }`}
                            >
                                <Icon size={19} className="shrink-0" />
                                <span
                                    className={`whitespace-nowrap transition-all ${
                                        open ? "opacity-100" : "w-0 opacity-0"
                                    }`}
                                >
                                    {label}
                                </span>
                            </Link>
                        );
                    })}
                </div>
            </nav>
        </aside>
    );
}