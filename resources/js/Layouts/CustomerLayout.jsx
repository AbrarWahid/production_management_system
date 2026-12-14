import AppShell from '@/Layouts/AppShell';

/** Customer frame of the unified AppShell (kept for existing page imports). */
export default function CustomerLayout(props) {
    return <AppShell frame="customer" {...props} />;
}
