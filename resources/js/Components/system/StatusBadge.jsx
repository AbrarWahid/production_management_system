import { getStatus } from '@/lib/status';
import { cn } from '@/lib/utils';

const TONES = {
    neutral: ['border-status-neutral-line bg-status-neutral-bg text-status-neutral-fg', 'bg-status-neutral-dot'],
    info: ['border-status-info-line bg-status-info-bg text-status-info-fg', 'bg-status-info-dot'],
    warning: ['border-status-warning-line bg-status-warning-bg text-status-warning-fg', 'bg-status-warning-dot'],
    success: ['border-status-success-line bg-status-success-bg text-status-success-fg', 'bg-status-success-dot'],
    danger: ['border-status-danger-line bg-status-danger-bg text-status-danger-fg', 'bg-status-danger-dot'],
};

/**
 * PMS status pill: tone colour + dot + label from lib/status (single source of truth).
 * <StatusBadge domain="invoice" value={invoice.status} audience="customer" context={{ hasDownPayment }} />
 * or explicit: <StatusBadge tone="success" label="Lunas" />
 */
export default function StatusBadge({ domain, value, audience, context, tone, label, dot = true, className }) {
    const status = domain ? getStatus(domain, value, { audience, context }) : { tone: tone ?? 'neutral', label };
    const [surface, dotColor] = TONES[tone ?? status.tone] ?? TONES.neutral;

    return (
        <span
            data-status={value}
            className={cn('status-badge inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap', surface, className)}
        >
            {dot && <span aria-hidden="true" className={cn('size-1.5 rounded-full', dotColor)} />}
            {label ?? status.label}
        </span>
    );
}
