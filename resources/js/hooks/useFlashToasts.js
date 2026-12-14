import { useEffect } from 'react';
import { toast } from 'sonner';

/** Shows server flash messages (`status` → success, `error` → error) as toasts. */
export function useFlashToasts(flash) {
    useEffect(() => {
        if (flash?.status) {
            toast.success(flash.status);
        }
        if (flash?.error) {
            toast.error(flash.error);
        }
    }, [flash]);
}
