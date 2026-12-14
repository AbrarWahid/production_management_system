import { cn } from '@/lib/utils';

export default function EmptyState({ icon: Icon, title, description, action, variant = 'dashed', className }) {
    return (
        <div
            className={cn(
                'flex flex-col items-center justify-center gap-3 rounded-lg bg-surface px-6 py-10 text-center',
                variant === 'dashed' ? 'border-2 border-dashed border-line' : 'border border-line',
                className
            )}
        >
            {Icon && (
                <span className="inline-flex size-12 items-center justify-center rounded-md bg-surface-sunken text-ink-muted">
                    <Icon aria-hidden="true" className="size-6" />
                </span>
            )}
            <div className="max-w-sm space-y-1">
                <p className="text-body font-medium text-ink">{title}</p>
                {description && <p className="text-body-sm text-ink-muted">{description}</p>}
            </div>
            {action && <div className="pt-1">{action}</div>}
        </div>
    );
}
