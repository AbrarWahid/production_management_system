import GuestLayout from '@/Layouts/GuestLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Loader2, LogIn } from 'lucide-react';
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

            <Card className="w-full border border-slate-100 shadow-2xl shadow-slate-200/40 bg-white/95 backdrop-blur-xl rounded-3xl sm:p-2">
                <CardHeader className="space-y-2 pb-6">
                    <CardTitle className="text-3xl font-bold text-slate-900 tracking-tight">Selamat Datang</CardTitle>
                    <CardDescription className="text-base text-slate-500">
                        Silakan masuk untuk mengakses dan mengelola layanan Anda.
                    </CardDescription>
                </CardHeader>
                <form onSubmit={submit}>
                    <CardContent className="space-y-5">
                        <div className="space-y-2.5">
                            <Label htmlFor="email" className={errors.email ? "text-destructive" : "text-slate-700 font-semibold"}>Alamat Email</Label>
                            <Input
                                id="email"
                                type="email"
                                name="email"
                                value={data.email}
                                autoComplete="username"
                                autoFocus
                                onChange={(e) => setData('email', e.target.value)}
                                placeholder="Masukkan Email"
                                className={`h-11 rounded-xl transition-all ${errors.email ? "ring-2 ring-destructive bg-red-50 text-destructive focus-visible:ring-destructive" : "bg-slate-50 focus-visible:ring-primary focus-visible:bg-white"}`}
                            />
                            {errors.email && <p className="text-sm font-medium text-destructive">{errors.email}</p>}
                        </div>

                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                                <Label htmlFor="password" className={errors.password ? "text-destructive" : "text-slate-700 font-semibold"}>Kata Sandi</Label>
                                {canResetPassword && (
                                    <Link
                                        href={route('password.request')}
                                        className="text-sm font-medium text-primary hover:text-primary/80 transition-colors"
                                    >
                                        Lupa kata sandi?
                                    </Link>
                                )}
                            </div>
                            <Input
                                id="password"
                                type="password"
                                name="password"
                                value={data.password}
                                autoComplete="current-password"
                                onChange={(e) => setData('password', e.target.value)}
                                placeholder="Masukan Password"
                                className={`h-11 rounded-xl transition-all ${errors.password ? "ring-2 ring-destructive bg-red-50 text-destructive focus-visible:ring-destructive" : "bg-slate-50 focus-visible:ring-primary focus-visible:bg-white"}`}
                            />
                            {errors.password && <p className="text-sm font-medium text-destructive">{errors.password}</p>}
                        </div>

                        <div className="flex items-center space-x-3 pt-2">
                            <Checkbox
                                id="remember"
                                name="remember"
                                checked={data.remember}
                                onCheckedChange={(checked) => setData('remember', checked)}
                                className="rounded-[4px]"
                            />
                            <Label
                                htmlFor="remember"
                                className="text-sm font-medium text-slate-600 leading-none cursor-pointer peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                            >
                                Ingat saya
                            </Label>
                        </div>
                    </CardContent>
                    <CardFooter className="flex flex-col space-y-5 pt-2 pb-6">
                        <Button className="w-full h-12 text-base font-semibold rounded-xl shadow-md transition-all hover:shadow-lg active:scale-[0.98]" type="submit" disabled={processing}>
                            {processing ? (
                                <>
                                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                                    Memproses...
                                </>
                            ) : (
                                <>
                                    <LogIn className="mr-2 h-5 w-5" />
                                    Masuk ke Akun
                                </>
                            )}
                        </Button>
                        <div className="text-center text-sm text-slate-500">
                            Belum memiliki akun?{' '}
                            <Link href={route('register')} className="font-semibold text-primary hover:text-primary/80 transition-colors">
                                Daftar Sekarang
                            </Link>
                        </div>
                    </CardFooter>
                </form>
            </Card>
        </GuestLayout>
    );
}
