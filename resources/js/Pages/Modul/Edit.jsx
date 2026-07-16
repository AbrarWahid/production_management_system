import AppLayout from "@/Layouts/AppLayout";
import ModulForm from "@/Components/ModulForm";

export default function Edit({ modul }) {
    return (
        <AppLayout>
            <h1 className="text-3xl font-bold mb-6">
                Edit Modul
            </h1>

            <ModulForm
                modul={modul}
                submitUrl={`/modul/${modul.id}`}
                method="put"
            />
        </AppLayout>
        
    );
    
}