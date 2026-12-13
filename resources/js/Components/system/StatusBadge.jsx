import { Badge } from '@/components/primitives/badge';
import { getStatus } from '@/lib/status';

/**
 * <StatusBadge domain="invoice" value={invoice.status} audience="customer" context={{ hasDownPayment }} />
 * or explicit: <StatusBadge tone="success" label="Lunas" />
 */
export default function StatusBadge({ domain, value, audience, context, tone, label, dot = true, className }) {
    const status = domain ? getStatus(domain, value, { audience, context }) : { tone: tone ?? 'neutral', label };

    return (
        <Badge tone={tone ?? status.tone} dot={dot} data-status={value} className={className}>
            {label ?? status.label}
        </Badge>
    );
}
