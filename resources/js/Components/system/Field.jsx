import { cn } from '@/lib/utils';

/**
 * PMS form layout pieces for forms that lay out their own controls (RFQ dialog, DPB evaluation). Simple forms use
 * FormField, which also wires hint/error ids. Only the vertical layout exists in PMS.
 */
const LABEL = 'flex items-center gap-2 text-sm leading-none font-medium select-none peer-disabled:cursor-not-allowed peer-disabled:opacity-50';

export function Label({ className, ...props }) {
    return <label className={cn(LABEL, className)} {...props} />;
}

/** Label of a field: may wrap (leading-snug) and only takes its content width. */
export function FieldLabel({ className, ...props }) {
    return <label className={cn(LABEL, 'flex w-fit gap-2 leading-snug', className)} {...props} />;
}

/** Vertical stack of fields; nested groups are tighter. */
export function FieldGroup({ className, ...props }) {
    return <div data-field-group="" className={cn('flex w-full flex-col gap-7 *:data-field-group:gap-4', className)} {...props} />;
}

/** One field: label, control and messages stacked full width. */
export function Field({ className, ...props }) {
    return <div role="group" className={cn('flex w-full flex-col gap-3 *:w-full [&>.sr-only]:w-auto', className)} {...props} />;
}

/** Validation message, announced when it appears. Renders nothing without content. */
export function FieldError({ className, children, ...props }) {
    if (!children) return null;
    return (
        <div role="alert" className={cn('text-sm font-normal text-destructive', className)} {...props}>
            {children}
        </div>
    );
}
