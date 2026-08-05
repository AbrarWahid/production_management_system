import { useState, useMemo } from "react";
import { Link, router, usePage } from "@inertiajs/react";
import toast from "react-hot-toast";
import {
    BookOpen,
    LayoutDashboard,
    User,
    PanelLeftClose,
    PanelLeft,
    Search,
    SlidersHorizontal,
    GraduationCap,
    FileText,
    Eye,
    Pencil,
    Trash2,
    Plus,
    AlertTriangle,
    FolderOpen,
} from "lucide-react";

const PRODI_LABELS = {
    Semua: "Semua",
    "Teknologi Rekayasa Mekatronika Otomasi": "TRMO",
    "Teknologi Rekayasa Otomasi": "TRO",
    "Teknologi Rekayasa Informatika Industri": "TRIN",
};

const PRODIS = Object.keys(PRODI_LABELS);

const NAV_ITEMS = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/modul", label: "Modul", icon: BookOpen },
    { href: "/profile", label: "Profil", icon: User },
];

export default function Index({ moduls }) {
    const { url } = usePage();
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [selectedProdi, setSelectedProdi] = useState("Semua");
    const [search, setSearch] = useState("");
    const [selectedModul, setSelectedModul] = useState(null);

    const filteredModuls = useMemo(() => {
        return moduls.filter((modul) => {
            const matchSearch = modul.judul
                .toLowerCase()
                .includes(search.toLowerCase());
            const matchProdi =
                selectedProdi === "Semua" ||
                modul.program_studi === selectedProdi;
            return matchSearch && matchProdi;
        });
    }, [moduls, search, selectedProdi]);

    const handleDelete = () => {
        router.delete(`/modul/${selectedModul.id}`, {
            preserveScroll: true,
            onSuccess: () => toast.success("Modul berhasil dihapus"),
            onError: () => toast.error("Gagal menghapus modul"),
            onFinish: () => setSelectedModul(null),
        });
    };

    return (
        <div className="flex min-h-screen bg-slate-50">
            {/* SIDEBAR */}
            <aside
                className={`sticky top-0 flex h-screen shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-300 ease-out ${
                    sidebarOpen ? "w-72" : "w-20"
                }`}
            >
                {/* Sidebar header */}
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5">
                    <div
                        className={`flex min-w-0 items-center gap-3 overflow-hidden transition-all ${
                            sidebarOpen ? "opacity-100" : "w-0 opacity-0"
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
                        onClick={() => setSidebarOpen((v) => !v)}
                        aria-label="Buka/tutup sidebar"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-[#0F6D88]/30 hover:bg-[#0F6D88]/5 hover:text-[#0F6D88]"
                    >
                        {sidebarOpen ? (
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
                            sidebarOpen ? "opacity-100" : "opacity-0"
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
                                    title={!sidebarOpen ? label : undefined}
                                    className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200 ${
                                        isActive
                                            ? "bg-gradient-to-r from-[#0F6D88] to-teal-600 text-white shadow-md shadow-[#0F6D88]/20"
                                            : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                                    }`}
                                >
                                    <Icon size={19} className="shrink-0" />
                                    <span
                                        className={`whitespace-nowrap transition-all ${
                                            sidebarOpen
                                                ? "opacity-100"
                                                : "w-0 opacity-0"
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

            {/* CONTENT */}
            <main className="flex-1 p-6 md:p-10">
                {/* HERO HEADER */}
                <div className="relative mb-8 overflow-hidden rounded-2xl bg-gradient-to-r from-[#0F6D88] via-cyan-700 to-teal-700 p-8 shadow-lg shadow-cyan-900/10">
                    <div className="absolute -right-10 -top-16 h-56 w-56 rounded-full bg-white/5" />
                    <div className="absolute -bottom-16 right-24 h-40 w-40 rounded-full bg-white/5" />

                    <div className="relative flex flex-col justify-between gap-6 md:flex-row md:items-center">
                        <div className="flex items-start gap-4">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white backdrop-blur-sm">
                                <BookOpen size={24} />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">
                                    Modul Pembelajaran
                                </h1>
                                <p className="mt-1 text-sm text-white/80 md:text-base">
                                    Akses modul pembelajaran berdasarkan
                                    program studi.
                                </p>
                            </div>
                        </div>

                        <Link
                            href="/modul/create"
                            className="inline-flex items-center justify-center gap-2 self-start rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#0F6D88] shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0"
                        >
                            <Plus size={18} />
                            Tambah Modul
                        </Link>
                    </div>
                </div>

                {/* STATISTIK */}
                <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-3">
                    {[
                        {
                            label: "Total Modul",
                            value: moduls.length,
                            icon: FileText,
                        },
                        {
                            label: "Program Studi",
                            value: PRODIS.length - 1,
                            icon: GraduationCap,
                        },
                        {
                            label: "PDF Tersedia",
                            value: moduls.length,
                            icon: BookOpen,
                        },
                    ].map(({ label, value, icon: Icon }) => (
                        <div
                            key={label}
                            className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[#0F6D88]/20 hover:shadow-lg hover:shadow-cyan-900/5"
                        >
                            <div className="absolute -right-5 -top-5 h-20 w-20 rounded-full bg-[#0F6D88]/5 transition-transform duration-300 group-hover:scale-125" />
                            <div className="relative flex items-center justify-between">
                                <div>
                                    <p className="text-sm font-medium text-slate-500">
                                        {label}
                                    </p>
                                    <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-800">
                                        {value}
                                    </h2>
                                </div>
                                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0F6D88]/10 text-[#0F6D88] transition-colors duration-300 group-hover:bg-[#0F6D88] group-hover:text-white">
                                    <Icon size={22} />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                {/* SEARCH + FILTER */}
                <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="relative">
                        <Search
                            size={18}
                            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                            type="text"
                            placeholder="Cari modul..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 py-3 pl-11 pr-4 text-sm text-slate-700 transition focus:border-[#0F6D88] focus:outline-none focus:ring-4 focus:ring-[#0F6D88]/10"
                        />
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                        <span className="mr-1 flex items-center gap-1.5 text-sm font-medium text-slate-400">
                            <SlidersHorizontal size={15} />
                            Filter
                        </span>
                        {PRODIS.map((prodi) => (
                            <button
                                key={prodi}
                                onClick={() => setSelectedProdi(prodi)}
                                className={`rounded-lg px-4 py-2 text-sm font-medium transition-all duration-200 ${
                                    selectedProdi === prodi
                                        ? "bg-[#0F6D88] text-white shadow-sm shadow-[#0F6D88]/30"
                                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                }`}
                            >
                                {PRODI_LABELS[prodi]}
                            </button>
                        ))}
                    </div>
                </div>

                {/* GRID MODUL */}
                {filteredModuls.length > 0 ? (
                    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                        {filteredModuls.map((modul) => (
                            <div
                                key={modul.id}
                                className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[#0F6D88]/30 hover:shadow-xl hover:shadow-cyan-900/5"
                            >
                                <div className="mb-4 flex items-start gap-3">
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#0F6D88]/10 text-[#0F6D88] transition-colors duration-300 group-hover:bg-[#0F6D88] group-hover:text-white">
                                        <BookOpen size={22} />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="truncate font-semibold text-slate-800">
                                            {modul.judul}
                                        </h3>
                                        <p className="text-sm text-slate-400">
                                            PDF Modul
                                        </p>
                                    </div>
                                </div>

                                <p className="mb-6 flex-1 text-sm text-slate-500">
                                    {modul.program_studi}
                                </p>

                                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                                    <Link
                                        href={`/modul/${modul.id}`}
                                        className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#0F6D88] to-teal-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition hover:brightness-105"
                                    >
                                        <Eye size={16} />
                                        Lihat
                                    </Link>

                                    <Link
                                        href={`/modul/${modul.id}/edit`}
                                        className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-3.5 py-2 text-sm font-medium text-amber-700 transition hover:bg-amber-100"
                                    >
                                        <Pencil size={16} />
                                        Edit
                                    </Link>

                                    <button
                                        onClick={() =>
                                            setSelectedModul(modul)
                                        }
                                        className="ml-auto flex items-center gap-1.5 rounded-lg bg-red-50 px-3.5 py-2 text-sm font-medium text-red-600 transition hover:bg-red-100"
                                    >
                                        <Trash2 size={16} />
                                        Hapus
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-14 text-center">
                        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#0F6D88]/10">
                            <FolderOpen size={30} className="text-[#0F6D88]" />
                        </div>

                        <h3 className="text-xl font-semibold text-slate-800">
                            Modul tidak ditemukan
                        </h3>

                        <p className="mx-auto mt-2 max-w-sm text-sm text-slate-500">
                            Tidak ada modul yang cocok dengan pencarian atau
                            filter yang dipilih. Coba ubah kata kunci atau
                            reset filter.
                        </p>

                        <button
                            onClick={() => {
                                setSearch("");
                                setSelectedProdi("Semua");
                            }}
                            className="mt-6 rounded-xl bg-[#0F6D88] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#0c5670]"
                        >
                            Reset filter
                        </button>
                    </div>
                )}
            </main>

            {/* MODAL HAPUS */}
            {selectedModul && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm"
                    role="dialog"
                    aria-modal="true"
                >
                    <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-600">
                            <AlertTriangle size={22} />
                        </div>

                        <h2 className="mt-4 text-lg font-semibold text-slate-800">
                            Hapus modul ini?
                        </h2>

                        <p className="mt-2 text-sm text-slate-500">
                            Tindakan ini tidak bisa dibatalkan. Modul berikut
                            akan dihapus permanen:
                        </p>
                        <p className="mt-1 font-medium text-slate-800">
                            {selectedModul.judul}
                        </p>

                        <div className="mt-6 flex justify-end gap-3">
                            <button
                                onClick={() => setSelectedModul(null)}
                                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
                            >
                                Batal
                            </button>
                            <button
                                onClick={handleDelete}
                                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700"
                            >
                                Ya, hapus
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}