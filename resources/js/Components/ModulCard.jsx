import { Link } from "@inertiajs/react";
import { BookOpen, Download, Eye, Pencil, Trash2 } from "lucide-react";

export default function ModulCard({ modul, onDelete }) {
    return (
        <div className="bg-white rounded-2xl border shadow-sm p-5 hover:shadow-lg transition">
            <div className="flex items-start gap-3">
                <div className="bg-cyan-100 p-3 rounded-xl">
                    <BookOpen className="w-6 h-6 text-cyan-700" />
                </div>

                <div>
                    <h3 className="font-semibold text-lg">
                        {modul.judul}
                    </h3>

                    <p className="text-gray-500 text-sm">
                        {modul.program_studi}
                    </p>
                </div>
            </div>

            <div className="mt-5 flex gap-2 flex-wrap">
                <Link
                    href={`/modul/${modul.id}`}
                    className="px-3 py-2 rounded-lg bg-cyan-700 text-white flex items-center gap-2"
                >
                    <Eye size={16} />
                    Lihat
                </Link>

                <a
                    href={modul.file}
                    className="px-3 py-2 rounded-lg border flex items-center gap-2"
                >
                    <Download size={16} />
                    Download
                </a>

                <Link
                    href={`/modul/${modul.id}/edit`}
                    className="px-3 py-2 rounded-lg border flex items-center gap-2"
                >
                    <Pencil size={16} />
                    Edit
                </Link>

                <button
                    onClick={() => onDelete(modul.id)}
                    className="px-3 py-2 rounded-lg bg-red-500 text-white flex items-center gap-2"
                >
                    <Trash2 size={16} />
                    Hapus
                </button>
            </div>
        </div>
    );
}