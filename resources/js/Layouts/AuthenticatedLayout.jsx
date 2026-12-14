import AppShell from '@/Layouts/AppShell';

/** Staff frame of the unified AppShell (kept for existing page imports). */
export default function AuthenticatedLayout(props) {
    return <AppShell frame="staff" {...props} />;
}
