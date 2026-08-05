import { useForm } from "@inertiajs/react";
import toast from "react-hot-toast";
import { UploadCloud, FileCheck2, Loader2 } from "lucide-react";

export default function ModulForm({
    modul = null,
    submitUrl,
    method = "post",
}) {
    const { data, setData, post, transform, processing, errors } = useForm({
        judul: modul?.judul || "",
        program_studi: modul?.program_studi || "",
        deskripsi: modul?.deskripsi || "",
        file_pdf: null,
    });

    const submit = (e) => {
        e.preventDefault();

        if (method === "put") {
            transform((data) => ({
                ...data,
                _method: "put",
            }));

            post(submitUrl, {
                forceFormData: true,
                onSuccess: () => {
                    toast.success("Modul berhasil diperbarui");
                },
                onError: () => {
                    toast.error("Gagal memperbarui modul");
                },
            });
        } else {
            post(submitUrl, {
                forceFormData: true,
                onSuccess: () => {
                    toast.success("Modul berhasil ditambahkan");
                },
                onError: () => {
                    toast.error("Gagal menambahkan modul");
                },
            });
        }
    };

    const inputClass = (hasError) =>
        `w-full rounded-xl border px-4 py-3 text-sm text-slate-700 transition focus:outline-none focus:ring-4 ${
            hasError
                ? "border-red-300 focus:border-red-400 focus:ring-red-500/10"
                : "border-slate-200 focus:border-[#0F6D88] focus:ring-[#0F6D88]/10"
        }`;

    return (
        <form
            onSubmit={submit}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8"
        >
            <div className="space-y-5">
                {/* Judul */}
                <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                        Judul Modul
                    </label>
                    <input
                        type="text"
                        placeholder="Contoh: Pengantar Sistem Kontrol Otomasi"
                        value={data.judul}
                        onChange={(e) => setData("judul", e.target.value)}
                        className={inputClass(errors.judul)}
                    />
                    {errors.judul && (
                        <p className="mt-1.5 text-sm text-red-500">
                            {errors.judul}
                        </p>
                    )}
                </div>

                {/* Program Studi */}
                <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                        Program Studi
                    </label>
                    <select
                        value={data.program_studi}
                        onChange={(e) =>
                            setData("program_studi", e.target.value)
                        }
                        className={`${inputClass(
                            errors.program_studi
                        )} cursor-pointer bg-white`}
                    >
                        <option value="">Pilih Program Studi</option>
                        <option>
                            Teknologi Rekayasa Mekatronika Otomasi
                        </option>
                        <option>Teknologi Rekayasa Otomasi</option>
                        <option>
                            Teknologi Rekayasa Informatika Industri
                        </option>
                    </select>
                    {errors.program_studi && (
                        <p className="mt-1.5 text-sm text-red-500">
                            {errors.program_studi}
                        </p>
                    )}
                </div>

                {/* Deskripsi */}
                <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                        Deskripsi
                    </label>
                    <textarea
                        rows="5"
                        placeholder="Jelaskan secara singkat isi modul ini..."
                        value={data.deskripsi}
                        onChange={(e) =>
                            setData("deskripsi", e.target.value)
                        }
                        className={`${inputClass(errors.deskripsi)} resize-y`}
                    />
                    {errors.deskripsi && (
                        <p className="mt-1.5 text-sm text-red-500">
                            {errors.deskripsi}
                        </p>
                    )}
                </div>

                {/* Upload PDF */}
                <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                        File PDF
                    </label>

                    {modul?.file_pdf && (
                        <div className="mb-3 flex items-center gap-2 text-sm text-slate-500">
                            <FileCheck2
                                size={16}
                                className="shrink-0 text-[#0F6D88]"
                            />
                            File saat ini:
                            <a
                                href={`/modul/${modul.id}/download`}
                                className="font-medium text-[#0F6D88] underline underline-offset-2 hover:text-teal-700"
                            >
                                Download PDF
                            </a>
                        </div>
                    )}

                    <label
                        className={`flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition ${
                            data.file_pdf
                                ? "border-[#0F6D88]/40 bg-[#0F6D88]/5"
                                : "border-slate-300 hover:border-[#0F6D88]/40 hover:bg-[#0F6D88]/5"
                        }`}
                    >
                        <div
                            className={`flex h-12 w-12 items-center justify-center rounded-full ${
                                data.file_pdf
                                    ? "bg-[#0F6D88] text-white"
                                    : "bg-slate-100 text-slate-400"
                            }`}
                        >
                            {data.file_pdf ? (
                                <FileCheck2 size={22} />
                            ) : (
                                <UploadCloud size={22} />
                            )}
                        </div>

                        <p className="font-medium text-slate-700">
                            {data.file_pdf
                                ? data.file_pdf.name
                                : "Klik untuk upload PDF"}
                        </p>
                        <p className="text-sm text-slate-400">
                            Maksimal 50 MB
                        </p>

                        <input
                            type="file"
                            accept=".pdf"
                            className="hidden"
                            onChange={(e) =>
                                setData("file_pdf", e.target.files[0])
                            }
                        />
                    </label>

                    {errors.file_pdf && (
                        <p className="mt-1.5 text-sm text-red-500">
                            {errors.file_pdf}
                        </p>
                    )}
                </div>

                {/* Submit */}
                <div className="flex justify-end pt-2">
                    <button
                        type="submit"
                        disabled={processing}
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0F6D88] to-teal-600 px-6 py-3 text-sm font-semibold text-white shadow-md shadow-[#0F6D88]/20 transition-all duration-200 hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {processing && (
                            <Loader2 size={16} className="animate-spin" />
                        )}
                        {processing ? "Menyimpan..." : "Simpan"}
                    </button>
                </div>
            </div>
        </form>
    );
}