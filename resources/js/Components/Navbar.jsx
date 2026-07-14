import { Link } from '@inertiajs/react';

export default function Navbar() {
    return (
        <nav className="bg-white shadow px-6 py-4 flex gap-6">
            <Link href="/dashboard">Dashboard</Link>

            <Link href="/modul">
                Modul
            </Link>

            <Link href="/profile">
                Profil
            </Link>
        </nav>
    );
}