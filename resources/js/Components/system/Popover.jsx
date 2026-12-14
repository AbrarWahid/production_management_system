import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import { cn } from '@/lib/utils';

/**
 * PMS popover on @base-ui/react (focus moves in and returns to the trigger, Escape and outside click close, the
 * popup is positioned against the trigger and flips at the viewport edge). For short reference info, not primary
 * actions.
 *
 * <Popover trigger={<Button variant="outline">Ref</Button>} title="…" description="…" />
 */
export const POPUP =
    'z-50 flex w-72 origin-(--transform-origin) flex-col gap-4 rounded-lg bg-popover p-4 text-sm text-popover-foreground shadow-overlay ring-1 ring-line outline-hidden duration-150 ease-precise ' +
    'data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 ' +
    'data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95';

/** Positioned popup body shared by Popover and DatePicker. */
export function PopoverPopup({ align = 'center', side = 'bottom', sideOffset = 4, className, children }) {
    return (
        <PopoverPrimitive.Portal>
            <PopoverPrimitive.Positioner align={align} side={side} sideOffset={sideOffset} className="isolate z-50">
                <PopoverPrimitive.Popup className={cn(POPUP, className)}>{children}</PopoverPrimitive.Popup>
            </PopoverPrimitive.Positioner>
        </PopoverPrimitive.Portal>
    );
}

export default function Popover({ trigger, title, description, align, contentClassName, children, ...props }) {
    return (
        <PopoverPrimitive.Root {...props}>
            <PopoverPrimitive.Trigger render={trigger} />
            <PopoverPopup align={align} className={contentClassName}>
                {(title || description) && (
                    <div className="flex flex-col gap-1 text-sm">
                        {title && <PopoverPrimitive.Title className="font-medium">{title}</PopoverPrimitive.Title>}
                        {description && <PopoverPrimitive.Description className="text-muted-foreground">{description}</PopoverPrimitive.Description>}
                    </div>
                )}
                {children}
            </PopoverPopup>
        </PopoverPrimitive.Root>
    );
}

export { PopoverPrimitive };
