import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button, buttonVariants } from '@/components/primitives/button';
import { Input } from '@/components/primitives/input';
import { Textarea } from '@/components/primitives/textarea';
import { ArrowLeft, Calendar as CalendarIcon, Save } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/primitives/popover';
import { Calendar } from '@/components/primitives/calendar';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/primitives/table';
import { ConfirmDialog, DocNumber, FormField, FormSection, Money, PageHeader } from '@/components/system';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { useState, useEffect } from 'react';

function AmountInput({ id, label, value, onChange, error, badge }) {
    return (
        <div className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_12rem]">
            <label htmlFor={id} className="flex flex-wrap items-center gap-2 text-body-sm text-ink-secondary">
                {label}
                {badge && <span className="rounded-sm bg-signal-tint px-1.5 py-0.5 text-caption font-medium text-signal-hover">{badge}</span>}
            </label>
            <div className="relative">
                <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-body-sm text-ink-muted">Rp</span>
                <Input id={id} type="number" inputMode="decimal" value={value} onChange={onChange} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} className="h-11 pl-9 text-right numeric" />
            </div>
            {error && <p id={`${id}-error`} role="alert" className="text-body-sm text-status-danger-fg sm:col-start-2">{error}</p>}
        </div>
    );
}

function SummaryRow({ label, value, strong }) {
    return (
        <div className={cn('flex items-center justify-between gap-4 py-2', strong && 'border-t border-line pt-3')}>
            <dt className={cn('text-body-sm', strong ? 'font-medium text-ink' : 'text-ink-secondary')}>{label}</dt>
            <dd className={cn('text-right', strong ? 'text-heading-2 text-ink' : 'text-body text-ink')}><Money value={value} /></dd>
        </div>
    );
}

