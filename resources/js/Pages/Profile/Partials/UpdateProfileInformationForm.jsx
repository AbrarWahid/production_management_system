import { Link, useForm, usePage } from '@inertiajs/react';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/primitives/button';
import { Input } from '@/components/primitives/input';
import { FormField, FormSection } from '@/components/system';
import { authLinkClass } from '@/components/auth/AuthKit';

function SavedNotice({ show }) {
    return (
        <p role="status" aria-live="polite" className={`flex items-center gap-1.5 text-body-sm text-status-success-fg transition-opacity duration-(--duration-base) motion-reduce:transition-none ${show ? 'opacity-100' : 'opacity-0'}`}>
            {show && <><CheckCircle2 aria-hidden="true" className="size-4" /> Tersimpan.</>}
        </p>
    );
}

export default function UpdateProfileInformation({
    mustVerifyEmail,
    status,
    className = '',
}) {
    const user = usePage().props.auth.user;

    const { data, setData, patch, errors, processing, recentlySuccessful } =
        useForm({
            name: user.name,
            email: user.email,
        });

    const submit = (e) => {
        e.preventDefault();

        patch(route('profile.update'));
    };

    return (
        <FormSection
            index="01"
            title="Informasi Profil"
            description="Perbarui nama dan alamat email akun Anda."
            className={className}
        >
            <form onSubmit={submit} className="space-y-5" noValidate>
                <FormField id="name" label="Nama" error={errors.name}>
                    <Input value={data.name} onChange={(e) => setData('name', e.target.value)} required autoComplete="name" />
                </FormField>

                <FormField id="email" label="Email" error={errors.email}>
                    <Input type="email" value={data.email} onChange={(e) => setData('email', e.target.value)} required autoComplete="username" />
                </FormField>

                {mustVerifyEmail && user.email_verified_at === null && (
                    <div className="space-y-2 rounded-lg border border-status-warning-line bg-status-warning-bg p-4 text-body-sm text-status-warning-fg">
                        <p>
                            Alamat email Anda belum terverifikasi.{' '}
                            <Link href={route('verification.send')} method="post" as="button" className={authLinkClass}>
                                Kirim ulang email verifikasi.
                            </Link>
                        </p>
                        {status === 'verification-link-sent' && (
                            <p role="status" className="font-medium text-status-success-fg">
                                Tautan verifikasi baru telah dikirim ke alamat email Anda.
                            </p>
                        )}
                    </div>
                )}

                <div className="flex flex-wrap items-center gap-4">
                    <Button type="submit" size="lg" loading={processing}>Simpan Profil</Button>
                    <SavedNotice show={recentlySuccessful} />
                </div>
            </form>
        </FormSection>
    );
}
