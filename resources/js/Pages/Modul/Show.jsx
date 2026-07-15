import AppLayout from "@/Layouts/AppLayout";

export default function Show({ modul }) {
    return (
        <AppLayout>
            <div className="bg-white p-8 rounded-2xl shadow">
                <h1 className="text-3xl font-bold">
                    {modul.judul}
                </h1>

                <p className="mt-3 text-gray-500">
                    {modul.program_studi}
                </p>

                <p className="mt-6 text-gray-700">
                    {modul.deskripsi}
                </p>

                <div className="mt-8">
                    <iframe
                        src={`/modul/${modul.id}/preview`}
                        className="w-full h-[800px] border rounded-xl"
                        title={modul.judul}
                    />
                </div>
            </div>
        </AppLayout>
    );
}