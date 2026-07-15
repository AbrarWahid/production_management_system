import { useState } from "react";
import { Link, router } from "@inertiajs/react";
import {
    BookOpen,
    LayoutDashboard,
    User,
    Menu,
    Download,
    Eye,
    Search,
    GraduationCap,
    FileText,
    Trash2,
} from "lucide-react";



export default function Index({ moduls }) {
    console.log(moduls);
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [selectedProdi, setSelectedProdi] = useState("Semua");
    const [search, setSearch] = useState("");
    const [deleteModal, setDeleteModal] = useState(false);
    const [selectedModul, setSelectedModul] = useState(null);

    const prodis = [
        "Semua",
        "Teknologi Rekayasa Mekatronika",
        "Teknologi Rekayasa Otomasi",
        "Teknologi Rekayasa Informatika Industri",
    ];

    const filteredModuls = moduls.filter((modul) => {
        const matchSearch = modul.judul
            .toLowerCase()
            .includes(search.toLowerCase());

        const matchProdi =
            selectedProdi === "Semua" ||
            modul.prodi === selectedProdi;

        return matchSearch && matchProdi;
    });

    // return JSX kamu di sini
    
    return (
        <div className="flex min-h-screen bg-slate-50">

            {/* SIDEBAR */}
            <aside
                className={`bg-gradient-to-b from-cyan-700 to-teal-800 text-white transition-all duration-300 shadow-xl ${
                    sidebarOpen ? "w-64" : "w-20"
                }`}
            >
                <div className="flex items-center justify-between p-5 border-b border-white/20">
                    {sidebarOpen && (
                        <div>
                            <h1 className="font-bold text-lg">
                                Production System
                            </h1>
                            <p className="text-xs text-white/70">
                                Modul & Pelatihan
                            </p>
                        </div>
                    )}

                    <button
                        onClick={() =>
                            setSidebarOpen(!sidebarOpen)
                        }
                    >
                        <Menu size={22} />
                    </button>
                </div>

                <nav className="mt-6 px-3 space-y-2">

                    <a
                        href="/dashboard"
                        className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-white/10"
                    >
                        <LayoutDashboard size={20} />
                        {sidebarOpen && "Dashboard"}
                    </a>

                    <a
                        href="/modul"
                        className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/20 border-l-4 border-white"
                    >
                        <BookOpen size={20} />
                        {sidebarOpen && "Modul"}
                    </a>

                    <a
                        href="/profile"
                        className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-white/10"
                    >
                        <User size={20} />
                        {sidebarOpen && "Profil"}
                    </a>
                </nav>
            </aside>

            {/* CONTENT */}
            <main className="flex-1 p-8">

                {/* HEADER */}
<div className="flex justify-between items-start mb-8">

    <div>
        <h1 className="text-4xl font-bold text-slate-800">
            📚 Modul Pembelajaran
        </h1>

        <p className="text-slate-500 mt-2">
            Akses modul pembelajaran berdasarkan program studi.
        </p>
    </div>

    <Link
        href="/modul/create"
        className="
        bg-gradient-to-r
        from-cyan-600
        to-teal-700
        text-white
        px-5
        py-3
        rounded-xl
        shadow-lg
        hover:scale-105
        transition
        "
    >
        + Tambah Modul
    </Link>

</div>
                {/* STATISTIK */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">

                    <div className="
bg-gradient-to-br
from-white
to-slate-50
rounded-2xl
border
border-slate-200
shadow-sm
p-6
hover:shadow-lg
transition
">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-slate-500">
                                    Total Modul
                                </p>

                                <h2 className="text-3xl font-bold">
                                    {moduls.length}
                                </h2>
                            </div>

                            <FileText
                                size={40}
                                className="text-[#0F6D88]"
                            />
                        </div>
                    </div>

                    <div className="
bg-gradient-to-br
from-white
to-slate-50
rounded-2xl
border
border-slate-200
shadow-sm
p-6
hover:shadow-lg
transition
">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-slate-500">
                                    Program Studi
                                </p>

                                <h2 className="text-3xl font-bold">
                                    3
                                </h2>
                            </div>

                            <GraduationCap
                                size={40}
                                className="text-[#0F6D88]"
                            />
                        </div>
                    </div>

                    <div className="
                            bg-gradient-to-br
                            from-white
                            to-slate-50
                            rounded-2xl
                            border
                            border-slate-200
                            shadow-sm
                            p-6
                            hover:shadow-lg
                            transition
">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-slate-500">
                                    PDF Tersedia
                                </p>

                                <h2 className="text-3xl font-bold">
                                    {moduls.length}
                                </h2>
                            </div>

                            <BookOpen
                                size={40}
                                className="text-[#0F6D88]"
                            />
                        </div>
                    </div>

                </div>

                {/* SEARCH + FILTER */}
                <div className="
bg-white
rounded-3xl
border
border-slate-200
shadow-sm
p-6
mb-8
">

                    <div className="relative">
                        <Search
                            className="absolute left-4 top-3.5 text-slate-400"
                            size={20}
                        />

                        <input
                            type="text"
                            placeholder="Cari modul..."
                            value={search}
                            onChange={(e) =>
                                setSearch(e.target.value)
                            }
                            className="w-full border rounded-xl py-3 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-[#0F6D88]"
                        />
                    </div>

                    <div className="flex flex-wrap gap-3 mt-5">
                        {prodis.map((prodi) => (
                            <button
                                key={prodi}
                                onClick={() =>
                                    setSelectedProdi(prodi)
                                }
                                className={`px-4 py-2 rounded-xl text-sm transition ${
                                    selectedProdi === prodi
                                        ? "bg-[#0F6D88] text-white"
                                        : "bg-slate-100 hover:bg-slate-200"
                                }`}
                            >
                                {prodi ===
                                "Teknologi Rekayasa Mekatronika"
                                    ? "Mekatronika"
                                    : prodi ===
                                      "Teknologi Rekayasa Otomasi"
                                    ? "Otomasi"
                                    : prodi ===
                                      "Teknologi Rekayasa Informatika Industri"
                                    ? "TRII"
                                    : "Semua"}
                            </button>
                        ))}
                    </div>
                </div>

                {/* CARD MODUL */}
                <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">

                    {filteredModuls.map((modul) => (
                        <div
                            key={modul.id}
                            className="
group
bg-white
border
border-slate-200
rounded-3xl
p-6
hover:border-cyan-500
hover:shadow-xl
transition-all
duration-300
"
                        >
                            <div className="flex items-center gap-3 mb-4">
                                <div className="w-12 h-12 rounded-xl bg-[#0F6D88]/10 flex items-center justify-center">
                                    <BookOpen
                                        size={24}
                                        className="text-[#0F6D88]"
                                    />
                                </div>

                                <div>
                                    <h3 className="font-bold text-lg">
                                        {modul.judul}
                                    </h3>

                                    <p className="text-sm text-slate-500">
                                        {modul.ukuran}
                                    </p>
                                </div>
                            </div>

                            <p className="text-slate-600 mb-6">
                                {modul.prodi}
                            </p>

                            <div className="flex flex-wrap gap-2">

                            {/* DETAIL */}
                            <Link
                                href={`/modul/${modul.id}`}
                                className="
                                flex items-center gap-2
                                bg-gradient-to-r
                                from-cyan-600
                                to-teal-700
                                text-white
                                px-4 py-2
                                rounded-xl
                                "
                            >
                                <Eye size={18}/>
                                Lihat
                            </Link>

                            {/* EDIT */}
                            <Link
                                href={`/modul/${modul.id}/edit`}
                                className="
                                flex items-center gap-2
                                bg-amber-500
                                text-white
                                px-4 py-2
                                rounded-xl
                                "
                            >
                                Edit
                            </Link>

                            {/* DELETE */}
                            <button
                            onClick={() => {
                                setSelectedModul(modul);
                                setDeleteModal(true);
                            }}
                            className="
                            flex items-center gap-2
                            bg-red-600
                            text-white
                            px-4 py-2
                            rounded-xl
                            hover:bg-red-700
                            "
                        >
                            <Trash2 size={18}/>
                            Hapus
                        </button>

                            {/* DOWNLOAD */}
                            <a
                            href={`/modul/${modul.id}/download`}
                            className="
                            flex items-center gap-2
                            border
                            px-4 py-2
                            rounded-xl
                            hover:bg-slate-100
                            "
                        >
                            <Download size={18}/>
                            Download
                        </a>
    
                        {deleteModal && (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <div className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl">

            <h2 className="text-xl font-bold text-slate-800">
                Hapus Modul
            </h2>

            <p className="mt-3 text-slate-600">
                Apakah Anda yakin ingin menghapus modul:
            </p>

            <p className="font-semibold text-red-600 mt-2">
                {selectedModul?.judul}
            </p>

            <div className="flex justify-end gap-3 mt-6">

                <button
                    onClick={() => {
                        setDeleteModal(false);
                        setSelectedModul(null);
                    }}
                    className="
                    px-4 py-2
                    rounded-xl
                    border
                    border-slate-300
                    hover:bg-slate-100
                    "
                >
                    Batal
                </button>

                <button
                    onClick={() => {
                        router.delete(
                            `/modul/${selectedModul.id}`,
                            {
                                onSuccess: () => {
                                    setDeleteModal(false);
                                    setSelectedModul(null);
                                },
                            }
                        );
                    }}
                    className="
                    px-4 py-2
                    rounded-xl
                    bg-red-600
                    text-white
                    hover:bg-red-700
                    "
                >
                    Ya, Hapus
                </button>

            </div>

        </div>
    </div>
)}
                        
                            </div>
                        </div>
                    ))}

                </div>

            </main>
            
        </div>
    );
}