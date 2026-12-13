import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/primitives/button';
import { CalendarDays, CheckCircle2, Clock, Inbox, PlayCircle, Printer, Wrench } from 'lucide-react';
import { ConfirmDialog, DateText, DocNumber, EmptyState, PageHeader, StatusBadge } from '@/components/system';
import { getStatus } from '@/lib/status';
import { cn } from '@/lib/utils';
import { useState } from 'react';

const COLUMNS = [
    { key: 'pending', icon: Clock },
    { key: 'in_progress', icon: Wrench },
    { key: 'completed', icon: CheckCircle2 },
];

/** Only the transitions the board already offered: pending → in_progress → completed. */
const ACTIONS = {
    pending: { next: 'in_progress', label: 'Mulai Produksi', icon: PlayCircle, title: 'Mulai Produksi?', description: 'Apakah Anda yakin ingin memulai produksi untuk Job Sheet ini? Status akan berubah menjadi Sedang Diproses.' },
    in_progress: { next: 'completed', label: 'Tandai Selesai', icon: CheckCircle2, title: 'Tandai Selesai?', description: 'Apakah Anda yakin menandai produksi Job Sheet ini telah selesai?' },
};

export default function Index({ jobSheets }) {
    const { auth } = usePage().props;
    const isKetuaPpc = auth.user.role === 'ketua_ppc';
    const [pending, setPending] = useState(null);
    const [processing, setProcessing] = useState(false);

    const updateStatus = (id, newStatus, from) => {
        router.patch(route('ppc.job-sheets.status', id), {
            status: newStatus,
            from,
        }, {
            preserveScroll: true,
            onStart: () => setProcessing(true),
            onError: (errors) => { toast.error(errors.status ?? errors.from ?? 'Status produksi gagal diperbarui.'); router.reload({ only: ['jobSheets'] }); },
            onFinish: () => { setProcessing(false); setPending(null); },
        });
    };

    const handleConfirm = () => {
        if (pending && !processing) {
            updateStatus(pending.jobSheet.id, pending.action.next, pending.jobSheet.status);
        }
    };

    return (
        <AuthenticatedLayout>
            <Head title="Manajemen Produksi - Divisi" />

            <div className="mx-auto max-w-content space-y-stack px-gutter py-8">
                <PageHeader
                    eyebrow="PPC · Lantai Produksi"
                    title="Manajemen Produksi (Divisi Inhouse)"
                    description="Kelola dan pantau seluruh pergerakan Job Sheet berstatus eksekusi INHOUSE dalam papan Kanban."
                />

                <div
                    role="region"
                    aria-label="Papan Kanban produksi"
                    tabIndex={0}
                    className="-mx-gutter snap-x snap-mandatory overflow-x-auto overscroll-x-contain px-gutter pb-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/40 lg:mx-0 lg:overflow-visible lg:px-0"
                >
                    <div className="grid grid-flow-col auto-cols-[minmax(17.5rem,85%)] gap-panel-gap sm:auto-cols-[minmax(19rem,60%)] lg:grid-flow-row lg:grid-cols-3">
                        {COLUMNS.map(({ key, icon: Icon }) => {
                            const items = jobSheets.filter(js => js.status === key);
                            const title = getStatus('jobSheet', key, { audience: 'board' }).label;
                            const headingId = `kolom-${key}`;
                            return (
                                <section key={key} aria-labelledby={headingId} className="flex snap-start flex-col rounded-xl border border-line bg-canvas">
                                    <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                                        <h2 id={headingId} className="flex items-center gap-2 text-heading-3 text-ink">
                                            <Icon aria-hidden="true" className="size-5 text-signal" /> {title}
                                        </h2>
                                        <span className="numeric rounded-sm bg-surface px-2 py-0.5 text-body-sm text-ink-secondary" aria-label={`${items.length} job sheet`}>{items.length}</span>
                                    </header>
                                    <div className="flex-1 space-y-3 p-3">
                                        {items.length === 0 ? (
                                            <EmptyState variant="plain" icon={Inbox} title="Tidak ada pekerjaan" className="border-dashed bg-transparent py-8" />
                                        ) : items.map(js => {
                                            const inquiry = js.purchase_order?.quotation?.inquiry;
                                            const action = !isKetuaPpc && ACTIONS[key];
                                            return (
                                                <article key={js.id} aria-label={`Job Sheet ${js.job_sheet_number}`} className="space-y-4 rounded-lg border border-line bg-surface p-4 transition-ui hover:border-line-strong">
                                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <p className="eyebrow text-ink-muted">No. SPK</p>
                                                            <DocNumber value={js.job_sheet_number} className="text-heading-3" />
                                                        </div>
                                                        <StatusBadge domain="jobSheet" value={js.status} audience="board" />
                                                    </div>
                                                    <dl className="grid gap-2 text-body-sm">
                                                        <div className="flex justify-between gap-3"><dt className="text-ink-muted">Customer</dt><dd className="text-right font-medium text-ink">{inquiry?.customer?.name || '-'}</dd></div>
                                                        <div className="flex justify-between gap-3"><dt className="text-ink-muted">Jenis Layanan</dt><dd className="text-right text-ink">{inquiry?.request_type || '-'}</dd></div>
                                                        <div className="flex justify-between gap-3"><dt className="flex items-center gap-1.5 text-ink-muted"><CalendarDays aria-hidden="true" className="size-3.5" /> Target</dt><dd className="text-right text-ink"><DateText value={js.delivery_date} /></dd></div>
                                                    </dl>
                                                    <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                                                        <a href={route('ppc.job-sheets.print', js.id)} target="_blank" rel="noreferrer" aria-label={`Cetak Job Sheet ${js.job_sheet_number}`} className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'flex-1')}>
                                                            <Printer aria-hidden="true" /> Cetak
                                                        </a>
                                                        {action && (
                                                            <Button size="lg" className="flex-1" disabled={processing} onClick={() => setPending({ jobSheet: js, action })} aria-label={`${action.label} ${js.job_sheet_number}`}>
                                                                <action.icon aria-hidden="true" /> {action.label}
                                                            </Button>
                                                        )}
                                                        {key === 'completed' && (
                                                            <span className="flex flex-1 items-center justify-center gap-1.5 text-body-sm font-medium text-status-success-fg">
                                                                <CheckCircle2 aria-hidden="true" className="size-4" /> Produksi Rampung
                                                            </span>
                                                        )}
                                                    </div>
                                                </article>
                                            );
                                        })}
                                    </div>
                                </section>
                            );
                        })}
                    </div>
                </div>
            </div>

            <ConfirmDialog
                open={!!pending}
                onOpenChange={(open) => !open && !processing && setPending(null)}
                title={pending?.action.title}
                description={pending && <>{pending.action.description} <span className="block pt-2">Job Sheet <DocNumber value={pending.jobSheet.job_sheet_number} />.</span></>}
                loading={processing}
                onConfirm={handleConfirm}
            />
        </AuthenticatedLayout>
    );
}
