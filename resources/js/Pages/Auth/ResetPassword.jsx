import GuestLayout from '@/Layouts/GuestLayout';
import { Head, useForm } from '@inertiajs/react';
import { Input } from '@/components/primitives/input';
import { Button } from '@/components/primitives/button';
import { AuthField, AuthHeader } from '@/components/auth/AuthKit';

export default function ResetPassword({ token, email }) {
    const { data, setData, post, processing, errors, reset } = useForm({
        token: token,
        email: email,
        password: '',
        password_confirmation: '',
    });

    const submit = (e) => {
        e.preventDefault();

        post(route('password.store'), {
            onFinish: () => reset('password', 'password_confirmation'),
        });
    };

    return (
        <GuestLayout>
            <Head title="Reset Password" />
            <AuthHeader eyebrow="Pemulihan akun" title="Atur Kata Sandi Baru" description="Gunakan kata sandi yang kuat dan belum pernah Anda pakai sebelumnya." />

            <form onSubmit={submit} className="space-y-5">
                <AuthField id="email" label="Alamat Email" error={errors.email}>
                    <Input type="email" name="email" value={data.email} autoComplete="username" onChange={(e) => setData('email', e.target.value)} />
                </AuthField>
                <AuthField id="password" label="Kata Sandi Baru" error={errors.password}>
                    <Input type="password" name="password" value={data.password} autoComplete="new-password" autoFocus onChange={(e) => setData('password', e.target.value)} />
                </AuthField>
                <AuthField id="password_confirmation" label="Konfirmasi Kata Sandi" error={errors.password_confirmation}>
                    <Input type="password" name="password_confirmation" value={data.password_confirmation} autoComplete="new-password" onChange={(e) => setData('password_confirmation', e.target.value)} />
                </AuthField>
                <Button className="h-12 w-full text-base" size="lg" type="submit" loading={processing}>Simpan Kata Sandi</Button>
            </form>
        </GuestLayout>
    );
}
