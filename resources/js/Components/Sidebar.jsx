import { useState } from "react";
import { Link } from "@inertiajs/react";

export default function Sidebar() {
    const [open, setOpen] = useState(true);

    return (
        <div
            className={`bg-[#0F6D88] text-white h-screen transition-all duration-300 ${
                open ? "w-64" : "w-20"
            }`}
        >
            <div className="flex items-center justify-between p-4">
                {open && (
                    <h1 className="font-bold text-xl">
                        Production System
                    </h1>
                )}

                <button
                    onClick={() => setOpen(!open)}
                    className="p-2"
                >
                    ☰
                </button>
            </div>

            <nav className="mt-6">
                <Link
                    href="/dashboard"
                    className="block px-4 py-3 hover:bg-white/10"
                >
                    📊 {open && "Dashboard"}
                </Link>

                <Link
                    href="/modul"
                    className="block px-4 py-3 hover:bg-white/10"
                >
                    📚 {open && "Modul"}
                </Link>

                <Link
                    href="/profile"
                    className="block px-4 py-3 hover:bg-white/10"
                >
                    👤 {open && "Profil"}
                </Link>
            </nav>
        </div>
    );
}