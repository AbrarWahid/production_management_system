import { useForm } from "@inertiajs/react";

export default function ModulForm({
    modul = null,
    submitUrl,
    method = "post",
}) {
    const { data, setData, post, processing } = useForm({
        judul: modul?.judul || "",
        program_studi: modul?.program_studi || "",
        deskripsi: modul?.deskripsi || "",
        file_pdf: null,
    });

    const submit = (e) => {
        e.preventDefault();

        post(submitUrl);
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

                <select
                    value={data.program_studi}
                    onChange={(e) =>
                        setData("program_studi", e.target.value)
                    }
                    className="w-full border rounded-lg p-3"
                >
                    <option>Pilih Prodi</option>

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

                <textarea
                    rows="5"
                    placeholder="Deskripsi"
                    value={data.deskripsi}
                    onChange={(e) =>
                        setData("deskripsi", e.target.value)
                    }
                    className="w-full border rounded-lg p-3"
                />

                <input
                    type="file"
                    accept=".pdf"
                    onChange={(e) =>
                        setData("file_pdf", e.target.files[0])
                    }
                />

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