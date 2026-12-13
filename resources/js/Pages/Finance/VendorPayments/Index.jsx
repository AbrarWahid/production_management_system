import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm, usePage } from '@inertiajs/react';
import { Button } from '@/components/primitives/button';
import { CheckCircle2, History, SearchX, Wallet } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/primitives/table';
import { ConfirmDialog, DocNumber, EmptyState, Money, PageHeader, QueueRow, SearchField, Section, StatusBadge } from '@/components/system';
import { useState } from 'react';

export default function Index({ vendorPayments }) {
    const { auth } = usePage().props;
    const isKetuaFinance = auth.user.role === 'ketua_finance';
    const { patch, processing } = useForm();
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedPayment, setSelectedPayment] = useState(null);

    const pendingPayments = vendorPayments.filter(payment => payment.payment_status === 'unpaid');
    const completedPayments = vendorPayments.filter(payment => payment.payment_status === 'paid');

    const filteredCompleted = completedPayments.filter(payment => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (payment.vendor?.name || '').toLowerCase().includes(q) ||
               (payment.po_number || '').toLowerCase().includes(q) ||
               (payment.job_sheet?.job_sheet_number || '').toLowerCase().includes(q);
    });

    const pendingTotal = pendingPayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);

    const handleConfirmPay = () => {
        if (!selectedPayment || processing) return;
        patch(route('finance.vendor-payments.pay', selectedPayment.id), {
            onSuccess: () => setSelectedPayment(null),
        });
    };

    return (
        <AuthenticatedLayout>
            <Head title="Pembayaran Vendor" />

            <div className="mx-auto max-w-content space-y-stack px-gutter py-8">
                <PageHeader
                    eyebrow="Finance"
                    title="Pembayaran Vendor"
                    description="Lunasi tagihan PO vendor yang barangnya telah diterima Logistik."
                />

                <Section
                    title="Antrean Pembayaran"
                    icon={Wallet}
                    description={pendingPayments.length > 0
                        ? <>{pendingPayments.length} tagihan belum dibayar · total <Money value={pendingTotal} className="font-medium text-ink" /></>
                        : 'Tidak ada tagihan vendor yang menunggu.'}
                >
                    {pendingPayments.length === 0 ? (
                        <EmptyState icon={Wallet} title="Belum ada Pembayaran Vendor yang perlu diproses." />
                    ) : (
                        <div className="space-y-3">
                            {pendingPayments.map(payment => (
                                <QueueRow
                                    key={payment.id}
                                    eyebrow={payment.vendor?.name}
                                    status={<StatusBadge domain="vendorPayment" value={payment.payment_status} />}
                                    meta={[
                                        <>PO Vendor: <DocNumber value={payment.po_number} /></>,
                                        <>Job Sheet: <DocNumber value={payment.job_sheet?.job_sheet_number} /></>,
                                    ]}
                                    title={<Money value={payment.amount} />}
                                    description="Nilai Tagihan"
                                    actions={!isKetuaFinance && (
                                        <Button size="lg" loading={processing && selectedPayment?.id === payment.id} disabled={processing} onClick={() => setSelectedPayment(payment)}>
                                            {!(processing && selectedPayment?.id === payment.id) && <CheckCircle2 aria-hidden="true" />}
                                            Tandai Lunas
                                        </Button>
                                    )}
                                />
                            ))}
                        </div>
                    )}
                </Section>

                <Section
                    title="Riwayat Pembayaran"
                    icon={History}
                    actions={<SearchField value={searchQuery} onChange={setSearchQuery} label="Cari pembayaran vendor" placeholder="Cari Vendor/PO/Job Sheet..." />}
                >
                    {completedPayments.length === 0 ? (
                        <EmptyState icon={History} title="Belum ada riwayat pembayaran." />
                    ) : filteredCompleted.length === 0 ? (
                        <EmptyState variant="plain" icon={SearchX} title="Tidak ditemukan riwayat pembayaran untuk pencarian tersebut." />
                    ) : (
                        <div className="overflow-hidden rounded-lg border border-line bg-surface">
                            <Table className="min-w-3xl">
                                <TableHeader>
                                    <TableRow className="hover:bg-transparent">
                                        <TableHead>Vendor</TableHead>
                                        <TableHead>No. PO Keluar</TableHead>
                                        <TableHead>Terkait Job Sheet</TableHead>
                                        <TableHead className="text-right">Nilai Tagihan</TableHead>
                                        <TableHead>Status Pembayaran</TableHead>
                                        <TableHead className="text-right">Aksi</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredCompleted.map((payment) => (
                                        <TableRow key={payment.id}>
                                            <TableCell className="font-medium text-ink">{payment.vendor?.name}</TableCell>
                                            <TableCell><DocNumber value={payment.po_number} /></TableCell>
                                            <TableCell><DocNumber value={payment.job_sheet?.job_sheet_number} className="text-ink-muted" /></TableCell>
                                            <TableCell className="text-right font-medium"><Money value={payment.amount} /></TableCell>
                                            <TableCell><StatusBadge domain="vendorPayment" value={payment.payment_status} /></TableCell>
                                            <TableCell className="text-right">
                                                <span className="inline-flex items-center gap-1 text-body-sm text-ink-muted">
                                                    <CheckCircle2 aria-hidden="true" className="size-4 text-status-success-dot" /> Selesai
                                                </span>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </Section>
            </div>

            <ConfirmDialog
                open={!!selectedPayment}
                onOpenChange={(open) => !open && !processing && setSelectedPayment(null)}
                title="Konfirmasi Pelunasan Vendor"
                description={<>Apakah Anda yakin ingin menandai tagihan vendor berikut sebagai <strong className="font-medium text-ink">Lunas</strong>?</>}
                confirmLabel="Ya, Tandai Lunas"
                loading={processing}
                onConfirm={handleConfirmPay}
            >
                {selectedPayment && (
                    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-lg border border-line bg-canvas p-4 text-body-sm">
                        <dt className="text-ink-muted">Nama Vendor</dt>
                        <dd className="text-right font-medium text-ink">{selectedPayment.vendor?.name || '-'}</dd>
                        <dt className="text-ink-muted">Nomor PO Vendor</dt>
                        <dd className="text-right"><DocNumber value={selectedPayment.po_number} /></dd>
                        <dt className="text-ink-muted">Terkait Job Sheet</dt>
                        <dd className="text-right"><DocNumber value={selectedPayment.job_sheet?.job_sheet_number} /></dd>
                        <dt className="border-t border-line pt-2 font-medium text-ink-secondary">Nominal Tagihan</dt>
                        <dd className="border-t border-line pt-2 text-right text-heading-3 text-ink"><Money value={selectedPayment.amount || 0} /></dd>
                    </dl>
                )}
            </ConfirmDialog>
        </AuthenticatedLayout>
    );
}
