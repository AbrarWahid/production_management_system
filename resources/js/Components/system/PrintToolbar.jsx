import { router, usePage } from '@inertiajs/react';
import { Printer, X } from 'lucide-react';
import { Button } from '@/components/primitives/button';

const division = (role = '') => (role === 'customer' ? 'customer' : role.split('_')[1] ?? '');

/** Existing list page each role returns to when the print tab cannot simply be closed. */
const FALLBACK = {
    quotation: { customer: 'quotations.index', dpb: 'dpb.quotations.index' },
    job_sheet: { ppc: 'ppc.job-sheets.index' },
    delivery_order: { logistik: 'logistik.delivery-orders.index', customer: 'purchase-orders.index', finance: 'finance.invoices.index' },
    invoice: { finance: 'finance.invoices.index', customer: 'customer.invoices.index' },
    receipt: { finance: 'finance.receipts.index', customer: 'customer.invoices.index' },
};

export function printFallbackRoute(doc, role) {
    return FALLBACK[doc]?.[division(role)] ?? 'dashboard';
}

/**
 * Screen-only controls for official print documents. Lives outside the document markup
 * (`print:hidden`, fixed) so the printed output is untouched. "Tutup" closes a tab opened from
 * the app; when the browser refuses (page opened directly) it returns to the role's list page.
 */
export default function PrintToolbar({ doc, label, onPrint }) {
    const role = usePage().props.auth?.user?.role;

    const close = () => {
        window.close();
        window.setTimeout(() => {
            if (!window.closed) router.visit(route(printFallbackRoute(doc, role)));
        }, 150);
    };

    return (
        <div role="group" aria-label={`Kontrol cetak ${label}`} className="fixed top-3 right-3 z-50 flex max-w-[calc(100vw-1.5rem)] items-center gap-1.5 rounded-xl border border-line bg-surface/95 p-1.5 font-sans tracking-normal shadow-overlay backdrop-blur-md print:hidden">
            <span className="hidden px-2 text-body-sm font-medium text-ink sm:inline">{label}</span>
            <Button type="button" variant="ghost" size="lg" onClick={close}>
                <X aria-hidden="true" /> Tutup
            </Button>
            <Button type="button" size="lg" onClick={onPrint ?? (() => window.print())}>
                <Printer aria-hidden="true" /> Cetak PDF
            </Button>
        </div>
    );
}
