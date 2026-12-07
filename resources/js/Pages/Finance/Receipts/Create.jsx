import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, CheckCircle2, Paperclip, XCircle } from 'lucide-react';
import { ConfirmDialog, DocNumber, FormField, FormSection, Money, PageHeader, StatusBadge } from '@/components/system';
import { useState } from 'react';

// Fungsi Konversi Angka ke Huruf (Terbilang Bahasa Indonesia)
function terbilang(angka) {
    angka = Math.abs(angka);
    var simpan = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];
    
    if (angka < 12) {
        return simpan[angka];
    } else if (angka < 20) {
        return terbilang(angka - 10) + " belas";
    } else if (angka < 100) {
        return terbilang(Math.floor(angka / 10)) + " puluh " + terbilang(angka % 10);
    } else if (angka < 200) {
        return "seratus " + terbilang(angka - 100);
    } else if (angka < 1000) {
        return terbilang(Math.floor(angka / 100)) + " ratus " + terbilang(angka % 100);
    } else if (angka < 2000) {
        return "seribu " + terbilang(angka - 1000);
    } else if (angka < 1000000) {
        return terbilang(Math.floor(angka / 1000)) + " ribu " + terbilang(angka % 1000);
    } else if (angka < 1000000000) {
        return terbilang(Math.floor(angka / 1000000)) + " juta " + terbilang(angka % 1000000);
    } else if (angka < 1000000000000) {
        return terbilang(Math.floor(angka / 1000000000)) + " milyar " + terbilang(angka % 1000000000);
    } else if (angka < 1000000000000000) {
        return terbilang(Math.floor(angka / 1000000000000)) + " triliun " + terbilang(angka % 1000000000000);
    }
    return "";
}

function toTitleCase(str) {
    return str.replace(/\w\S*/g, (txt) => {
        return txt.charAt(0).toUpperCase() + txt.substring(1).toLowerCase();
    }).trim();
}

