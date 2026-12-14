import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox';
import { Radio as RadioPrimitive } from '@base-ui/react/radio';
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * PMS choice controls on @base-ui/react primitives (roles, checked state, arrow-key roving in radio groups, form
 * value). A 16 px control with an enlarged invisible hit area (after:) so the touch target stays comfortable.
 */
const CONTROL =
    'peer relative flex size-4 shrink-0 border border-input outline-none after:absolute after:-inset-x-3 after:-inset-y-2 ' +
    'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 ' +
    'aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-primary ' +
    'data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground';

/** <Checkbox checked onCheckedChange id name /> */
export function Checkbox({ className, ...props }) {
    return (
        <CheckboxPrimitive.Root className={cn(CONTROL, 'items-center justify-center rounded-[4px] shadow-xs transition-shadow', className)} {...props}>
            <CheckboxPrimitive.Indicator className="grid place-content-center text-current transition-none [&>svg]:size-3.5">
                <Check />
            </CheckboxPrimitive.Indicator>
        </CheckboxPrimitive.Root>
    );
}

/** <RadioGroup value onValueChange aria-labelledby> with <Radio value id /> items. */
export function RadioGroup({ className, ...props }) {
    return <RadioGroupPrimitive className={cn('grid w-full gap-3', className)} {...props} />;
}

export function Radio({ className, ...props }) {
    return (
        <RadioPrimitive.Root className={cn(CONTROL, 'aspect-square rounded-full', className)} {...props}>
            <RadioPrimitive.Indicator className="flex size-4 items-center justify-center">
                <span className="absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-foreground" />
            </RadioPrimitive.Indicator>
        </RadioPrimitive.Root>
    );
}
