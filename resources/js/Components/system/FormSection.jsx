import { useId } from 'react';
import { cn } from '@/lib/utils';

/** Numbered form section: editorial index + title column, fields on the right (stacked on mobile). */
export default function FormSection({ index, title, description, children, className }) {
    const id = useId();
    return (
        <section aria-labelledby={id} className={cn('grid gap-5 rounded-xl border border-line bg-surface p-5 sm:p-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-8', className)}>
            <div className="space-y-1.5">
                {index && <p aria-hidden="true" className="numeric text-body-sm text-signal">{index}</p>}
                <h2 id={id} className="text-heading-3 text-ink">{title}</h2>
                {description && <p className="text-body-sm text-ink-muted">{description}</p>}
            </div>
            <div className="min-w-0 space-y-5">{children}</div>
        </section>
    );
}
