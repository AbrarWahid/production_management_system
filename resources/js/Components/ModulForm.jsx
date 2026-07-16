import { useForm } from "@inertiajs/react";
import toast from "react-hot-toast";

export default function ModulForm({
    modul = null,
    submitUrl,
    method = "post",
}) {
    const {
    data,
    setData,
    post,
    put,
    transform,
    processing,
    errors,

} = useForm({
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

    return (
        <form
            onSubmit={submit}
            className="bg-white rounded-2xl p-6 shadow"
        >
            <div className="space-y-4">
                <input
                    type="text"
                    placeholder="Judul Modul"
                    value={data.judul}
                    onChange={(e) =>
                        setData("judul", e.target.value)
                    }
                    className="w-full border rounded-lg p-3"
                />

                {errors.judul && (
                    <p className="text-red-500 text-sm">
                        {errors.judul}
                    </p>
                )}

                <select
                        value={data.program_studi}
                        onChange={(e) =>
                            setData("program_studi", e.target.value)
                        }
                        className="w-full border rounded-lg p-3"
                    >
                        <option value="">
                            Pilih Program Studi
                        </option>

                        <option>
                            Teknologi Rekayasa Mekatronika Otomasi
                        </option>

                        <option>
                            Teknologi Rekayasa Otomasi
                        </option>

                        <option>
                            Teknologi Rekayasa Informatika Industri
                        </option>
                    </select>

                    {errors.program_studi && (
                        <p className="text-red-500 text-sm">
                            {errors.program_studi}
                        </p>
                    )}

                <textarea
                    rows="5"
                    placeholder="Deskripsi"
                    value={data.deskripsi}
                    onChange={(e) =>
                        setData("deskripsi", e.target.value)
                    }
                    className="w-full border rounded-lg p-3"
                />

                <div>

                    {modul?.file_pdf && (
    <div className="mb-3 text-sm text-gray-600">
        File saat ini:
        <a
            href={`/modul/${modul.id}/download`}
            className="text-cyan-600 ml-2 underline"
        >
            Download PDF
        </a>
    </div>
)}
    <label
        className="
        flex
        items-center
        justify-center
        w-full
        p-6
        border-2
        border-dashed
        border-cyan-300
        rounded-xl
        cursor-pointer
        hover:bg-cyan-50
        transition
        "
    >
        <div className="text-center">
            <p className="font-medium">
                Klik untuk upload PDF
            </p>

            <p className="text-sm text-gray-500">
                Maksimal 50 MB
            </p>

            {data.file_pdf && (
                <p className="mt-2 text-green-600">
                    {data.file_pdf.name}
                </p>
            )}
        </div>

        <input
            type="file"
            accept=".pdf"
            className="hidden"
            onChange={(e) =>
                setData("file_pdf", e.target.files[0])
            }
        />
    </label>
</div>

                {errors.file_pdf && (
                    <p className="text-red-500 text-sm">
                        {errors.file_pdf}
                    </p>
                )}

                <button
                    disabled={processing}
                    className="bg-cyan-700 text-white px-5 py-3 rounded-lg"
                >
                    Simpan
                </button>
            </div>
        </form>
    );
}