import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head } from '@inertiajs/react';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, ClipboardList, FileText, Inbox, Printer, Receipt, Search, Trash2, Wallet } from 'lucide-react';
import { Button } from '@/components/primitives/button';
import { Badge } from '@/components/primitives/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/primitives/card';
import { Input } from '@/components/primitives/input';
import { Label } from '@/components/primitives/label';
import { Textarea } from '@/components/primitives/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/primitives/select';
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from '@/components/primitives/popover';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/primitives/table';
import {
    ConfirmDialog, CtaButton, DateText, DocNumber, EmptyState, Money, PageHeader, ProcessRail,
    QueueRow, SearchField, Section, SegmentedFilter, StatCard, StatusBadge,
} from '@/components/system';
import { STATUS } from '@/lib/status';
import { PRODUCTION_FLOW } from '@/lib/flow';
import { variants } from '@/lib/motion';

const SECTIONS = [
    ['tipografi', 'Tipografi'], ['warna', 'Warna'], ['tombol', 'Tombol'], ['input', 'Input'], ['kartu', 'Kartu'],
    ['tabel', 'Tabel'], ['status', 'Status'], ['dialog', 'Dialog'], ['kosong', 'Empty state'], ['loading', 'Loading'],
    ['motion', 'Motion'], ['responsif', 'Responsif'],
];

const TYPE_SCALE = [
    ['text-display-2xl', 'Display 2XL · hero', 'Presisi produksi'],
    ['text-display-xl', 'Display XL · section expressive', 'Dari permintaan ke pengiriman'],
    ['text-display-lg', 'Display LG · pernyataan & angka', '1.248 komponen'],
    ['text-heading-1', 'Heading 1 · judul halaman', 'Invoice'],
    ['text-heading-2', 'Heading 2 · judul section', 'Antrean Invoice'],
    ['text-heading-3', 'Heading 3 · judul kartu', 'Produksi Rekayasa'],
    ['text-body-lg', 'Body LG', 'Kelola dan pantau seluruh proses layanan secara terintegrasi.'],
    ['text-body', 'Body', 'Kelola dan pantau seluruh proses layanan secara terintegrasi.'],
    ['text-body-sm', 'Body SM · tabel & meta', 'Ref DO: DO26.0001 · Ref PO: PO/STM/2026/0113'],
    ['text-caption', 'Caption', 'Terakhir diperbarui 1 Des 2026'],
];

const SWATCHES = {
    Netral: [['canvas', '#F5F5F7'], ['surface', '#FFFFFF'], ['surface-sunken', '#EDEDF0'], ['line', '#E3E3E8'], ['line-strong', '#C9C9D1'], ['ink', '#111111'], ['ink-secondary', '#3A3A40'], ['ink-muted', '#6B6B73'], ['ink-subtle', '#9A9AA3']],
    'Aksi (signal)': [['signal', '#1F4FCC'], ['signal-hover', '#183FA6'], ['signal-pressed', '#143388'], ['signal-soft', '#DCE4FC'], ['signal-tint', '#EEF2FF']],
    'Brand Polman': [['brand', '#003780'], ['brand-strong', '#002A63'], ['brand-deep', '#001A3D']],
};

const TONES = ['neutral', 'info', 'warning', 'success', 'danger'];

const SAMPLE_INVOICES = [
    { id: 1, customer: 'Siti Nurhaliza', number: 'Inv-26.11.0004', doNumber: 'DO26.0005', total: 14208000, status: 'paid', date: '2026-11-20' },
    { id: 2, customer: 'Rahmat Hidayat', number: 'Inv-26.11.0002', doNumber: 'DO26.0003', total: 6526800, status: 'pending_verification', date: '2026-11-17' },
    { id: 3, customer: 'Rahmat Hidayat', number: 'Inv-26.11.0001', doNumber: 'DO26.0002', total: 9013200, status: 'unpaid', date: '2026-11-16' },
];

function Swatch({ name, hex }) {
    return (
        <div className="flex items-center gap-3">
            <span className="size-10 shrink-0 rounded-md border border-line" style={{ backgroundColor: hex }} />
            <div className="min-w-0">
                <p className="text-body-sm font-medium text-ink">{name}</p>
                <p className="doc-number text-caption text-ink-muted">{hex}</p>
            </div>
        </div>
    );
}

