import { Head, Link } from '@inertiajs/react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, ArrowUpRight, GraduationCap, MessageSquare, Plus, Wrench } from 'lucide-react';
import { useRef, useState } from 'react';
import { buttonVariants } from '@/components/primitives/button';
import { Brand } from '@/components/shell/ShellParts';
import RfqDialog from '@/components/landing/RfqDialog';
import { ease, transition } from '@/lib/motion';
import { cn } from '@/lib/utils';

const SERVICES = [
    { id: 'Produksi Rekayasa', icon: Wrench, index: '01', description: 'Pembuatan spare part, produk rekayasa, atau manufaktur khusus sesuai desain dan kebutuhan Anda.', note: 'Dikerjakan internal atau melalui mitra vendor sesuai hasil kajian kelayakan.' },
    { id: 'Konsultasi', icon: MessageSquare, index: '02', description: 'Dapatkan solusi dan rekomendasi teknis dari tenaga ahli untuk kebutuhan desain, manufaktur, dan teknologi.', note: 'Rincian kebutuhan dan dokumen pendukung dapat dilampirkan.' },
    { id: 'Pelatihan', icon: GraduationCap, index: '03', description: 'Tingkatkan kompetensi melalui program pelatihan di bidang teknologi, manufaktur, dan keahlian terkait.', note: 'Sertakan tanggal pelaksanaan dan materi (Terms of Reference).' },
];

/** The customer journey exactly as implemented by the application's routes. */
const FLOW = [
    { title: 'Ajukan permintaan (RFQ)', body: 'Pilih layanan dan lengkapi detail kebutuhan. Akun customer dibuat sekaligus.', owner: 'Customer' },
    { title: 'Kajian kelayakan', body: 'Tim DPB meninjau permintaan dan menentukan pengerjaan internal atau melalui vendor.', owner: 'DPB' },
    { title: 'Penawaran harga', body: 'Quotation dikirim untuk Anda setujui atau tolak dengan catatan revisi.', owner: 'DPB → Customer' },
    { title: 'Purchase Order', body: 'Setelah penawaran disetujui, PO Anda tercatat dan Job Sheet (SPK) diterbitkan.', owner: 'Customer · DPB' },
    { title: 'Produksi', body: 'Pekerjaan dijalankan di lantai produksi Polman atau oleh mitra vendor.', owner: 'PPC · Logistik' },
    { title: 'Pengiriman', body: 'Surat Jalan diterbitkan dan dapat Anda unduh dari portal.', owner: 'Logistik' },
    { title: 'Tagihan & kuitansi', body: 'Invoice (termasuk tahap DP bila ada) dibayar, diverifikasi, lalu kuitansi diterbitkan.', owner: 'Finance' },
];

const INTRO_KEY = 'pms-landing-intro';

function useIntro() {
    const reduce = useReducedMotion();
    const first = useRef(null);
    if (first.current === null) {
        try {
            first.current = !reduce && !window.sessionStorage.getItem(INTRO_KEY);
            window.sessionStorage.setItem(INTRO_KEY, '1');
        } catch {
            first.current = false;
        }
    }
    return first.current;
}

const reveal = { hidden: { opacity: 0, y: 24 }, visible: { opacity: 1, y: 0, transition: transition.reveal } };
const group = { hidden: {}, visible: { transition: { staggerChildren: 0.08 } } };

function SectionHeading({ index, eyebrow, title, children }) {
    return (
        <motion.div variants={group} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-15% 0px' }} className="grid gap-6 lg:grid-cols-12 lg:items-end">
            <motion.div variants={reveal} className="lg:col-span-7">
                <p className="eyebrow mb-4 flex items-center gap-3 text-ink-muted"><span className="numeric text-signal">{index}</span><span className="h-px w-8 bg-line-strong" />{eyebrow}</p>
                <h2 className="text-display-xl text-ink">{title}</h2>
            </motion.div>
            {children && <motion.p variants={reveal} className="text-body-lg text-ink-secondary lg:col-span-4 lg:col-start-9">{children}</motion.p>}
        </motion.div>
    );
}

