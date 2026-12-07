import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import CustomerLayout from '@/Layouts/CustomerLayout';
import { Head, usePage } from '@inertiajs/react';
import { PageHeader } from '@/components/system';
import { cn } from '@/lib/utils';
import DeleteUserForm from './Partials/DeleteUserForm';
import UpdatePasswordForm from './Partials/UpdatePasswordForm';
import UpdateProfileInformationForm from './Partials/UpdateProfileInformationForm';

const ROLE_LABELS = {
    customer: 'Customer',
    staff_dpb: 'Staff DPB', ketua_dpb: 'Ketua DPB',
    staff_ppc: 'Staff PPC', ketua_ppc: 'Ketua PPC',
    staff_logistik: 'Staff Logistik', ketua_logistik: 'Ketua Logistik',
    staff_finance: 'Staff Finance', ketua_finance: 'Ketua Finance',
};

export default function Edit({ mustVerifyEmail, status }) {
    const user = usePage().props.auth.user;
    const isCustomer = user?.role === 'customer';
    const Layout = isCustomer ? CustomerLayout : AuthenticatedLayout;

    return (
        <Layout>
            <Head title="Profile" />

            <div className={cn('space-y-stack', !isCustomer && 'mx-auto max-w-content px-gutter py-8')}>
                <PageHeader
                    eyebrow="Akun"
                    title="Profil Saya"
                    description="Kelola informasi akun, password, dan keamanan akses Anda."
                />

                <dl className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
                    {[['Nama', user?.name], ['Email', user?.email], ['Peran', ROLE_LABELS[user?.role] ?? user?.role]].map(([label, value]) => (
                        <div key={label} className="min-w-0 space-y-1.5 bg-surface p-4">
                            <dt className="eyebrow text-ink-muted">{label}</dt>
                            <dd className="truncate text-body font-medium text-ink" title={value}>{value}</dd>
                        </div>
                    ))}
                </dl>

                <UpdateProfileInformationForm mustVerifyEmail={mustVerifyEmail} status={status} />
                <UpdatePasswordForm />
                <DeleteUserForm />
            </div>
        </Layout>
    );
}
