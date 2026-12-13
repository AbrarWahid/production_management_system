import GuestLayout from '@/Layouts/GuestLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Input } from '@/components/primitives/input';
import { Button } from '@/components/primitives/button';
import { AuthField, AuthHeader, authLinkClass } from '@/components/auth/AuthKit';
import { useEffect } from 'react';
import { toast } from 'sonner';

export default function Register() {
    const { data, setData, post, processing, errors, reset } = useForm({
        name: '',
        email: '',
        password: '',
        password_confirmation: '',
    });

    useEffect(() => {
        if (Object.keys(errors).length > 0) {
            toast.error("Please check the form for errors.");
        }
    }, [errors]);

    const submit = (e) => {
        e.preventDefault();

        post(route('register'), {
            onFinish: () => reset('password', 'password_confirmation'),
        });
    };

    return (
        <GuestLayout>
            <Head title="Register" />
            <AuthHeader eyebrow="Daftar" title="Buat Akun Customer" description="Daftarkan akun untuk mengajukan layanan dan memantau seluruh prosesnya." />

            <form onSubmit={submit} className="space-y-5">
                <AuthField id="name" label="Nama Lengkap / Instansi" error={errors.name}>
                    <Input name="name" value={data.name} autoComplete="name" autoFocus onChange={(e) => setData('name', e.target.value)} required placeholder="Masukkan nama atau instansi" />
                </AuthField>
                <AuthField id="email" label="Alamat Email" error={errors.email}>
                    <Input type="email" name="email" value={data.email} autoComplete="username" onChange={(e) => setData('email', e.target.value)} required placeholder="nama@instansi.com" />
                </AuthField>
                <div className="grid gap-5 sm:grid-cols-2">
                    <AuthField id="password" label="Kata Sandi" error={errors.password}>
                        <Input type="password" name="password" value={data.password} autoComplete="new-password" onChange={(e) => setData('password', e.target.value)} required />
                    </AuthField>
                    <AuthField id="password_confirmation" label="Konfirmasi Kata Sandi" error={errors.password_confirmation}>
                        <Input type="password" name="password_confirmation" value={data.password_confirmation} autoComplete="new-password" onChange={(e) => setData('password_confirmation', e.target.value)} required />
                    </AuthField>
                </div>
                <Button className="h-12 w-full text-base" size="lg" type="submit" loading={processing}>
                    {processing ? 'Memproses...' : 'Daftar Akun'}
                </Button>
            </form>

            <p className="text-body-sm text-ink-secondary">
                Sudah memiliki akun?{' '}
                <Link href={route('login')} className={authLinkClass}>Masuk</Link>
            </p>
        </GuestLayout>
    );
}
