import GuestLayout from '@/Layouts/GuestLayout';
import { Head, useForm } from '@inertiajs/react';
import { Input } from '@/components/primitives/input';
import { Button } from '@/components/primitives/button';
import { AuthField, AuthHeader } from '@/components/auth/AuthKit';

export default function ConfirmPassword() {
    const { data, setData, post, processing, errors, reset } = useForm({
        password: '',
    });

    const submit = (e) => {
        e.preventDefault();

        post(route('password.confirm'), {
            onFinish: () => reset('password'),
        });
    };

    return (
        <GuestLayout>
            <Head title="Confirm Password" />
            <AuthHeader eyebrow="Area aman" title="Konfirmasi Kata Sandi" description="Ini adalah area aman aplikasi. Konfirmasikan kata sandi Anda sebelum melanjutkan." />

            <form onSubmit={submit} className="space-y-5">
                <AuthField id="password" label="Kata Sandi" error={errors.password}>
                    <Input type="password" name="password" value={data.password} autoComplete="current-password" autoFocus onChange={(e) => setData('password', e.target.value)} />
                </AuthField>
                <Button className="h-12 w-full text-base" size="lg" type="submit" loading={processing}>Konfirmasi</Button>
            </form>
        </GuestLayout>
    );
}
