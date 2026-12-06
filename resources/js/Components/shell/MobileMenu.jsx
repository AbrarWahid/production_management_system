import { router } from '@inertiajs/react';
import { Dialog } from '@base-ui/react/dialog';
import { Menu as MenuIcon, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Accessible navigation drawer for < lg screens. base-ui Dialog provides the
 * focus trap, Escape, scroll lock and focus return to the trigger.
 * `children` may be a render function receiving `close`.
 */
export default function MobileMenu({ label = 'Buka menu navigasi', title = 'Menu navigasi', side = 'left', children, className }) {
    const [open, setOpen] = useState(false);

    useEffect(() => router.on('navigate', () => setOpen(false)), []);

    const close = () => setOpen(false);

    return (
        <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger
                aria-label={label}
                className={cn('inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink transition-ui outline-none hover:bg-surface-sunken focus-visible:ring-3 focus-visible:ring-ring/40', className)}
            >
                <MenuIcon aria-hidden="true" className="size-5" />
            </Dialog.Trigger>
            <Dialog.Portal>
                <Dialog.Backdrop className="fixed inset-0 z-40 bg-ink/40 transition-opacity duration-(--duration-base) ease-precise data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 supports-backdrop-filter:backdrop-blur-xs" />
                <Dialog.Popup
                    className={cn(
                        'fixed z-50 flex flex-col overflow-y-auto overscroll-contain bg-surface shadow-overlay outline-none transition-[translate,opacity] duration-(--duration-base) ease-precise',
                        side === 'left'
                            ? 'inset-y-2 left-2 w-[min(20rem,calc(100vw-1rem))] rounded-xl data-[ending-style]:-translate-x-4 data-[starting-style]:-translate-x-4'
                            : 'inset-x-2 top-2 max-h-[calc(100dvh-1rem)] rounded-xl data-[ending-style]:-translate-y-3 data-[starting-style]:-translate-y-3',
                        'data-[ending-style]:opacity-0 data-[starting-style]:opacity-0'
                    )}
                >
                    <div className="flex items-center justify-between gap-2 border-b border-line p-2 pl-4">
                        <Dialog.Title className="eyebrow text-ink-muted">{title}</Dialog.Title>
                        <Dialog.Close
                            aria-label="Tutup menu navigasi"
                            className="inline-flex size-11 items-center justify-center rounded-md text-ink transition-ui outline-none hover:bg-surface-sunken focus-visible:ring-3 focus-visible:ring-ring/40"
                        >
                            <X aria-hidden="true" className="size-5" />
                        </Dialog.Close>
                    </div>
                    <div className="flex flex-1 flex-col p-3">{typeof children === 'function' ? children(close) : children}</div>
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
