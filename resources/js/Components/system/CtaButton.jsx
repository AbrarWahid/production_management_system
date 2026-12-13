import { Button } from '@/components/primitives/button';
import { cn } from '@/lib/utils';

/**
 * Expressive call-to-action: on hover the label rolls up and "+" turns into "↗".
 * Pure CSS transitions, so reduced-motion settings collapse it to an instant swap.
 */
export default function CtaButton({ children, className, ...props }) {
    return (
        <Button size="lg" className={cn('group/cta overflow-hidden', className)} {...props}>
            <span className="relative block overflow-hidden">
                <span className="block transition-transform duration-(--duration-base) ease-precise group-hover/cta:-translate-y-full group-focus-visible/cta:-translate-y-full">
                    {children}
                </span>
                <span aria-hidden="true" className="absolute inset-0 block translate-y-full transition-transform duration-(--duration-base) ease-precise group-hover/cta:translate-y-0 group-focus-visible/cta:translate-y-0">
                    {children}
                </span>
            </span>
            <span aria-hidden="true" className="relative inline-block size-4 overflow-hidden">
                <span className="absolute inset-0 flex items-center justify-center transition-transform duration-(--duration-base) ease-precise group-hover/cta:rotate-90 group-hover/cta:scale-0">+</span>
                <span className="absolute inset-0 flex scale-0 items-center justify-center transition-transform duration-(--duration-base) ease-precise group-hover/cta:scale-100">↗</span>
            </span>
        </Button>
    );
}