export default function Create({ invoice, initialPaymentFor }) {
    const customer = invoice.job_sheet?.purchase_order?.quotation?.inquiry?.customer;
    const customerName = customer?.name || '-';
    
    const [isConfirming, setIsConfirming] = useState(false);
    const [isRejecting, setIsRejecting] = useState(false);

    // Initial converter
    const amountVal = Number(invoice.grand_total);
    const convertedText = amountVal > 0 ? toTitleCase(terbilang(amountVal)) + " Rupiah" : "";

    const { data, setData, post, processing, errors } = useForm({
        received_from: customerName,
        amount_text: convertedText,
        payment_for: initialPaymentFor || '',
        payment_method: invoice.payment_method_preference || '',
        amount: amountVal
    });

    const submit = (e) => {
        if (e) e.preventDefault();
        post(route('finance.receipts.store', invoice.id), {
            onFinish: () => setIsConfirming(false)
        });
    };

    const submitReject = (e) => {
        if (e) e.preventDefault();
        post(route('finance.receipts.reject', invoice.id), {
            onFinish: () => setIsRejecting(false)
        });
    };

    return (
        <AuthenticatedLayout>
            <Head title="Buat Kuitansi" />

            <div className="mx-auto max-w-form space-y-stack px-gutter py-8 pb-32">
                <PageHeader
                    eyebrow="Finance · Kuitansi"
                    title="Terbitkan Kuitansi"
                    description="Periksa bukti pembayaran customer. Kuitansi hanya diterbitkan setelah pembayaran diverifikasi."
                    actions={
                        <Link href={route('finance.receipts.index')} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
                            <ArrowLeft aria-hidden="true" /> Kembali
                        </Link>
                    }
                />

                <dl className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
                    {[
                        ['Customer', <span className="font-medium text-ink">{customerName}</span>],
                        ['Invoice No.', <DocNumber value={invoice.invoice_number} />],
                        ['Our Ref (SPK)', <DocNumber value={invoice.job_sheet?.job_sheet_number} />],
                        ['Status', <StatusBadge domain="invoice" value={invoice.status} />],
                    ].map(([label, value]) => (
                        <div key={label} className="space-y-1.5 bg-surface p-4">
                            <dt className="eyebrow text-ink-muted">{label}</dt>
                            <dd className="text-body">{value}</dd>
                        </div>
                    ))}
                </dl>

                <form onSubmit={submit} className="space-y-stack">
                    <FormSection index="01" title="Data Pembayaran & Bukti" description="Metode dan bukti yang diunggah customer.">
                        <div className="grid gap-6 md:grid-cols-2">
                            <div className="space-y-2">
                                <p className="text-body-sm font-medium text-ink">Metode Pembayaran Customer</p>
                                <p className="text-heading-3 text-ink">{invoice.payment_method_preference || '-'}</p>
                            </div>
                            <div className="space-y-2">
                                <p className="text-body-sm font-medium text-ink">Bukti Pembayaran (File)</p>
                                <ul className="space-y-2">
                                    {invoice.dp_proof_path && (
                                        <li>
                                            <a href={`/storage/${invoice.dp_proof_path}`} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-line px-3 text-body-sm transition-ui outline-none hover:border-line-strong hover:bg-canvas focus-visible:ring-3 focus-visible:ring-ring/40">
                                                <span className="flex items-center gap-2 font-medium text-signal"><Paperclip aria-hidden="true" className="size-4" /> Lihat Bukti 1 (Uang Muka / DP)</span>
                                                <Money value={invoice.down_payment || 0} className="text-ink" />
                                            </a>
                                        </li>
                                    )}
                                    <li>
                                        {invoice.payment_proof_path ? (
                                            <a href={`/storage/${invoice.payment_proof_path}`} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-line px-3 text-body-sm transition-ui outline-none hover:border-line-strong hover:bg-canvas focus-visible:ring-3 focus-visible:ring-ring/40">
                                                <span className="flex items-center gap-2 font-medium text-signal"><Paperclip aria-hidden="true" className="size-4" /> {invoice.dp_proof_path ? 'Lihat Bukti 2 (Pelunasan Sisa)' : 'Lihat Lampiran Bukti'}</span>
                                                <Money value={invoice.grand_total || 0} className="text-ink" />
                                            </a>
                                        ) : (
                                            <p className="rounded-md border border-dashed border-line-strong px-3 py-2.5 text-body-sm text-ink-muted">Tidak ada bukti pelunasan yang dilampirkan (misal: COD).</p>
                                        )}
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </FormSection>

                    <FormSection index="02" title="Data Kuitansi" description="Terisi otomatis dari invoice dan tidak dapat diubah.">
                        <div className="grid gap-5 md:grid-cols-2">
                            <FormField id="received_from" label="Sudah diterima dari (Customer)" error={errors.received_from}>
                                <Input value={data.received_from} readOnly />
                            </FormField>
                            <FormField id="payment_for" label="Guna Membayar (Payment For)" error={errors.payment_for}>
                                <Textarea value={data.payment_for} readOnly rows={3} className="h-auto" />
                            </FormField>
                            <div className="md:col-span-2">
                                <FormField id="amount_text" label="Uang Sejumlah (Terbilang)" hint="Nilai nominal dalam bentuk huruf teks untuk keperluan legalitas." error={errors.amount_text}>
                                    <Textarea value={data.amount_text} readOnly rows={2} className="h-auto" />
                                </FormField>
                            </div>
                        </div>
                    </FormSection>

                    <FormSection index="03" title="Ringkasan" description="Nominal yang akan tercantum pada kuitansi.">
                        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                            <p id="amount-label" className="text-body-sm font-medium text-ink">Nominal Angka</p>
                            <p aria-labelledby="amount-label" className="text-display-lg text-ink"><Money value={data.amount} /></p>
                        </div>
                        {(errors.amount || errors.payment_method) && (
                            <p role="alert" className="text-body-sm text-status-danger-fg">{errors.amount || errors.payment_method}</p>
                        )}
                    </FormSection>

                    <div className="sticky bottom-3 z-10 flex flex-col-reverse gap-2 rounded-xl border border-line bg-surface/95 p-3 shadow-overlay backdrop-blur-md sm:flex-row sm:justify-end">
                        <Button type="button" size="lg" variant="outline" className="border-status-danger-line text-status-danger-fg hover:bg-status-danger-bg hover:text-status-danger-fg" onClick={() => setIsRejecting(true)} disabled={processing}>
                            <XCircle aria-hidden="true" /> Tolak Pembayaran
                        </Button>
                        <Button type="button" size="lg" onClick={() => setIsConfirming(true)} loading={processing}>
                            {!processing && <CheckCircle2 aria-hidden="true" />} Verifikasi & Terbitkan Kuitansi
                        </Button>
                    </div>
                </form>
            </div>

            <ConfirmDialog
                open={isConfirming}
                onOpenChange={(open) => !processing && setIsConfirming(open)}
                title="Terbitkan Kuitansi Resmi?"
                description={<>Tindakan ini akan mengonfirmasi bahwa pembayaran sebesar <strong className="font-medium text-ink"><Money value={data.amount} /></strong> telah diterima dengan sah. Status Invoice terkait secara otomatis akan berubah menjadi <strong className="font-medium text-ink">Lunas (Paid)</strong>.</>}
                cancelLabel="Cek Kembali"
                confirmLabel="Ya, Terbitkan"
                loading={processing}
                onConfirm={() => submit()}
            />
            <ConfirmDialog
                open={isRejecting}
                onOpenChange={(open) => !processing && setIsRejecting(open)}
                tone="danger"
                title="Tolak Bukti Pembayaran?"
                description={<>Tindakan ini akan membatalkan konfirmasi pembayaran saat ini dan mengubah statusnya menjadi <strong className="font-medium text-ink">Gagal</strong>. Customer akan diminta untuk mengunggah ulang bukti pembayaran yang valid.</>}
                confirmLabel="Ya, Tolak Pembayaran"
                loading={processing}
                onConfirm={() => submitReject()}
            />
        </AuthenticatedLayout>
    );
}
