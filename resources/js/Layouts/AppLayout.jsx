import Sidebar from "@/Components/Sidebar";

export default function AppLayout({ children }) {
    return (
        <div className="flex min-h-screen bg-slate-100">
            <Sidebar />

            <main className="flex-1 p-8">
                {children}
            </main>
        </div>
    );
}