import { forwardRef } from 'react';
import { cn } from '@/lib/utils';

/**
 * PMS text controls. One shared control style so inputs, text areas and the date/select triggers read as one family:
 * 40 px high (44 px in forms that pass `h-11`), sunken when read-only/disabled, red ring when `aria-invalid`.
 * Labels and errors are wired by the caller (FormField / Field) through id, aria-describedby and aria-invalid.
 */
export const controlClasses =
    'w-full min-w-0 rounded-md border border-input bg-surface text-base text-ink shadow-xs transition-ui outline-none placeholder:text-muted-foreground ' +
    'hover:border-line-strong focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 ' +
    'disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:opacity-60 [&[readonly]]:bg-surface-sunken ' +
    'aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/15 md:text-sm';

export const Input = forwardRef(function Input({ className, type, ...props }, ref) {
    return (
        <input
            ref={ref}
            type={type}
            className={cn(controlClasses, 'h-10 px-3 py-1 file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground', className)}
            {...props}
        />
    );
});

/** Grows with its content (field-sizing) from a 5-line minimum. */
export const Textarea = forwardRef(function Textarea({ className, ...props }, ref) {
    return <textarea ref={ref} className={cn(controlClasses, 'flex field-sizing-content min-h-20 px-3 py-2', className)} {...props} />;
});
