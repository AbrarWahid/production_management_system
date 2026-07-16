import AppLayout from "@/Layouts/AppLayout";
import ModulForm from "@/Components/ModulForm";
import toast from "react-hot-toast";

export default function Create() {
    return (
        <AppLayout>
            <h1 className="text-3xl font-bold mb-6">
                Tambah Modul
            </h1>

            <ModulForm submitUrl="/modul" />
        </AppLayout>
    );
}