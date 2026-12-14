import { cn } from '@/lib/utils';

/**
 * One item in a work queue: identifying meta on top, title + description,
 * actions on the right (stacked below on small screens).
 */
export default function QueueRow({ eyebrow, meta = [], title, description, status, actions, className }) {
    return (
        <article
            className={cn(
                'group flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 transition-ui hover:border-line-strong md:flex-row md:items-center md:justify-between sm:p-5',
                className
            )}
        >
            <div className="min-w-0 flex-1 space-y-1.5">
                {(eyebrow || meta.length > 0 || status) && (
                    <div className="flex flex-wrap items-center gap-2 text-body-sm">
                        {eyebrow && <span className="font-medium text-ink">{eyebrow}</span>}
                        {meta.filter(Boolean).map((item, index) => (
                            <span key={index} className="rounded-sm bg-surface-sunken px-2 py-0.5 text-caption text-ink-secondary">
                                {item}
                            </span>
                        ))}
                        {status}
                    </div>
                )}
                <h3 className="text-heading-3 text-ink">{title}</h3>
                {description && <p className="line-clamp-2 text-body-sm text-ink-muted">{description}</p>}
            </div>
            {actions && (
                <div className="flex shrink-0 items-center justify-end gap-2 border-line md:border-l md:pl-5">{actions}</div>
            )}
        </article>
    );
}
