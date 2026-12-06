import { animate, useReducedMotion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { duration, ease } from '@/lib/motion';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

const TONE_ICON = {
    neutral: 'bg-surface-sunken text-ink-secondary',
    info: 'bg-status-info-bg text-status-info-fg',
    warning: 'bg-status-warning-bg text-status-warning-fg',
    success: 'bg-status-success-bg text-status-success-fg',
    danger: 'bg-status-danger-bg text-status-danger-fg',
};

function CountUp({ value }) {
    const ref = useRef(null);
    const reduce = useReducedMotion();

    useEffect(() => {
        const node = ref.current;
        if (!node) return undefined;
        if (reduce || typeof value !== 'number') {
            node.textContent = formatNumber(value);
            return undefined;
        }
        const controls = animate(0, value, {
            duration: duration.reveal,
            ease: ease.precise,
            onUpdate: (latest) => (node.textContent = formatNumber(Math.round(latest))),
        });
        return () => controls.stop();
    }, [value, reduce]);

    return (
        <>
            <span ref={ref} aria-hidden="true">{formatNumber(value)}</span>
            <span className="sr-only">{formatNumber(value)}</span>
        </>
    );
}

export default function StatCard({ label, value, description, icon: Icon, tone = 'neutral', index, className }) {
    return (
        <div className={cn('relative flex min-h-40 flex-col justify-between gap-6 rounded-lg border border-line bg-surface p-5', className)}>
            <div className="flex items-start justify-between gap-3">
                <p className="text-body-sm font-medium text-ink-secondary">
                    {index && <span className="mr-2 numeric text-ink-muted">{index}</span>}
                    {label}
                </p>
                {Icon && (
                    <span className={cn('inline-flex size-9 shrink-0 items-center justify-center rounded-md', TONE_ICON[tone])}>
                        <Icon aria-hidden="true" className="size-4" />
                    </span>
                )}
            </div>
            <div className="space-y-1">
                <p className="text-display-lg numeric text-ink"><CountUp value={value} /></p>
                {description && <p className="text-body-sm text-ink-muted">{description}</p>}
            </div>
        </div>
    );
}
