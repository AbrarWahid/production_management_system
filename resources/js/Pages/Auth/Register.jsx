import GuestLayout from '@/Layouts/GuestLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Loader2, UserPlus } from 'lucide-react';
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

            <Card className="w-full border border-slate-100 shadow-2xl shadow-slate-200/40 bg-white/95 backdrop-blur-xl rounded-3xl sm:p-2">
                <CardHeader className="space-y-2 pb-6">
                    <CardTitle className="text-3xl font-bold text-slate-900 tracking-tight">Buat Akun</CardTitle>
                    <CardDescription className="text-base text-slate-500">
                        Lengkapi form di bawah ini untuk mendaftar
                    </CardDescription>
                </CardHeader>
                <form onSubmit={submit}>
                    <CardContent className="space-y-5">
                        <div className="space-y-2.5">
                            <Label htmlFor="name" className={errors.name ? "text-destructive" : "text-slate-700 font-semibold"}>Nama Lengkap</Label>
                            <Input
                                id="name"
                                name="name"
                                value={data.name}
                                autoComplete="name"
                                autoFocus
                                required
                                onChange={(e) => setData('name', e.target.value)}
                                placeholder="Masukkan nama lengkap"
                                className={`h-11 rounded-xl transition-all ${errors.name ? "ring-2 ring-destructive bg-red-50 text-destructive focus-visible:ring-destructive" : "bg-slate-50 focus-visible:ring-primary focus-visible:bg-white"}`}
                            />
                            {errors.name && <p className="text-sm font-medium text-destructive">{errors.name}</p>}
                        </div>

                        <div className="space-y-2.5">
                            <Label htmlFor="email" className={errors.email ? "text-destructive" : "text-slate-700 font-semibold"}>Alamat Email</Label>
                            <Input
                                id="email"
                                type="email"
                                name="email"
                                value={data.email}
                                autoComplete="username"
                                required
                                onChange={(e) => setData('email', e.target.value)}
                                placeholder="Masukkan Email"
                                className={`h-11 rounded-xl transition-all ${errors.email ? "ring-2 ring-destructive bg-red-50 text-destructive focus-visible:ring-destructive" : "bg-slate-50 focus-visible:ring-primary focus-visible:bg-white"}`}
                            />
                            {errors.email && <p className="text-sm font-medium text-destructive">{errors.email}</p>}
                        </div>

                        <div className="space-y-2.5">
                            <Label htmlFor="password" className={errors.password ? "text-destructive" : "text-slate-700 font-semibold"}>Kata Sandi</Label>
                            <Input
                                id="password"
                                type="password"
                                name="password"
                                value={data.password}
                                autoComplete="new-password"
                                required
                                onChange={(e) => setData('password', e.target.value)}
                                placeholder="Masukan password"
                                className={`h-11 rounded-xl transition-all ${errors.password ? "ring-2 ring-destructive bg-red-50 text-destructive focus-visible:ring-destructive" : "bg-slate-50 focus-visible:ring-primary focus-visible:bg-white"}`}
                            />
                            {errors.password && <p className="text-sm font-medium text-destructive">{errors.password}</p>}
                        </div>

                        <div className="space-y-2.5">
                            <Label htmlFor="password_confirmation" className={errors.password_confirmation ? "text-destructive" : "text-slate-700 font-semibold"}>Konfirmasi Kata Sandi</Label>
                            <Input
                                id="password_confirmation"
                                type="password"
                                name="password_confirmation"
                                value={data.password_confirmation}
                                autoComplete="new-password"
                                required
                                onChange={(e) => setData('password_confirmation', e.target.value)}
                                placeholder="Masukan ulang password"
                                className={`h-11 rounded-xl transition-all ${errors.password_confirmation ? "ring-2 ring-destructive bg-red-50 text-destructive focus-visible:ring-destructive" : "bg-slate-50 focus-visible:ring-primary focus-visible:bg-white"}`}
                            />
                            {errors.password_confirmation && <p className="text-sm font-medium text-destructive">{errors.password_confirmation}</p>}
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
                                    <UserPlus className="mr-2 h-5 w-5" />
                                    Daftar Sekarang
                                </>
                            )}
                        </Button>
                        <div className="text-center text-sm text-slate-500">
                            Sudah memiliki akun?{' '}
                            <Link
                                href={route('login')}
                                className="font-semibold text-primary hover:text-primary/80 transition-colors"
                            >
                                Masuk di sini
                            </Link>
                        </div>
                    </CardFooter>
                </form>
            </Card>
        </GuestLayout>
    );
}
