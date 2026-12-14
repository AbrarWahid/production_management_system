import { cn } from '@/lib/utils';

export default function PageHeader({ eyebrow, title, description, actions, as: Heading = 'h1', className }) {
    return (
        <header className={cn('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
            <div className="min-w-0 space-y-2">
                {eyebrow && <p className="eyebrow text-ink-muted">{eyebrow}</p>}
                <Heading className="text-heading-1 text-ink">{title}</Heading>
                {description && <p className="max-w-prose text-body-sm text-ink-muted">{description}</p>}
            </div>
            {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </header>
    );
}
