import Sidebar from "@/Components/Sidebar";

export default function AppLayout({ children }) {
    return (
        <div className="flex min-h-screen bg-slate-50">
            <Sidebar />

            <main className="flex-1 p-6 md:p-10">{children}</main>
        </div>
    );
}