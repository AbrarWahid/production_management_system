import { useForm } from '@inertiajs/react';
import { CheckCircle2 } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/primitives/button';
import { Input } from '@/components/primitives/input';
import { FormField, FormSection } from '@/components/system';

function SavedNotice({ show }) {
    return (
        <p role="status" aria-live="polite" className={`flex items-center gap-1.5 text-body-sm text-status-success-fg transition-opacity duration-(--duration-base) motion-reduce:transition-none ${show ? 'opacity-100' : 'opacity-0'}`}>
            {show && <><CheckCircle2 aria-hidden="true" className="size-4" /> Tersimpan.</>}
        </p>
    );
}

export default function UpdatePasswordForm({ className = '' }) {
    const passwordInput = useRef();
    const currentPasswordInput = useRef();

    const {
        data,
        setData,
        errors,
        put,
        reset,
        processing,
        recentlySuccessful,
    } = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    const updatePassword = (e) => {
        e.preventDefault();

        put(route('password.update'), {
            preserveScroll: true,
            onSuccess: () => reset(),
            onError: (errors) => {
                if (errors.password) {
                    reset('password', 'password_confirmation');
                    passwordInput.current.focus();
                }

                if (errors.current_password) {
                    reset('current_password');
                    currentPasswordInput.current.focus();
                }
            },
        });
    };

    return (
        <FormSection
            index="02"
            title="Ubah Password"
            description="Gunakan password yang panjang dan acak agar akun tetap aman."
            className={className}
        >
            <form onSubmit={updatePassword} className="space-y-5" noValidate>
                <FormField id="current_password" label="Password Saat Ini" error={errors.current_password}>
                    <Input ref={currentPasswordInput} type="password" value={data.current_password} onChange={(e) => setData('current_password', e.target.value)} autoComplete="current-password" />
                </FormField>

                <FormField id="password" label="Password Baru" error={errors.password}>
                    <Input ref={passwordInput} type="password" value={data.password} onChange={(e) => setData('password', e.target.value)} autoComplete="new-password" />
                </FormField>

                <FormField id="password_confirmation" label="Konfirmasi Password Baru" error={errors.password_confirmation}>
                    <Input type="password" value={data.password_confirmation} onChange={(e) => setData('password_confirmation', e.target.value)} autoComplete="new-password" />
                </FormField>

                <div className="flex flex-wrap items-center gap-4">
                    <Button type="submit" size="lg" loading={processing}>Simpan Password</Button>
                    <SavedNotice show={recentlySuccessful} />
                </div>
            </form>
        </FormSection>
    );
}
