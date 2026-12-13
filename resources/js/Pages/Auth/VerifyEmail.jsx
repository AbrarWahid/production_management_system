import GuestLayout from '@/Layouts/GuestLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button, buttonVariants } from '@/components/primitives/button';
import { AuthHeader, AuthNotice } from '@/components/auth/AuthKit';
import { cn } from '@/lib/utils';

export default function VerifyEmail({ status }) {
    const { post, processing } = useForm({});

    const submit = (e) => {
        e.preventDefault();

        post(route('verification.send'));
    };

    return (
        <GuestLayout>
            <Head title="Email Verification" />
            <AuthHeader
                eyebrow="Verifikasi email"
                title="Periksa Kotak Masuk Anda"
                description="Terima kasih telah mendaftar. Sebelum mulai, verifikasi alamat email Anda melalui tautan yang baru saja kami kirim. Jika belum menerima email, kami dapat mengirimkannya kembali."
            />

            {status === 'verification-link-sent' && (
                <AuthNotice>Tautan verifikasi baru telah dikirim ke alamat email yang Anda daftarkan.</AuthNotice>
            )}

            <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
                <Button className="h-12 flex-1 text-base" size="lg" type="submit" loading={processing}>Kirim Ulang Email Verifikasi</Button>
                <Link href={route('logout')} method="post" as="button" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'h-12 text-base')}>
                    Keluar
                </Link>
            </form>
        </GuestLayout>
    );
}