function Demo({ title, children, className = '' }) {
    return (
        <div className={`relative space-y-3 rounded-lg border border-line bg-surface p-5 ${className}`}>
            <p className="eyebrow text-ink-muted">{title}</p>
            {children}
        </div>
    );
}

export default function DesignSystem() {
    const [filter, setFilter] = useState('all');
    const [query, setQuery] = useState('');
    const [selectValue, setSelectValue] = useState('Transfer');
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [dangerOpen, setDangerOpen] = useState(false);
    const [lastAction, setLastAction] = useState('Belum ada aksi.');
    const [replay, setReplay] = useState(0);
    const [step, setStep] = useState(3);
    const [loading, setLoading] = useState(false);

    const filtered = SAMPLE_INVOICES.filter((invoice) =>
        (filter === 'all' || (filter === 'paid' ? invoice.status === 'paid' : invoice.status !== 'paid'))
        && `${invoice.number} ${invoice.customer}`.toLowerCase().includes(query.toLowerCase()));

    const simulateLoading = () => {
        setLoading(true);
        setTimeout(() => setLoading(false), 1500);
    };

    return (
        <AuthenticatedLayout>
            <Head title="Design System" />

            <div className="mx-auto max-w-content space-y-stack px-gutter py-8">
                <PageHeader
                    eyebrow="Internal · local/testing"
                    title="Engineered Clarity — Design System"
                    description="Galeri komponen reusable Production Management System. Semua data di halaman ini adalah contoh statis; tidak ada aksi yang mengirim data ke server."
                />

                <nav aria-label="Daftar isi galeri" className="flex flex-wrap gap-2">
                    {SECTIONS.map(([id, label]) => (
                        <a key={id} href={`#${id}`} className="rounded-sm border border-line bg-surface px-3 py-1.5 text-body-sm text-ink-secondary transition-ui hover:border-line-strong hover:text-ink focus-visible:focus-ring">
                            {label}
                        </a>
                    ))}
                </nav>

                <Section title="Tipografi" description="Geist Variable untuk UI/display, Geist Mono untuk nomor dokumen & data." className="scroll-mt-6" >
                    <div id="tipografi" className="divide-y divide-line rounded-lg border border-line bg-surface">
                        {TYPE_SCALE.map(([cls, label, sample]) => (
                            <div key={cls} className="grid gap-2 p-5 md:grid-cols-[220px_1fr] md:items-baseline">
                                <p className="doc-number text-caption text-ink-muted">{cls}<span className="block font-sans text-ink-muted">{label}</span></p>
                                <p className={`${cls} text-ink`}>{sample}</p>
                            </div>
                        ))}
                        <div className="grid gap-2 p-5 md:grid-cols-[220px_1fr] md:items-baseline">
                            <p className="doc-number text-caption text-ink-muted">eyebrow · doc-number</p>
                            <p className="flex flex-wrap items-center gap-4"><span className="eyebrow text-ink-muted">No. SPK</span><span className="doc-number text-ink">PO26.0.0008</span><Money value={14208000} className="font-medium" /></p>
                        </div>
                    </div>
                </Section>

                <Section title="Warna" description="Satu warna aksi (#1F4FCC), identitas Polman (#003780), netral grafit, dan 5 tone status.">
                    <div id="warna" className="grid gap-panel-gap lg:grid-cols-3">
                        {Object.entries(SWATCHES).map(([group, items]) => (
                            <Demo key={group} title={group}>
                                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">{items.map(([name, hex]) => <Swatch key={name} name={name} hex={hex} />)}</div>
                            </Demo>
                        ))}
                    </div>
                    <Demo title="Tone status (bg · teks · dot)">
                        <div className="flex flex-wrap gap-2">{TONES.map((tone) => <Badge key={tone} tone={tone} dot>{tone}</Badge>)}</div>
                    </Demo>
                </Section>

                <Section title="Tombol" description="Varian, ukuran, dan state. Fokus keyboard selalu terlihat.">
                    <div id="tombol" className="grid gap-panel-gap lg:grid-cols-2">
                        <Demo title="Varian">
                            <div className="flex flex-wrap gap-2">
                                <Button>Default</Button>
                                <Button variant="brand">Brand</Button>
                                <Button variant="outline">Outline</Button>
                                <Button variant="secondary">Secondary</Button>
                                <Button variant="subtle">Subtle</Button>
                                <Button variant="ghost">Ghost</Button>
                                <Button variant="destructive">Destructive</Button>
                                <Button variant="danger">Danger</Button>
                                <Button variant="link">Link</Button>
                            </div>
                        </Demo>
                        <Demo title="Ukuran & ikon">
                            <div className="flex flex-wrap items-center gap-2">
                                <Button size="xs">XS</Button>
                                <Button size="sm">Small</Button>
                                <Button>Default</Button>
                                <Button size="lg">Large <ArrowRight data-icon="inline-end" /></Button>
                                <Button size="icon" variant="outline" aria-label="Cetak dokumen"><Printer /></Button>
                                <Button size="icon-sm" variant="ghost" aria-label="Hapus"><Trash2 /></Button>
                            </div>
                        </Demo>
                        <Demo title="State">
                            <div className="flex flex-wrap gap-2">
                                <Button disabled>Disabled</Button>
                                <Button variant="outline" disabled>Disabled</Button>
                                <Button loading>Memproses...</Button>
                                <Button variant="outline" loading={loading} onClick={simulateLoading}>{loading ? 'Menyimpan...' : 'Simulasikan loading'}</Button>
                            </div>
                        </Demo>
                        <Demo title="CTA expressive (hover / fokus)">
                            <CtaButton>Ajukan Layanan</CtaButton>
                        </Demo>
                    </div>
                </Section>

                <Section title="Input & validasi">
                    <form id="input" onSubmit={(event) => event.preventDefault()} className="grid gap-panel-gap lg:grid-cols-2" noValidate>
                        <Demo title="Field teks">
                            <div className="space-y-2">
                                <Label htmlFor="ds-name">Nama Pemesan</Label>
                                <Input id="ds-name" placeholder="Masukkan nama" aria-describedby="ds-name-help" />
                                <p id="ds-name-help" className="text-caption text-ink-muted">Sesuai nama pada PO customer.</p>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="ds-email">Email (invalid)</Label>
                                <Input id="ds-email" defaultValue="customer@" aria-invalid="true" aria-describedby="ds-email-error" />
                                <p id="ds-email-error" className="text-caption text-status-danger-fg">Format email tidak valid.</p>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-2"><Label htmlFor="ds-disabled">Disabled</Label><Input id="ds-disabled" disabled defaultValue="Tidak dapat diubah" /></div>
                                <div className="space-y-2"><Label htmlFor="ds-readonly">Read-only</Label><Input id="ds-readonly" readOnly defaultValue="Q26.0001" /></div>
                            </div>
                        </Demo>
                        <Demo title="Select, textarea, pencarian">
                            <div className="space-y-2">
                                <Label id="ds-payment-label">Metode Pembayaran</Label>
                                <Select value={selectValue} onValueChange={setSelectValue}>
                                    <SelectTrigger className="w-full" aria-labelledby="ds-payment-label"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Transfer">Transfer Bank</SelectItem>
                                        <SelectItem value="COD">COD</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="ds-notes">Keterangan</Label>
                                <Textarea id="ds-notes" placeholder="Toleransi, material, finishing..." />
                            </div>
                            <SearchField value={query} onChange={setQuery} label="Cari invoice" placeholder="Cari No. Invoice/Customer..." className="sm:w-full" />
                        </Demo>
                    </form>
                </Section>

                <Section title="Kartu">
                    <div id="kartu" className="space-y-panel-gap">
                        <div className="grid gap-panel-gap md:grid-cols-3">
                            <StatCard key={`a${replay}`} index="01" label="Antrean Invoice" value={12} description="DO terbit yang belum dibuatkan Invoice" icon={FileText} tone="warning" />
                            <StatCard key={`b${replay}`} index="02" label="Verifikasi Pembayaran" value={4} description="Menunggu pengecekan bukti bayar" icon={Receipt} tone="info" />
                            <StatCard key={`c${replay}`} index="03" label="Tagihan Vendor" value={1250} description="Contoh angka besar (format id-ID)" icon={Wallet} tone="success" />
                        </div>
                        <div className="grid gap-panel-gap md:grid-cols-2">
                            <Card>
                                <CardHeader><CardTitle className="text-heading-3">Card</CardTitle><CardDescription>Permukaan putih, garis tipis, elevasi datar.</CardDescription></CardHeader>
                                <CardContent className="text-body-sm text-ink-secondary">Dipakai untuk mengelompokkan informasi terkait.</CardContent>
                            </Card>
                            <QueueRow
                                eyebrow="Rahmat Hidayat"
                                meta={['Ref DO: DO26.0001', 'Ref PO: PO/STM/2026/0113']}
                                title="Produksi Rekayasa"
                                description="Perlakuan Panas Hardening Pisau Potong"
                                actions={<><Button size="icon" variant="outline" aria-label="Lihat surat jalan"><Printer /></Button><Button>Buat Invoice <ArrowRight data-icon="inline-end" /></Button></>}
                            />
                        </div>
                    </div>
                </Section>

                <Section
                    title="Tabel"
                    description="Header sticky, kepadatan compact, nominal rata kanan, nomor dokumen mono."
                    actions={<SegmentedFilter label="Filter status contoh" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Semua', count: SAMPLE_INVOICES.length }, { value: 'open', label: 'Belum Lunas', count: 2 }, { value: 'paid', label: 'Lunas', count: 1 }]} />}
                >
                    <div id="tabel" className="overflow-hidden rounded-lg border border-line bg-surface">
                        {filtered.length === 0 ? (
                            <EmptyState variant="plain" icon={Search} title="Tidak ada hasil" description="Ubah kata kunci atau filter." className="border-0" />
                        ) : (
                            <Table stickyHeader density="compact" containerClassName="max-h-64">
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Customer</TableHead><TableHead>No Invoice</TableHead><TableHead>No DO</TableHead>
                                        <TableHead>Tanggal</TableHead><TableHead className="text-right">Grand Total</TableHead><TableHead>Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filtered.map((invoice) => (
                                        <TableRow key={invoice.id}>
                                            <TableCell className="font-medium">{invoice.customer}</TableCell>
                                            <TableCell><DocNumber value={invoice.number} /></TableCell>
                                            <TableCell><DocNumber value={invoice.doNumber} className="text-ink-muted" /></TableCell>
                                            <TableCell><DateText value={invoice.date} /></TableCell>
                                            <TableCell className="text-right font-medium"><Money value={invoice.total} /></TableCell>
                                            <TableCell><StatusBadge domain="invoice" value={invoice.status} /></TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </div>
                </Section>

                <Section title="Status badge" description="Label diambil dari lib/status.js — sama persis dengan label yang tampil di halaman saat ini.">
                    <div id="status" className="grid gap-panel-gap md:grid-cols-2 xl:grid-cols-3">
                        {Object.entries(STATUS).map(([domain, values]) => (
                            <Demo key={domain} title={domain}>
                                <ul className="space-y-2">
                                    {Object.keys(values).map((value) => (
                                        <li key={value} className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="doc-number text-caption text-ink-muted">{value}</span>
                                            <span className="flex flex-wrap gap-1.5">
                                                <StatusBadge domain={domain} value={value} audience="internal" />
                                                {values[value].label.customer && <StatusBadge domain={domain} value={value} audience="customer" context={{ hasDownPayment: true }} dot={false} />}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </Demo>
                        ))}
                    </div>
                </Section>

                <Section title="Dialog & popover">
                    <div id="dialog" className="space-y-3">
                        <div className="flex flex-wrap gap-2">
                            <Button onClick={() => setConfirmOpen(true)}>Buka konfirmasi</Button>
                            <Button variant="destructive" onClick={() => setDangerOpen(true)}>Konfirmasi berbahaya</Button>
                            <Popover>
                                <PopoverTrigger render={<Button variant="outline" />}>Buka popover</PopoverTrigger>
                                <PopoverContent>
                                    <PopoverHeader><PopoverTitle>Ref Dokumen</PopoverTitle><PopoverDescription>Popover untuk info singkat, bukan aksi utama.</PopoverDescription></PopoverHeader>
                                    <p className="doc-number text-body-sm">DO26.0004 · Inv-26.11.0003</p>
                                </PopoverContent>
                            </Popover>
                        </div>
                        <p role="status" className="text-body-sm text-ink-muted">Aksi terakhir: {lastAction}</p>
                    </div>
                    <ConfirmDialog
                        open={confirmOpen}
                        onOpenChange={setConfirmOpen}
                        title="Mulai Produksi?"
                        description="Status Job Sheet akan berubah menjadi Sedang Diproses. (Contoh — tidak mengirim data.)"
                        onConfirm={() => { setLastAction('Konfirmasi disetujui.'); setConfirmOpen(false); }}
                    />
                    <ConfirmDialog
                        open={dangerOpen}
                        onOpenChange={setDangerOpen}
                        tone="danger"
                        title="Hapus Inquiry Ini?"
                        description="Tindakan ini permanen dan tidak dapat dibatalkan. (Contoh — tidak menghapus data.)"
                        confirmLabel="Ya, Hapus"
                        onConfirm={() => { setLastAction('Penghapusan disimulasikan.'); setDangerOpen(false); }}
                    />
                </Section>

                <Section title="Empty state">
                    <div id="kosong" className="grid gap-panel-gap md:grid-cols-2">
                        <EmptyState icon={Inbox} title="Belum ada Pesanan yang siap dibuatkan Invoice." description="Antrean akan terisi setelah Surat Jalan diterbitkan." />
                        <EmptyState variant="plain" icon={ClipboardList} title="Belum ada riwayat Inquiry" action={<Button variant="outline">Ajukan Layanan</Button>} />
                    </div>
                </Section>

                <Section title="Loading">
                    <div id="loading" className="grid gap-panel-gap md:grid-cols-2">
                        <Demo title="Skeleton baris tabel">
                            <div className="space-y-2" aria-hidden="true">
                                {[0, 1, 2].map((row) => <div key={row} className="h-9 animate-pulse rounded-sm bg-surface-sunken" />)}
                            </div>
                            <p className="sr-only" role="status">Memuat data...</p>
                        </Demo>
                        <Demo title="Tombol & indikator">
                            <div className="flex flex-wrap gap-2"><Button loading>Menyimpan...</Button><Button variant="outline" loading>Mencetak...</Button></div>
                        </Demo>
                    </div>
                </Section>

                <Section title="Motion" description="Kurva ease-precise. Operational ≤ 320 ms; expressive 800 ms. Dihormati: prefers-reduced-motion.">
                    <div id="motion" className="grid gap-panel-gap lg:grid-cols-2">
                        <Demo title="Hitung naik StatCard">
                            <Button variant="outline" onClick={() => setReplay((value) => value + 1)}>Putar ulang angka</Button>
                        </Demo>
                        <Demo title="Reveal bertahap (expressive)">
                            <motion.ul key={replay} initial="hidden" animate="visible" variants={variants.stagger('expressive')} className="flex flex-wrap gap-2">
                                {['Inquiry', 'Quotation', 'Job Sheet', 'Surat Jalan'].map((item) => (
                                    <motion.li key={item} variants={variants.fadeUp('expressive')} className="rounded-sm bg-surface-sunken px-3 py-1.5 text-body-sm">{item}</motion.li>
                                ))}
                            </motion.ul>
                        </Demo>
                        <Demo title="ProcessRail" className="lg:col-span-2">
                            <ProcessRail steps={PRODUCTION_FLOW} current={PRODUCTION_FLOW[step].key} label="Alur produksi (contoh)" />
                            <div className="flex gap-2">
                                <Button variant="outline" size="sm" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>Tahap sebelumnya</Button>
                                <Button variant="outline" size="sm" disabled={step === PRODUCTION_FLOW.length - 1} onClick={() => setStep((s) => s + 1)}>Tahap berikutnya</Button>
                            </div>
                        </Demo>
                    </div>
                </Section>

                <Section title="Responsif" description="Breakpoint utama 640 / 768 / 1024 px. Tabel menggulir horizontal di dalam kontainernya, bukan seluruh halaman.">
                    <div id="responsif" className="space-y-panel-gap">
                        <Demo title="Breakpoint aktif">
                            <p className="text-heading-3 text-ink" aria-live="polite">
                                <span className="sm:hidden">Mobile (&lt; 640 px)</span>
                                <span className="hidden sm:inline md:hidden">Small (≥ 640 px)</span>
                                <span className="hidden md:inline lg:hidden">Tablet (≥ 768 px)</span>
                                <span className="hidden lg:inline">Desktop (≥ 1024 px)</span>
                            </p>
                        </Demo>
                        <div className="grid grid-cols-1 gap-panel-gap sm:grid-cols-2 lg:grid-cols-4">
                            {['01', '02', '03', '04'].map((item) => (
                                <div key={item} className="rounded-lg border border-line bg-surface p-5 transition-ui hover:-translate-y-0.5 hover:border-line-strong">
                                    <p className="doc-number text-caption text-ink-muted">{item}</p>
                                    <p className="text-heading-3 text-ink">Kolom grid</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </Section>
            </div>
        </AuthenticatedLayout>
    );
}
