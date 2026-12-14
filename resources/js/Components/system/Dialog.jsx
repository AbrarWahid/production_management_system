import { AlertDialog as DialogPrimitive } from '@base-ui/react/alert-dialog';
import { cn } from '@/lib/utils';
import Button from './Button';

/**
 * PMS modal dialog for confirmations and short forms, on @base-ui/react alert-dialog: focus is trapped inside and
 * returns to the opener, Escape closes, the page behind is inert and does not scroll. Controlled by the caller.
 *
 * <Dialog open onOpenChange className>
 *   <Dialog.Header><Dialog.Title/><Dialog.Description/></Dialog.Header>
 *   …body…
 *   <Dialog.Footer><Dialog.Close>Batal</Dialog.Close><Button>…</Button></Dialog.Footer>
 * </Dialog>
 */
export default function Dialog({ open, onOpenChange, className, children }) {
    return (
        <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Backdrop className="fixed inset-0 isolate z-50 bg-ink/40 duration-200 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
                <DialogPrimitive.Popup
                    className={cn(
                        'fixed top-1/2 left-1/2 z-50 grid w-full max-w-xs -translate-x-1/2 -translate-y-1/2 gap-6 rounded-xl bg-popover p-6 text-popover-foreground shadow-overlay ring-1 ring-line duration-200 ease-precise outline-none sm:max-w-lg',
                        'data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
                        className,
                    )}
                >
                    {children}
                </DialogPrimitive.Popup>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

Dialog.Header = function DialogHeader({ className, ...props }) {
    return <div className={cn('grid grid-rows-[auto_1fr] place-items-center gap-1.5 text-center sm:place-items-start sm:text-left', className)} {...props} />;
};

Dialog.Title = function DialogTitle({ className, ...props }) {
    return <DialogPrimitive.Title className={cn('text-heading-3 text-ink', className)} {...props} />;
};

Dialog.Description = function DialogDescription({ className, ...props }) {
    return <DialogPrimitive.Description className={cn('text-body-sm text-balance text-ink-muted md:text-pretty', className)} {...props} />;
};

Dialog.Footer = function DialogFooter({ className, ...props }) {
    return <div className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)} {...props} />;
};

/** Secondary "cancel" action that closes the dialog. */
Dialog.Close = function DialogClose({ variant = 'outline', size = 'md', className, ...props }) {
    return <DialogPrimitive.Close className={className} render={<Button variant={variant} size={size} />} {...props} />;
};
