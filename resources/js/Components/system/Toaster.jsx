import { Toaster as SonnerToaster } from 'sonner';
import { CircleCheck, Info, Loader2, OctagonX, TriangleAlert } from 'lucide-react';

/** PMS flash toasts (sonner): popover surface, hairline border, Lucide icons per kind. Mounted once in app.jsx. */
const ICONS = {
    success: <CircleCheck className="size-4" />,
    info: <Info className="size-4" />,
    warning: <TriangleAlert className="size-4" />,
    error: <OctagonX className="size-4" />,
    loading: <Loader2 className="size-4 animate-spin" />,
};

export default function Toaster(props) {
    return (
        <SonnerToaster
            theme="light"
            className="toaster group"
            icons={ICONS}
            style={{ '--normal-bg': 'var(--popover)', '--normal-text': 'var(--popover-foreground)', '--normal-border': 'var(--border)', '--border-radius': 'var(--radius)' }}
            {...props}
        />
    );
}
