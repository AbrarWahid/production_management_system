import { useId } from 'react';
import { cn } from '@/lib/utils';

export default function Section({ title, description, eyebrow, actions, icon: Icon, children, className, as: Heading = 'h2' }) {
    const headingId = useId();

    return (
        <section aria-labelledby={title ? headingId : undefined} className={cn('space-y-4', className)}>
            {(title || actions) && (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="min-w-0 space-y-1">
                        {eyebrow && <p className="eyebrow text-ink-muted">{eyebrow}</p>}
                        {title && (
                            <Heading id={headingId} className="flex items-center gap-2 text-heading-3 text-ink">
                                {Icon && <Icon aria-hidden="true" className="size-5 text-signal" />}
                                {title}
                            </Heading>
                        )}
                        {description && <p className="text-body-sm text-ink-muted">{description}</p>}
                    </div>
                    {actions && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{actions}</div>}
                </div>
            )}
            {children}
        </section>
    );
}