export default function Landing({ auth }) {
    const intro = useIntro();
    const [rfqOpen, setRfqOpen] = useState(false);
    const [requestType, setRequestType] = useState('');

    const openService = (type) => {
        setRequestType(type);
        setRfqOpen(true);
    };

    const enter = (delay) => (intro ? { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { ...transition.reveal, delay } } : {});

    return (
        <div className="relative min-h-screen overflow-x-clip bg-canvas text-ink">
            <Head title="Produksi Polman - Sistem Manajemen Produksi" />

            <a href="#konten" className="sr-only z-[60] rounded-md bg-surface px-4 py-2 text-body-sm font-medium shadow-overlay focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Lewati ke konten utama</a>

            <header className="sticky top-0 z-30 px-2 pt-2 sm:px-4 sm:pt-3">
                <nav aria-label="Navigasi utama" className="mx-auto flex h-16 max-w-[90rem] items-center gap-3 rounded-xl border border-line bg-surface/90 pr-2 pl-4 backdrop-blur-md sm:pl-5">
                    <Brand />
                    <ul className="mx-auto hidden items-center gap-1 md:flex">
                        {[['#layanan', 'Layanan'], ['#alur', 'Alur Layanan'], ['#kontak', 'Kontak']].map(([href, label]) => (
                            <li key={href}>
                                <a href={href} className="relative inline-flex min-h-11 items-center px-3 text-body-sm text-ink-secondary transition-ui outline-none after:absolute after:inset-x-3 after:bottom-2 after:h-0.5 after:origin-right after:scale-x-0 after:rounded-full after:bg-ink after:transition-transform after:duration-(--duration-base) after:ease-precise hover:text-ink hover:after:origin-left hover:after:scale-x-100 focus-visible:rounded-sm focus-visible:ring-3 focus-visible:ring-ring/40">{label}</a>
                            </li>
                        ))}
                    </ul>
                    <div className="ml-auto flex items-center gap-2 md:ml-0">
                        <Link href={auth.user ? route('dashboard') : route('login')} className={cn(buttonVariants({ size: 'lg' }), 'group/cta h-11')}>
                            {auth.user ? 'Dashboard' : 'Masuk'}
                            <ArrowRight aria-hidden="true" data-icon="inline-end" className="transition-transform duration-(--duration-base) ease-precise group-hover/cta:translate-x-0.5" />
                        </Link>
                    </div>
                </nav>
            </header>

            <main id="konten" tabIndex={-1} className="outline-none">
                <section aria-labelledby="hero-title" className="px-2 pt-3 sm:px-4">
                    <div className="relative mx-auto flex min-h-[min(46rem,calc(100svh-6rem))] max-w-[90rem] flex-col justify-end overflow-hidden rounded-xl bg-brand-deep text-ink-inverse">
                        <picture>
                            <source media="(max-width: 640px)" srcSet="/images/hero/polman-mobile-560.webp" type="image/webp" />
                            <source srcSet="/images/hero/polman-960.webp 960w, /images/hero/polman-1442.webp 1442w" sizes="(max-width: 1440px) 100vw, 1440px" type="image/webp" />
                            <img
                                src="/images/PolmanBandung.png"
                                alt="Gedung Politeknik Manufaktur Bandung"
                                width="1442"
                                height="648"
                                fetchpriority="high"
                                decoding="async"
                                className="absolute inset-0 size-full object-cover object-[50%_40%]"
                            />
                        </picture>
                        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-brand-deep via-brand-deep/70 to-brand-deep/20" />
                        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-brand-deep/80 via-transparent to-transparent" />

                        <div className="relative grid gap-8 p-5 pt-28 sm:p-8 lg:grid-cols-12 lg:items-end lg:p-12">
                            <div className="lg:col-span-8">
                                <motion.p {...enter(0.05)} className="eyebrow mb-5 flex items-center gap-3 text-ink-inverse/80">
                                    <span className="size-1.5 rounded-full bg-signal-soft" /> Unit Produksi · Politeknik Manufaktur Bandung
                                </motion.p>
                                <h1 id="hero-title" className="text-display-2xl text-balance text-ink-inverse">
                                    {['Rekayasa presisi,', 'dari permintaan', 'hingga pengiriman.'].map((line, i) => (
                                        <span key={line} className="block overflow-hidden pb-[0.08em]">
                                            <motion.span
                                                className="block"
                                                initial={intro ? { y: '105%' } : false}
                                                animate={{ y: 0 }}
                                                transition={{ duration: 0.9, ease: ease.precise, delay: 0.12 + i * 0.09 }}
                                            >
                                                {line}
                                            </motion.span>
                                        </span>
                                    ))}
                                </h1>
                            </div>

                            <motion.div {...enter(0.45)} className="space-y-4 lg:col-span-4">
                                <p className="text-body-lg text-ink-inverse/85">
                                    Layanan produksi, pelatihan, dan konsultasi untuk kebutuhan industri, pendidikan, dan pengembangan kompetensi.
                                </p>
                                <div className="flex flex-col gap-2 sm:flex-row lg:flex-col">
                                    <a href="#layanan" className={cn(buttonVariants({ size: 'lg' }), 'group/cta h-12 justify-between bg-surface px-5 text-base text-ink hover:bg-signal-tint')}>
                                        Ajukan Layanan
                                        <Plus aria-hidden="true" className="transition-transform duration-(--duration-base) ease-precise group-hover/cta:rotate-90" />
                                    </a>
                                    <a href="#alur" className={cn(buttonVariants({ variant: 'ghost', size: 'lg' }), 'h-12 justify-between px-5 text-base text-ink-inverse hover:bg-ink-inverse/10 hover:text-ink-inverse')}>
                                        Lihat alur layanan <ArrowRight aria-hidden="true" />
                                    </a>
                                </div>
                            </motion.div>
                        </div>
                    </div>
                </section>

                <section className="mx-auto max-w-[90rem] px-gutter py-section">
                    <motion.p variants={reveal} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-15% 0px' }} className="max-w-5xl text-display-lg text-balance text-ink">
                        Satu portal untuk mengajukan kebutuhan, menyetujui penawaran, memantau produksi, hingga menerima surat jalan dan kuitansi — <span className="text-ink-muted">tanpa kehilangan jejak dokumen.</span>
                    </motion.p>
                </section>

                <section id="layanan" aria-labelledby="layanan-title" className="mx-auto max-w-[90rem] scroll-mt-24 px-gutter pb-section">
                    <SectionHeading index="01" eyebrow="Layanan" title={<span id="layanan-title">Pilih jalur layanan yang Anda butuhkan.</span>}>
                        Setiap pengajuan langsung masuk ke tim DPB Polman untuk dikaji kelayakannya.
                    </SectionHeading>

                    <motion.ul variants={group} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-10% 0px' }} className="mt-12 grid gap-panel-gap lg:grid-cols-3">
                        {SERVICES.map(({ id, icon: Icon, index, description, note }, i) => (
                            <motion.li key={id} variants={reveal} className={cn(i === 0 && 'lg:row-span-2')}>
                                <button
                                    type="button"
                                    onClick={() => openService(id)}
                                    className={cn(
                                        'group/card relative flex h-full w-full flex-col justify-between gap-10 overflow-hidden rounded-xl p-6 text-left transition-ui outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-8',
                                        i === 0 ? 'min-h-[26rem] bg-brand text-ink-inverse' : 'min-h-64 border border-line bg-surface text-ink hover:border-line-strong'
                                    )}
                                >
                                    <span className="flex items-start justify-between gap-4">
                                        <span className={cn('numeric text-body-sm', i === 0 ? 'text-ink-inverse/70' : 'text-ink-muted')}>{index}</span>
                                        <span className={cn('relative inline-flex size-11 items-center justify-center overflow-hidden rounded-md', i === 0 ? 'bg-surface text-brand' : 'bg-signal text-signal-foreground')}>
                                            <Plus aria-hidden="true" className="size-5 transition-transform duration-(--duration-base) ease-precise group-hover/card:-translate-y-8 group-hover/card:rotate-90" />
                                            <ArrowUpRight aria-hidden="true" className="absolute size-5 translate-y-8 transition-transform duration-(--duration-base) ease-precise group-hover/card:translate-y-0" />
                                        </span>
                                    </span>
                                    <span className="space-y-3">
                                        <Icon aria-hidden="true" className={cn('size-7', i === 0 ? 'text-signal-soft' : 'text-signal')} />
                                        <span className={cn('block', i === 0 ? 'text-display-lg' : 'text-heading-1')}>{id}</span>
                                        <span className={cn('block max-w-md text-body', i === 0 ? 'text-ink-inverse/85' : 'text-ink-secondary')}>{description}</span>
                                        <span className={cn('block text-body-sm', i === 0 ? 'text-ink-inverse/70' : 'text-ink-muted')}>{note}</span>
                                        <span className={cn('inline-flex items-center gap-2 pt-2 text-body-sm font-medium', i === 0 ? 'text-ink-inverse' : 'text-signal')}>
                                            Ajukan {id} <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-(--duration-base) ease-precise group-hover/card:translate-x-1" />
                                        </span>
                                    </span>
                                </button>
                            </motion.li>
                        ))}
                    </motion.ul>
                </section>

                <section id="alur" aria-labelledby="alur-title" className="scroll-mt-24 bg-surface py-section">
                    <div className="mx-auto max-w-[90rem] px-gutter">
                        <SectionHeading index="02" eyebrow="Alur Layanan" title={<span id="alur-title">Tujuh tahap yang dapat Anda pantau dari portal.</span>}>
                            Tahapan ini mengikuti proses yang berjalan di sistem: dari RFQ, penawaran, produksi, hingga kuitansi.
                        </SectionHeading>

                        <motion.ol variants={group} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-10% 0px' }} className="mt-14 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
                            {FLOW.map((step, i) => (
                                <motion.li key={step.title} variants={reveal} className={cn('flex min-h-56 flex-col justify-between gap-8 bg-canvas p-6', i === FLOW.length - 1 && 'sm:col-span-2 lg:col-span-1')}>
                                    <span className="flex items-center justify-between">
                                        <span className="numeric text-display-lg text-signal">{String(i + 1).padStart(2, '0')}</span>
                                        <span className="eyebrow text-ink-muted">{step.owner}</span>
                                    </span>
                                    <span className="space-y-2">
                                        <span className="block text-heading-3 text-ink">{step.title}</span>
                                        <span className="block text-body-sm text-ink-secondary">{step.body}</span>
                                    </span>
                                </motion.li>
                            ))}
                            <li className="hidden flex-col justify-between gap-6 bg-signal p-6 text-signal-foreground lg:flex">
                                <span className="eyebrow text-signal-foreground/80">Mulai sekarang</span>
                                <a href="#layanan" className="group/cta inline-flex items-center justify-between gap-3 rounded-md text-heading-2 outline-none focus-visible:ring-3 focus-visible:ring-surface/60">
                                    Ajukan layanan <ArrowUpRight aria-hidden="true" className="size-6 transition-transform duration-(--duration-base) ease-precise group-hover/cta:-translate-y-1 group-hover/cta:translate-x-1" />
                                </a>
                            </li>
                        </motion.ol>
                    </div>
                </section>

                <section aria-labelledby="cta-title" className="mx-auto max-w-[90rem] px-gutter py-section">
                    <div className="grid gap-8 rounded-xl bg-gradient-to-br from-signal to-brand p-8 text-ink-inverse sm:p-12 lg:grid-cols-12 lg:items-end">
                        <div className="lg:col-span-8">
                            <p className="eyebrow mb-4 text-ink-inverse/80"><span className="numeric">03</span> · Sudah punya akun?</p>
                            <h2 id="cta-title" className="text-display-xl text-balance">Pantau penawaran, PO, dan tagihan Anda.</h2>
                        </div>
                        <div className="lg:col-span-4">
                            <Link href={auth.user ? route('dashboard') : route('login')} className={cn(buttonVariants({ size: 'lg' }), 'group/cta h-12 w-full justify-between bg-surface px-5 text-base text-ink hover:bg-signal-tint')}>
                                {auth.user ? 'Buka Dashboard' : 'Masuk ke Portal'} <ArrowRight aria-hidden="true" className="transition-transform duration-(--duration-base) group-hover/cta:translate-x-1" />
                            </Link>
                        </div>
                    </div>
                </section>
            </main>

            <footer id="kontak" className="scroll-mt-24 bg-brand-deep text-ink-inverse">
                <div className="mx-auto grid max-w-[90rem] gap-10 px-gutter pt-16 pb-10 md:grid-cols-12">
                    <div className="space-y-5 md:col-span-5">
                        <img src="/images/logo-banner.png" alt="Politeknik Manufaktur Bandung" loading="lazy" className="h-14 w-auto object-contain object-left" />
                        <p className="max-w-sm text-body-sm text-ink-inverse/75">Sistem manajemen produksi untuk layanan produksi rekayasa, konsultasi, dan pelatihan.</p>
                    </div>
                    <div className="space-y-3 md:col-span-4">
                        <h2 className="eyebrow text-ink-inverse/70">Alamat Kampus</h2>
                        <address className="space-y-1 text-body-sm not-italic text-ink-inverse/90">
                            <p>Jl. Kanayakan No. 21, Dago, Kecamatan Coblong</p>
                            <p>Kota Bandung, Jawa Barat 40135</p>
                            <p>Telepon: (022) 2500241</p>
                            <p>Surel: sekretariat@polman-bandung.ac.id</p>
                        </address>
                    </div>
                    <nav aria-label="Tautan footer" className="space-y-3 md:col-span-3">
                        <h2 className="eyebrow text-ink-inverse/70">Navigasi</h2>
                        <ul className="space-y-1 text-body-sm">
                            {[['#layanan', 'Layanan'], ['#alur', 'Alur Layanan']].map(([href, label]) => (
                                <li key={href}><a href={href} className="inline-flex min-h-11 items-center text-ink-inverse/90 underline-offset-4 hover:underline">{label}</a></li>
                            ))}
                            <li><Link href={auth.user ? route('dashboard') : route('login')} className="inline-flex min-h-11 items-center text-ink-inverse/90 underline-offset-4 hover:underline">{auth.user ? 'Dashboard' : 'Masuk'}</Link></li>
                        </ul>
                    </nav>
                </div>
                <div className="mx-auto flex max-w-[90rem] flex-col gap-4 border-t border-ink-inverse/15 px-gutter py-8 md:flex-row md:items-end md:justify-between">
                    <p className="text-display-lg leading-none text-ink-inverse">Produksi Polman</p>
                    <p className="text-caption text-ink-inverse/70">© 2024 Politeknik Manufaktur Bandung. All rights reserved.</p>
                </div>
            </footer>

            <RfqDialog open={rfqOpen} onOpenChange={setRfqOpen} requestType={requestType} />
        </div>
    );
}
