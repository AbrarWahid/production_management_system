import { Link } from "@inertiajs/react";
import AppLayout from "@/Layouts/AppLayout";
import ModulForm from "@/Components/ModulForm";
import { ArrowLeft, BookOpen } from "lucide-react";

export default function Create() {
    return (
        <AppLayout>
            <div className="mx-auto max-w-3xl">
                <Link
                    href="/modul"
                    className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition hover:text-[#0F6D88]"
                >
                    <ArrowLeft size={16} />
                    Kembali ke Modul
                </Link>

                <div className="mb-6 flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F6D88]/10 text-[#0F6D88]">
                        <BookOpen size={22} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-slate-800">
                            Tambah Modul
                        </h1>
                        <p className="text-sm text-slate-500">
                            Lengkapi detail modul dan unggah file PDF.
                        </p>
                    </div>
                </div>

                <ModulForm submitUrl="/modul" />
            </div>
        </AppLayout>
    );
}