export default function Create({ jobSheet, generatedInvoiceNumber }) {
    const customer = jobSheet.purchase_order?.quotation?.inquiry?.customer;
    const customerName = customer?.name || '-';
    const customerPhone = customer?.phone || '-';
    const poNumber = jobSheet.purchase_order?.po_number || '-';
    const doNumber = jobSheet.delivery_order?.do_number || '-';
    const paymentTerms = jobSheet.purchase_order?.quotation?.payment_terms || '-';
    
    // Automatically pull products from Quotation
    const initialProducts = jobSheet.purchase_order?.quotation?.products || [];
    const initialSubTotal = initialProducts.reduce((acc, curr) => acc + (Number(curr.total_price) || 0), 0);

    // Extract DP percentage from payment_terms (e.g., "DP 50%", "DP50%", "Uang Muka 30%", "50%")
    const extractDpPercentage = (termsText) => {
        if (!termsText || termsText === '-') return 0;
        const dpMatch = String(termsText).match(/(?:dp|down\s*payment|uang\s*muka)\s*[:=-]?\s*(\d+(?:[.,]\d+)?)\s*%?/i);
        if (dpMatch) {
            const pct = parseFloat(dpMatch[1].replace(',', '.'));
            return pct > 0 && pct < 100 ? pct : 0;
        }
        const pctMatch = String(termsText).match(/(\d+(?:[.,]\d+)?)\s*%/);
        if (pctMatch) {
            const pct = parseFloat(pctMatch[1].replace(',', '.'));
            return pct > 0 && pct < 100 ? pct : 0;
        }
        return 0;
    };

    const dpPercentage = extractDpPercentage(paymentTerms);
    const initialDownPayment = dpPercentage > 0 ? Math.round(initialSubTotal * (dpPercentage / 100)) : 0;
    
    const today = new Date().toISOString().split('T')[0];
    const inquiry = jobSheet.purchase_order?.quotation?.inquiry;
    const defaultInvoiceDate = jobSheet.delivery_order?.delivery_date
        || inquiry?.target_delivery
        || inquiry?.details?.target_delivery
        || inquiry?.details?.tanggal_pelaksanaan
        || jobSheet.delivery_date
        || today;

    const { data, setData, post, processing, errors } = useForm({
        address: customer?.address || '',
        invoice_number: generatedInvoiceNumber || '',
        up: '',
        date: defaultInvoiceDate,
        products: initialProducts,
        sub_total: initialSubTotal,
        down_payment: initialDownPayment,
        discount: 0,
        dpp: 0,
        tax_ppn: 0,
        shipping_cost: 0,
        grand_total: 0,
        remarks: jobSheet.purchase_order?.quotation?.notes || ''
    });

    // Kalkulasi Real-time
    useEffect(() => {
        // Sub Total dari total_price tiap produk
        const subTotal = data.products.reduce((acc, curr) => acc + (Number(curr.total_price) || 0), 0);
        
        // DP & Diskon & Ongkir dari input
        const dp = Number(data.down_payment) || 0;
        const diskon = Number(data.discount) || 0;
        const ongkir = Number(data.shipping_cost) || 0;

        // DPP = (Sub Total - Uang Muka) * 11/12
        const calculatedDpp = (subTotal - dp) * (11 / 12);
        const dpp = calculatedDpp > 0 ? calculatedDpp : 0; // hindari minus

        // PPN = DPP * 12%
        const ppn = dpp * 0.12;

        // Grand Total = sub total - uang muka + diskon + ppn + ongkir (Sesuai rumus pengguna)
        const grandTotal = subTotal - dp + diskon + ppn + ongkir;

        setData(prevData => ({
            ...prevData,
            sub_total: subTotal,
            dpp: parseFloat(dpp.toFixed(2)),
            tax_ppn: parseFloat(ppn.toFixed(2)),
            grand_total: parseFloat(grandTotal.toFixed(2))
        }));

    }, [data.products, data.down_payment, data.discount, data.shipping_cost]);

    const [isConfirming, setIsConfirming] = useState(false);

    const submit = (e) => {
        if (e) e.preventDefault();
        post(route('finance.invoices.store', jobSheet.id), {
            onFinish: () => setIsConfirming(false)
        });
    };

    return (
        <AuthenticatedLayout>
            <Head title="Buat Invoice" />

            <div className="mx-auto max-w-content space-y-stack px-gutter py-8 pb-36">
                <PageHeader
                    eyebrow="Finance · Pembuatan Penagihan"
                    title="Terbitkan Invoice"
                    description={<>Customer <span className="font-medium text-ink">{customerName}</span> · SPK <DocNumber value={jobSheet.job_sheet_number} /></>}
                    actions={
                        <Link href={route('finance.invoices.index')} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
                            <ArrowLeft aria-hidden="true" /> Kembali
                        </Link>
                    }
                />

                <dl className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
                    {[['No. Invoice', data.invoice_number], ['Ref PO Customer', poNumber], ['Ref DO Logistik', doNumber]].map(([label, value]) => (
                        <div key={label} className="space-y-1.5 bg-surface p-4">
                            <dt className="eyebrow text-ink-muted">{label}</dt>
                            <dd className="text-heading-3"><DocNumber value={value} /></dd>
                        </div>
                    ))}
                </dl>

                <form onSubmit={submit} className="space-y-stack">
                    <FormSection index="01" title="Informasi Penagihan & Dokumen" description="Tanggal, alamat, dan tujuan penagihan.">
                        <div className="grid gap-5 md:grid-cols-2">
                            <div className="space-y-2">
                                <p id="date-label" className="text-body-sm font-medium text-ink">Tanggal Invoice <span aria-hidden="true" className="text-status-danger-fg">*</span><span className="sr-only">(wajib)</span></p>
                                <Popover>
                                    <PopoverTrigger render={
                                        <Button
                                            type="button"
                                            variant="outline"
                                            aria-labelledby="date-label date-value"
                                            aria-describedby={['date-hint', errors.date && 'date-error'].filter(Boolean).join(' ')}
                                            aria-invalid={errors.date ? true : undefined}
                                            className={cn('h-11 w-full justify-start text-left font-normal', !data.date && 'text-muted-foreground')}
                                        />
                                    }>
                                        <CalendarIcon aria-hidden="true" />
                                        <span id="date-value">{data.date ? format(new Date(data.date), "PPP", { locale: idLocale }) : 'Pilih Tanggal'}</span>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                        <Calendar
                                            locale={idLocale}
                                            mode="single"
                                            selected={data.date ? new Date(data.date) : undefined}
                                            onSelect={(date) => setData('date', date ? format(date, 'yyyy-MM-dd') : '')}
                                            initialFocus
                                        />
                                    </PopoverContent>
                                </Popover>
                                <p id="date-hint" className="text-caption text-ink-muted">Tanggal penagihan resmi yang akan tertera pada dokumen.</p>
                                {errors.date && <p id="date-error" role="alert" className="text-body-sm text-status-danger-fg">{errors.date}</p>}
                            </div>
                            <FormField id="up" label="Untuk Perhatian (UP)" hint="Ditujukan kepada divisi/orang tertentu di pihak customer." error={errors.up}>
                                <Input value={data.up} onChange={e => setData('up', e.target.value)} placeholder="Contoh: Bapak/Ibu Direktur Keuangan, Divisi Finance" />
                            </FormField>
                            <div className="md:col-span-2">
                                <FormField id="address" label={<>Alamat Penagihan <span aria-hidden="true" className="text-status-danger-fg">*</span><span className="sr-only">(wajib)</span></>} hint="Alamat tujuan untuk penagihan. Secara default mengikuti alamat Customer." error={errors.address}>
                                    <Textarea value={data.address} onChange={e => setData('address', e.target.value)} placeholder="Alamat lengkap customer..." rows={3} className="h-auto" />
                                </FormField>
                            </div>
                        </div>
                    </FormSection>

                    <FormSection index="02" title="Rincian Produk (Dari Quotation)" description="Data produk ditarik secara otomatis dari penawaran dan tidak dapat diubah di sini.">
                        <div className="overflow-hidden rounded-lg border border-line">
                            <Table className="min-w-xl">
                                <TableHeader>
                                    <TableRow className="hover:bg-transparent">
                                        <TableHead className="w-12">No</TableHead>
                                        <TableHead>Nama Produk/Layanan</TableHead>
                                        <TableHead className="text-right">Qty</TableHead>
                                        <TableHead className="text-right">Harga Satuan (Rp)</TableHead>
                                        <TableHead className="text-right">Total (Rp)</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {data.products.map((product, index) => (
                                        <TableRow key={index}>
                                            <TableCell className="numeric text-ink-muted">{index + 1}</TableCell>
                                            <TableCell className="font-medium whitespace-normal text-ink">{product.name}</TableCell>
                                            <TableCell className="numeric text-right">{product.quantity}</TableCell>
                                            <TableCell className="text-right"><Money value={product.unit_price} /></TableCell>
                                            <TableCell className="text-right font-medium"><Money value={product.total_price} /></TableCell>
                                        </TableRow>
                                    ))}
                                    {data.products.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan="5" className="py-6 text-center text-ink-muted">Tidak ada produk di dalam Quotation.</TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    </FormSection>

                    <FormSection index="03" title="Kalkulasi Penagihan" description="DPP = (Sub Total − Uang Muka) × 11/12 · PPN 12% dari DPP. Dihitung otomatis.">
                        <div className="grid gap-6 lg:grid-cols-2">
                            <div className="space-y-5">
                                <FormField id="payment_terms" label="Term of Payment">
                                    <Textarea value={paymentTerms} readOnly rows={2} className="h-auto" />
                                </FormField>
                                <FormField id="remarks" label="Remarks (Keterangan Tambahan)" error={errors.remarks}>
                                    <Textarea value={data.remarks} onChange={e => setData('remarks', e.target.value)} placeholder="Catatan tambahan (Bisa dari PO)..." rows={3} className="h-auto" />
                                </FormField>
                            </div>
                            <div className="space-y-4 rounded-lg border border-line bg-canvas p-4">
                                <AmountInput id="down_payment" label="Uang Muka / DP" badge={dpPercentage > 0 && `Otomatis ${dpPercentage}%`} value={data.down_payment} onChange={e => setData('down_payment', e.target.value)} error={errors.down_payment} />
                                <AmountInput id="discount" label="Diskon" value={data.discount} onChange={e => setData('discount', e.target.value)} error={errors.discount} />
                                <AmountInput id="shipping_cost" label="Biaya Pengiriman" value={data.shipping_cost} onChange={e => setData('shipping_cost', e.target.value)} error={errors.shipping_cost} />
                                <dl aria-live="polite" className="border-t border-line pt-2">
                                    <SummaryRow label="Sub Total" value={data.sub_total} />
                                    <SummaryRow label="DPP (11/12)" value={data.dpp} />
                                    <SummaryRow label="PPN (12%)" value={data.tax_ppn} />
                                </dl>
                            </div>
                        </div>
                        {(errors.products || errors.grand_total || errors.invoice_number) && (
                            <p role="alert" className="text-body-sm text-status-danger-fg">{errors.products || errors.grand_total || errors.invoice_number}</p>
                        )}
                    </FormSection>

                    <div className="sticky bottom-3 z-10 flex flex-col gap-3 rounded-xl border border-brand bg-brand p-4 text-ink-inverse shadow-overlay sm:flex-row sm:items-center sm:justify-between sm:px-6">
                        <div>
                            <p className="eyebrow text-ink-inverse/75">Grand Total</p>
                            <p aria-live="polite" className="text-display-lg text-ink-inverse"><Money value={data.grand_total} /></p>
                        </div>
                        <Button type="button" size="lg" onClick={() => setIsConfirming(true)} loading={processing} className="h-12 bg-surface px-6 text-base text-ink hover:bg-signal-tint">
                            {!processing && <Save aria-hidden="true" />} Terbitkan Invoice
                        </Button>
                    </div>
                </form>
            </div>

            <ConfirmDialog
                open={isConfirming}
                onOpenChange={(open) => !processing && setIsConfirming(open)}
                title="Konfirmasi Pembuatan Invoice"
                description={<>Pastikan rincian pajak (DPP, PPN) dan nominal diskon sudah sesuai. Invoice dengan nomor <strong className="font-medium text-ink">{data.invoice_number}</strong> akan diterbitkan dengan nilai Grand Total <strong className="font-medium text-ink">Rp {Number(data.grand_total).toLocaleString('id-ID')}</strong>.</>}
                cancelLabel="Cek Kembali"
                confirmLabel="Ya, Simpan Invoice"
                loading={processing}
                onConfirm={() => submit()}
            />
        </AuthenticatedLayout>
    );
}
