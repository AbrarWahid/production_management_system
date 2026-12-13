import { cloneElement, isValidElement } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2 } from 'lucide-react';
import { Label } from '@/components/primitives/label';
import { transition } from '@/lib/motion';
import { cn } from '@/lib/utils';

export function AuthHeader({ eyebrow, title, description }) {
    return (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={transition.reveal} className="space-y-3">
            {eyebrow && <p className="eyebrow text-ink-muted">{eyebrow}</p>}
            <h1 className="text-display-lg text-balance text-ink">{title}</h1>
            {description && <p className="text-body text-ink-secondary">{description}</p>}
        </motion.div>
    );
}

/** Visible label + control + error, wired with aria-invalid / aria-describedby. */
export function AuthField({ id, label, error, hint, aside, children }) {
    const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
    const control = isValidElement(children)
        ? cloneElement(children, { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy, className: cn('h-11', children.props.className) })
        : children;

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
                <Label htmlFor={id} className="text-body-sm font-medium text-ink">{label}</Label>
                {aside}
            </div>
            {control}
            {hint && <p id={`${id}-hint`} className="text-caption text-ink-muted">{hint}</p>}
            {error && <p id={`${id}-error`} role="alert" className="text-body-sm text-status-danger-fg">{error}</p>}
        </div>
    );
}

export function AuthNotice({ children }) {
    return (
        <div role="status" className="flex items-start gap-3 rounded-md border border-status-success-line bg-status-success-bg p-3 text-body-sm text-status-success-fg">
            <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <p>{children}</p>
        </div>
    );
}

export const authLinkClass = 'rounded-sm font-medium text-signal underline-offset-4 transition-ui outline-none hover:underline focus-visible:focus-ring';
