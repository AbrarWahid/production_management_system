import GuestLayout from '@/Layouts/GuestLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Package, User, Mail, KeyRound, Loader2, LogIn } from 'lucide-react';
import { useState } from 'react';

export default function Welcome({ auth }) {
    const [step, setStep] = useState(1);
    const { data, setData, post, processing, errors } = useForm({
        request_type: '',
        description: '',
        name: '',
        email: '',
        password: '',
    });

    const submit = (e) => {
        e.preventDefault();
        post(route('public-inquiry.store'));
    };

    const nextStep = (e) => {
        e.preventDefault();
        if (data.request_type && data.description) {
            setStep(2);
        }
    };

    return (
        <GuestLayout>
            <Head title="Manufaktur B2B - Request for Quotation" />
            
            <div className="w-full max-w-[450px] mx-auto">
                <div className="flex justify-end mb-4">
                    {auth.user ? (
                        <Link href={route('dashboard')}>
                            <Button variant="ghost" size="sm">Go to Dashboard</Button>
                        </Link>
                    ) : (
                        <Link href={route('login')}>
                            <Button variant="ghost" size="sm" className="gap-2 text-muted-foreground">
                                <LogIn className="w-4 h-4" /> Login Mitra
                            </Button>
                        </Link>
                    )}
                </div>

                <Card className="w-full border-none shadow-xl bg-white">
                    <CardHeader className="space-y-1">
                        <div className="flex items-center justify-between mb-2">
                            <CardTitle className="text-2xl font-bold">
                                {step === 1 ? 'Request Quotation' : 'Data Diri & Akun'}
                            </CardTitle>
                            <span className="text-xs font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-full">
                                {step}/2
                            </span>
                        </div>
                        <CardDescription>
                            {step === 1 
                                ? 'Isi detail kebutuhan (RFQ) Anda di bawah ini.' 
                                : 'Buat akun untuk melacak pesanan dan menerima tagihan.'}
                        </CardDescription>
                    </CardHeader>
                    
                    <form onSubmit={step === 1 ? nextStep : submit}>
                        <CardContent className="space-y-4">
                            {/* Tahap 1: Kebutuhan (RFQ) */}
                            {step === 1 && (
                                <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-500">
                                    <div className="space-y-2">
                                        <Label htmlFor="request_type" className={errors.request_type ? "text-destructive" : ""}>Jenis Layanan / Produk</Label>
                                        <Input
                                            id="request_type"
                                            type="text"
                                            placeholder="Contoh: Pembuatan Mold Injeksi"
                                            className={errors.request_type ? "ring-2 ring-destructive bg-red-50 text-destructive focus-visible:ring-destructive" : ""}
                                            value={data.request_type}
                                            onChange={(e) => setData('request_type', e.target.value)}
                                            required
                                            autoFocus
                                        />
                                        {errors.request_type && <p className="text-sm font-medium text-destructive">{errors.request_type}</p>}
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="description" className={errors.description ? "text-destructive" : ""}>Spesifikasi Detail</Label>
                                        <Textarea
                                            id="description"
                                            placeholder="Jelaskan ukuran, material, atau referensi desain..."
                                            className={`min-h-[120px] resize-none ${errors.description ? "ring-2 ring-destructive bg-red-50 text-destructive focus-visible:ring-destructive" : ""}`}
                                            value={data.description}
                                            onChange={(e) => setData('description', e.target.value)}
                                            required
                                        />
                                        {errors.description && <p className="text-sm font-medium text-destructive">{errors.description}</p>}
                                    </div>

                                    <Button type="submit" className="w-full mt-6">
                                        Lanjutkan
                                    </Button>
                                </div>
                            )}

                            {/* Tahap 2: Data Diri (Registrasi) */}
                            {step === 2 && (
                                <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-500">
                                    <div className="space-y-2">
                                        <Label htmlFor="name" className={errors.name ? "text-destructive" : ""}>Nama Perusahaan / Diri</Label>
                                        <Input
                                            id="name"
                                            type="text"
                                            placeholder="PT. XYZ atau Nama Anda"
                                            className={errors.name ? "ring-2 ring-destructive bg-red-50 text-destructive focus-visible:ring-destructive" : ""}
                                            value={data.name}
                                            onChange={(e) => setData('name', e.target.value)}
                                            required
                                            autoFocus
                                        />
                                        {errors.name && <p className="text-sm font-medium text-destructive">{errors.name}</p>}
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="email" className={errors.email ? "text-destructive" : ""}>Alamat Email</Label>
                                        <Input
                                            id="email"
                                            type="email"
                                            placeholder="m@example.com"
                                            className={errors.email ? "ring-2 ring-destructive bg-red-50 text-destructive focus-visible:ring-destructive" : ""}
                                            value={data.email}
                                            onChange={(e) => setData('email', e.target.value)}
                                            required
                                        />
                                        {errors.email && <p className="text-sm font-medium text-destructive">{errors.email}</p>}
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="password" className={errors.password ? "text-destructive" : ""}>Kata Sandi (Untuk Login Nanti)</Label>
                                        <Input
                                            id="password"
                                            type="password"
                                            placeholder="Minimal 8 karakter"
                                            className={errors.password ? "ring-2 ring-destructive bg-red-50 text-destructive focus-visible:ring-destructive" : ""}
                                            value={data.password}
                                            onChange={(e) => setData('password', e.target.value)}
                                            required
                                        />
                                        {errors.password && <p className="text-sm font-medium text-destructive">{errors.password}</p>}
                                    </div>

                                    <div className="flex gap-3 pt-2">
                                        <Button type="button" variant="outline" className="w-1/3" onClick={() => setStep(1)}>
                                            Kembali
                                        </Button>
                                        <Button type="submit" disabled={processing} className="w-2/3">
                                            {processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                            Kirim RFQ
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </form>
                </Card>
            </div>
        </GuestLayout>
    );
}
