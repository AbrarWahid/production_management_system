import { Boxes } from 'lucide-react';
import { Link } from '@inertiajs/react';

export default function GuestLayout({ children }) {
    return (
        <div className="flex min-h-screen w-full bg-slate-50">
            {/* Left Panel - Branding (Hidden on mobile) */}
            <div className="hidden w-1/2 flex-col justify-between bg-primary p-12 text-primary-foreground lg:flex relative overflow-hidden">
                <div className="absolute inset-0 bg-black/10 z-0"></div>
                <div className="relative z-10 flex items-center gap-3 font-bold text-2xl">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/20 backdrop-blur-sm">
                        <img src="/images/logo-polman.png" alt="Polman Logo" className="h-7 w-7 object-contain" />
                    </div>
                    Produksi Polman
                </div>
                <div className="relative z-10 space-y-6 max-w-lg">
                    <h1 className="text-4xl font-bold leading-tight">
                        Automate your production workflows effortlessly.
                    </h1>
                    <p className="text-lg text-primary-foreground/80">
                        Manage requests, standardize teaching aids, coordinate training, and handle certifications all in one unified platform.
                    </p>
                </div>
                <div className="relative z-10 text-sm text-primary-foreground/60">
                    &copy; {new Date().getFullYear()} Produksi Polman. All rights reserved.
                </div>
            </div>

            {/* Right Panel - Form */}
            <div className="flex w-full flex-col justify-center p-8 lg:w-1/2 lg:p-12">
                {/* Mobile Branding */}
                <div className="mb-8 flex flex-col items-center lg:hidden">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5">
                        <img src="/images/logo-polman.png" alt="Polman Logo" className="h-10 w-10 object-contain" />
                    </div>
                    <h1 className="mt-6 text-2xl font-bold tracking-tight text-slate-900">
                        Produksi Polman
                    </h1>
                </div>

                <div className="mx-auto w-full max-w-md">
                    {children}
                </div>
            </div>
        </div>
    );
}
