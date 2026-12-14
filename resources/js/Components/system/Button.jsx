import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * PMS Button (Engineered Clarity). Native <button>, `type="button"` unless a type is given, so a button only submits a
 * form when the caller says so. `loading` disables it, sets aria-busy and shows a spinner. For links styled as buttons
 * use `buttonClasses({ variant, size })` on an Inertia <Link>.
 *
 * variant: primary | brand | outline | secondary | subtle | ghost | danger-soft | danger | link
 * size:    xs | sm | md | lg | icon-sm | icon | icon-lg
 */
const BASE =
    'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-ui outline-none select-none ' +
    'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 active:not-aria-[haspopup]:translate-y-px ' +
    'disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 ' +
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

const VARIANTS = {
    primary: 'bg-primary text-primary-foreground hover:bg-signal-hover active:bg-signal-pressed',
    brand: 'bg-brand text-brand-foreground hover:bg-brand-strong',
    outline: 'border-line-strong bg-surface text-ink hover:bg-surface-sunken hover:text-ink aria-expanded:bg-surface-sunken',
    secondary: 'bg-secondary text-secondary-foreground hover:bg-line aria-expanded:bg-line',
    subtle: 'bg-signal-tint text-signal-hover hover:bg-signal-soft',
    ghost: 'text-ink-secondary hover:bg-surface-sunken hover:text-ink aria-expanded:bg-surface-sunken',
    'danger-soft': 'bg-destructive/10 text-status-danger-fg hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20',
    danger: 'bg-destructive text-destructive-foreground hover:bg-status-danger-fg focus-visible:ring-destructive/30',
    link: 'text-primary underline-offset-4 hover:underline',
};

// Touch devices (pointer-coarse) always get a 44 px target, except the dense xs size.
const SIZES = {
    xs: "h-6 gap-1 rounded-[min(var(--radius-md),8px)] px-2 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
    sm: 'h-8 gap-1 rounded-[min(var(--radius-md),10px)] px-2.5 pointer-coarse:h-11 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5',
    md: 'h-9 gap-1.5 px-3 pointer-coarse:h-11 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5',
    lg: 'h-10 gap-1.5 px-4 pointer-coarse:h-11 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3',
    'icon-sm': 'size-8 rounded-[min(var(--radius-md),10px)] pointer-coarse:size-11',
    icon: 'size-9 pointer-coarse:size-11',
    'icon-lg': 'size-10 pointer-coarse:size-11',
};

export function buttonClasses({ variant = 'primary', size = 'md', className } = {}) {
    return cn(BASE, VARIANTS[variant] ?? VARIANTS.primary, SIZES[size] ?? SIZES.md, className);
}

const Button = forwardRef(function Button({ variant, size, loading = false, disabled, type = 'button', className, children, ...props }, ref) {
    return (
        <button
            ref={ref}
            type={type}
            disabled={disabled || loading}
            aria-busy={loading || undefined}
            className={buttonClasses({ variant, size, className })}
            {...props}
        >
            {loading && <Loader2 className="animate-spin" aria-hidden="true" data-icon="inline-start" />}
            {children}
        </button>
    );
});

export default Button;
