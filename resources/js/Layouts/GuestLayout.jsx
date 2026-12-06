import { Link } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { Brand } from '@/components/shell/ShellParts';

const POINTS = ['Ajukan kebutuhan produksi, konsultasi, atau pelatihan', 'Setujui penawaran dan pantau progres pesanan', 'Unduh surat jalan, invoice, dan kuitansi'];

/** One layout for all six authentication pages: form column + inset media panel. */
export default function GuestLayout({ children }) {
    return (
        <div className="min-h-screen bg-canvas p-2 sm:p-3">
            <div className="grid min-h-[calc(100vh-1rem)] gap-2 sm:min-h-[calc(100vh-1.5rem)] sm:gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
                <div className="flex flex-col rounded-xl border border-line bg-surface">
                    <header className="flex items-center justify-between gap-3 p-4 sm:p-6">
                        <Brand />
                        <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-body-sm text-ink-secondary transition-ui outline-none hover:bg-surface-sunken hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/40">
                            <ArrowLeft aria-hidden="true" className="size-4" /> Beranda
                        </Link>
                    </header>
                    <main className="flex flex-1 items-center px-5 py-8 sm:px-10">
                        <div className="mx-auto w-full max-w-md space-y-8">{children}</div>
                    </main>
                    <footer className="p-4 text-caption text-ink-muted sm:p-6">© {new Date().getFullYear()} Produksi Polman · Politeknik Manufaktur Bandung</footer>
                </div>

                <aside aria-label="Tentang portal" className="relative hidden overflow-hidden rounded-xl bg-brand-deep text-ink-inverse lg:flex lg:flex-col lg:justify-end">
                    <picture>
                        <source srcSet="/images/hero/polman-960.webp 960w, /images/hero/polman-1442.webp 1442w" sizes="50vw" type="image/webp" />
                        <img src="/images/PolmanBandung.png" alt="" width="1442" height="648" decoding="async" className="absolute inset-0 size-full object-cover object-[40%_40%]" />
                    </picture>
                    <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-brand-deep via-brand-deep/75 to-brand-deep/10" />
                    <div className="relative space-y-8 p-10 xl:p-14">
                        <p className="eyebrow text-ink-inverse/75">Portal Layanan Produksi Polman</p>
                        <p className="text-display-xl text-balance">Satu akun untuk seluruh perjalanan pesanan Anda.</p>
                        <ol className="grid gap-px overflow-hidden rounded-lg border border-ink-inverse/15 bg-ink-inverse/15 xl:grid-cols-3">
                            {POINTS.map((point, i) => (
                                <li key={point} className="space-y-3 bg-brand-deep/70 p-4 backdrop-blur-sm">
                                    <span className="numeric block text-body-sm text-signal-soft">{String(i + 1).padStart(2, '0')}</span>
                                    <span className="block text-body-sm text-ink-inverse/90">{point}</span>
                                </li>
                            ))}
                        </ol>
                    </div>
                </aside>
            </div>
        </div>
    );
}
