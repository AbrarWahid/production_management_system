import GuestLayout from '@/Layouts/GuestLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Input } from '@/components/primitives/input';
import { Label } from '@/components/primitives/label';
import { Button } from '@/components/primitives/button';
import { Checkbox } from '@/components/primitives/checkbox';
import { AuthField, AuthHeader, authLinkClass } from '@/components/auth/AuthKit';
import { useEffect } from 'react';
import { toast } from 'sonner';

export default function Login({ status, canResetPassword }) {
    const { data, setData, post, processing, errors, reset } = useForm({
        email: '',
        password: '',
        remember: false,
    });

    useEffect(() => {
        if (status) {
            toast.success(status);
        }
    }, [status]);

    useEffect(() => {
        if (errors.email) {
            toast.error(errors.email);
        }
    }, [errors]);

    const submit = (e) => {
        e.preventDefault();

        post(route('login'), {
            onFinish: () => reset('password'),
        });
    };

    return (
        <GuestLayout>
            <Head title="Log in" />
            <AuthHeader eyebrow="Masuk" title="Selamat Datang" description="Silakan masuk untuk mengakses dan mengelola layanan Anda." />

            <form onSubmit={submit} className="space-y-5">
                <AuthField id="email" label="Alamat Email" error={errors.email}>
                    <Input type="email" name="email" value={data.email} autoComplete="username" autoFocus onChange={(e) => setData('email', e.target.value)} placeholder="nama@instansi.com" />
                </AuthField>

                <AuthField
                    id="password"
                    label="Kata Sandi"
                    error={errors.password}
                    aside={canResetPassword && <Link href={route('password.request')} className={`${authLinkClass} text-body-sm`}>Lupa kata sandi?</Link>}
                >
                    <Input type="password" name="password" value={data.password} autoComplete="current-password" onChange={(e) => setData('password', e.target.value)} placeholder="Masukkan kata sandi" />
                </AuthField>

                <div className="flex min-h-11 items-center gap-3">
                    <Checkbox id="remember" name="remember" checked={data.remember} onCheckedChange={(checked) => setData('remember', checked)} />
                    <Label htmlFor="remember" className="cursor-pointer text-body-sm text-ink-secondary">Ingat saya</Label>
                </div>

                <Button className="h-12 w-full text-base" size="lg" type="submit" loading={processing}>
                    {processing ? 'Memproses...' : 'Masuk ke Akun'}
                </Button>
            </form>

            <p className="text-body-sm text-ink-secondary">
                Belum memiliki akun?{' '}
                <Link href={route('register')} className={authLinkClass}>Daftar Sekarang</Link>
            </p>
        </GuestLayout>
    );
}
