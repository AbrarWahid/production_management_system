import GuestLayout from '@/Layouts/GuestLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Input } from '@/components/primitives/input';
import { Button } from '@/components/primitives/button';
import { AuthField, AuthHeader, AuthNotice, authLinkClass } from '@/components/auth/AuthKit';

export default function ForgotPassword({ status }) {
    const { data, setData, post, processing, errors } = useForm({
        email: '',
    });

    const submit = (e) => {
        e.preventDefault();

        post(route('password.email'));
    };

    return (
        <GuestLayout>
            <Head title="Forgot Password" />
            <AuthHeader eyebrow="Pemulihan akun" title="Lupa Kata Sandi" description="Masukkan email akun Anda. Kami akan mengirimkan tautan untuk mengatur kata sandi baru." />

            {status && <AuthNotice>{status}</AuthNotice>}

            <form onSubmit={submit} className="space-y-5">
                <AuthField id="email" label="Alamat Email" error={errors.email}>
                    <Input type="email" name="email" value={data.email} autoComplete="username" autoFocus onChange={(e) => setData('email', e.target.value)} placeholder="nama@instansi.com" />
                </AuthField>
                <Button className="h-12 w-full text-base" size="lg" type="submit" loading={processing}>Kirim Tautan Reset</Button>
            </form>

            <p className="text-body-sm text-ink-secondary">
                Ingat kata sandi Anda? <Link href={route('login')} className={authLinkClass}>Kembali masuk</Link>
            </p>
        </GuestLayout>
    );
}
