import { Select as SelectPrimitive } from '@base-ui/react/select';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * PMS single-choice select on @base-ui/react (listbox semantics, typeahead, arrow keys, Escape, scroll arrows for
 * long lists, native form value via `name`). Options are data, not markup:
 *
 * <Select value onValueChange placeholder="-- Pilih --" options={[{ value: 'COD', label: 'Cash on Delivery' }]}
 *         id aria-labelledby aria-describedby aria-invalid className="w-full" />
 *
 * The trigger shows the selected option's *label* (value 'Transfer' → "Transfer Bank"); the value passed to
 * onValueChange / the form is untouched. '' (empty form state) shows the placeholder. 44 px like Input-in-FormField
 * and DatePicker (CP13B.2). `className` styles the trigger, `contentClassName` the popup.
 */
const TRIGGER =
    'flex h-11 w-fit items-center justify-between gap-1.5 rounded-md border border-input bg-surface py-2 pr-2.5 pl-3 text-sm text-ink whitespace-nowrap shadow-xs transition-ui outline-none ' +
    'hover:border-line-strong focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 ' +
    'aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-placeholder:text-muted-foreground ' +
    '*:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-1.5 ' +
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

const POPUP =
    'relative isolate z-50 max-h-(--available-height) w-(--anchor-width) min-w-36 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-overlay ring-1 ring-line duration-150 ' +
    'data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2 ' +
    'data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95';

const ITEM =
    'relative flex w-full cursor-default items-center gap-2 rounded-sm py-2 pr-8 pl-2.5 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground ' +
    "data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

const ARROW = "z-10 flex w-full cursor-default items-center justify-center bg-popover py-1 [&_svg:not([class*='size-'])]:size-4";

export default function Select({ options, placeholder, className, contentClassName, value, onValueChange, name, required, disabled, ...triggerProps }) {
    return (
        <SelectPrimitive.Root items={options} value={value === '' || value === undefined ? null : value} onValueChange={onValueChange} name={name} required={required} disabled={disabled}>
            <SelectPrimitive.Trigger className={cn(TRIGGER, className)} {...triggerProps}>
                <SelectPrimitive.Value data-slot="select-value" placeholder={placeholder} className="flex flex-1 text-left" />
                <SelectPrimitive.Icon render={<ChevronDown className="pointer-events-none size-4 text-muted-foreground" />}>{null}</SelectPrimitive.Icon>
            </SelectPrimitive.Trigger>
            <SelectPrimitive.Portal>
                <SelectPrimitive.Positioner side="bottom" sideOffset={4} align="center" alignItemWithTrigger={false} className="isolate z-50">
                    <SelectPrimitive.Popup className={cn(POPUP, contentClassName)}>
                        <SelectPrimitive.ScrollUpArrow className={cn(ARROW, 'top-0')}><ChevronUp /></SelectPrimitive.ScrollUpArrow>
                        <SelectPrimitive.List>
                            {options.map((option) => (
                                <SelectPrimitive.Item key={option.value} value={option.value} disabled={option.disabled} className={ITEM}>
                                    <SelectPrimitive.ItemText className="flex flex-1 shrink-0 gap-2 whitespace-nowrap">{option.label}</SelectPrimitive.ItemText>
                                    <SelectPrimitive.ItemIndicator render={<span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center" />}>
                                        <Check className="pointer-events-none" />
                                    </SelectPrimitive.ItemIndicator>
                                </SelectPrimitive.Item>
                            ))}
                        </SelectPrimitive.List>
                        <SelectPrimitive.ScrollDownArrow className={cn(ARROW, 'bottom-0')}><ChevronDown /></SelectPrimitive.ScrollDownArrow>
                    </SelectPrimitive.Popup>
                </SelectPrimitive.Positioner>
            </SelectPrimitive.Portal>
        </SelectPrimitive.Root>
    );
}
