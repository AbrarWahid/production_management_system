import Dialog from '@/components/system/Dialog';
import Button from '@/components/system/Button';

/**
 * Controlled confirmation dialog: the caller owns `open` and decides when to
 * close it, so existing action handlers can be passed to `onConfirm` unchanged.
 */
export default function ConfirmDialog({
    open,
    onOpenChange,
    title,
    description,
    confirmLabel = 'Ya, Lanjutkan',
    cancelLabel = 'Batal',
    tone = 'default',
    loading = false,
    onConfirm,
    children,
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
                <Dialog.Header>
                    <Dialog.Title>{title}</Dialog.Title>
                    {description && <Dialog.Description>{description}</Dialog.Description>}
                </Dialog.Header>
                {children}
                <Dialog.Footer>
                    <Dialog.Close disabled={loading}>{cancelLabel}</Dialog.Close>
                    <Button variant={tone === 'danger' ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>
                        {confirmLabel}
                    </Button>
                </Dialog.Footer>
            </Dialog>
    );
}
