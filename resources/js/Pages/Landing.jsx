import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Field, FieldLabel, FieldError, FieldGroup, FieldDescription } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Loader2, Boxes, ArrowRight, Factory, FileText, Truck, ShieldCheck, Calendar as CalendarIcon } from 'lucide-react';
import { useState } from 'react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

export default function Landing({ auth }) {
    const [step, setStep] = useState(1);
    const { data, setData, post, processing, errors } = useForm({
        request_type: '',
        quantity: 1,
        weight: '',
        target_delivery: '',
        description: '',
        name: '',
        email: '',
        phone: '',
        password: '',
    });

    const submit = (e) => {
        e.preventDefault();
        post(route('public-inquiry.store'));
    };

    const nextStep = (e) => {
        e.preventDefault();
        if (data.request_type && data.quantity && data.description) {
            setStep(2);
        }
    };

    const scrollToForm = () => {
        document.getElementById('rfq-section')?.scrollIntoView({ behavior: 'smooth' });
    };

    return (
        <div className="min-h-screen bg-white">
            <Head title="Produksi Polman - Sistem Manajemen Produksi" />

            {/* Navbar */}
            <nav className="sticky top-0 z-50 border-b border-slate-200 bg-white/80 backdrop-blur-sm">
                <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                            <Boxes className="h-5 w-5" />
                        </div>
                        <span className="font-bold text-lg text-slate-900">Produksi Polman</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button variant="ghost" onClick={scrollToForm}>
                            Request Quotation
                        </Button>
                        {auth.user ? (
                            <Link href={route('dashboard')}>
                                <Button>Dashboard</Button>
                            </Link>
                        ) : (
                            <Link href={route('login')}>
                                <Button variant="outline">Login</Button>
                            </Link>
                        )}
                    </div>
                </div>
            </nav>

            {/* Hero Section */}
            <section className="border-b border-slate-100 py-12 lg:py-24">
                <div className="max-w-6xl mx-auto px-6 py-16 text-center">
                    <span className="inline-block text-xs font-semibold text-primary bg-primary/10 px-4 py-1.5 rounded-full mb-8">
                        Sistem Manajemen Produksi Terpadu
                    </span>
                    <h1 className="text-5xl md:text-6xl font-bold text-slate-900 leading-tight mb-8 max-w-4xl mx-auto tracking-tight">
                        Solusi Manufaktur &amp; Produksi untuk Kebutuhan Anda
                    </h1>
                    <p className="text-xl text-muted-foreground max-w-2xl mx-auto mb-12 leading-relaxed">
                        Polman menyediakan layanan manufaktur presisi, mulai dari pembuatan mold, 
                        komponen mekanik, hingga peralatan bantu pendidikan. Ajukan permintaan penawaran 
                        Anda sekarang.
                    </p>
                    <div className="flex items-center justify-center gap-3">
                        <Button onClick={scrollToForm}>
                            Ajukan Penawaran <ArrowRight className="w-4 h-4" />
                        </Button>
                        <Link href={route('login')}>
                            <Button variant="outline">
                                Login Mitra
                            </Button>
                        </Link>
                    </div>
                </div>
            </section>

            {/* Layanan Section */}
            <section className="border-b border-slate-100 bg-slate-50 py-12 lg:py-24">
                <div className="max-w-6xl mx-auto px-6 py-12">
                    <div className="text-center mb-16">
                        <h2 className="text-3xl font-bold text-slate-900 mb-4">Alur Kerja Kami</h2>
                        <p className="text-lg text-muted-foreground max-w-lg mx-auto">
                            Dari permintaan hingga pengiriman, semua dikelola secara transparan dan terstruktur.
                        </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                        {[
                            { icon: FileText, title: 'Inquiry', desc: 'Customer mengajukan permintaan kebutuhan produksi.' },
                            { icon: ShieldCheck, title: 'Quotation', desc: 'Tim UPM melakukan studi kelayakan dan menyusun penawaran harga.' },
                            { icon: Factory, title: 'Produksi', desc: 'Pekerjaan dieksekusi secara Inhouse atau melalui Vendor (Outhouse).' },
                            { icon: Truck, title: 'Pengiriman', desc: 'Produk selesai diserahterimakan dan tagihan diterbitkan.' },
                        ].map((item, i) => (
                            <Card key={i} className="border-slate-200 shadow-sm text-center bg-white">
                                <CardContent className="pt-8 pb-6 px-6">
                                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary mx-auto mb-4">
                                        <item.icon className="h-6 w-6" />
                                    </div>
                                    <h3 className="font-semibold text-slate-900 mb-2">{item.title}</h3>
                                    <p className="text-sm text-muted-foreground">{item.desc}</p>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                </div>
            </section>

            {/* RFQ Form Section */}
            <section id="rfq-section" className="bg-white py-12 lg:py-24">
                <div className="max-w-6xl mx-auto px-6 py-12">
                    <div className="max-w-xl mx-auto">
                        <div className="text-center mb-12">
                            <h2 className="text-3xl font-bold text-slate-900 mb-4">Request for Quotation</h2>
                            <p className="text-lg text-muted-foreground">
                                Isi formulir di bawah ini untuk mengajukan permintaan penawaran. 
                                Kami akan segera menghubungi Anda.
                            </p>
                        </div>

                        <Card className="border-slate-200 shadow-sm bg-white">
                            <CardHeader className="space-y-1">
                                <div className="flex items-center justify-between">
                                    <CardTitle className="text-xl font-bold">
                                        {step === 1 ? 'Detail Kebutuhan' : 'Buat Akun'}
                                    </CardTitle>
                                    <span className="text-xs font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-full">
                                        Langkah {step}/2
                                    </span>
                                </div>
                                <CardDescription>
                                    {step === 1
                                        ? 'Jelaskan produk atau jasa yang Anda butuhkan.'
                                        : 'Lengkapi data diri untuk membuat akun dan melacak pesanan.'}
                                </CardDescription>
                            </CardHeader>

                            <form onSubmit={step === 1 ? nextStep : submit}>
                                <CardContent>
                                    <FieldGroup>
                                    {/* Step 1 */}
                                    {step === 1 && (
                                        <>
                                            <Field>
                                                <FieldLabel htmlFor="request_type">
                                                    Nama Barang
                                                </FieldLabel>
                                                <Input
                                                    id="request_type"
                                                    type="text"
                                                    value={data.request_type}
                                                    onChange={(e) => setData('request_type', e.target.value)}
                                                    required
                                                    autoFocus
                                                    aria-invalid={!!errors.request_type}
                                                />
                                                <FieldError>{errors.request_type}</FieldError>
                                            </Field>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <Field>
                                                    <FieldLabel htmlFor="quantity">
                                                        Jumlah
                                                    </FieldLabel>
                                                    <Input
                                                        id="quantity"
                                                        type="number"
                                                        min="1"
                                                        value={data.quantity}
                                                        onChange={(e) => setData('quantity', e.target.value)}
                                                        required
                                                        aria-invalid={!!errors.quantity}
                                                    />
                                                    <FieldError>{errors.quantity}</FieldError>
                                                </Field>
                                                <Field>
                                                    <FieldLabel htmlFor="weight">
                                                        Berat (kg) <span className="text-muted-foreground font-normal">(Opsional)</span>
                                                    </FieldLabel>
                                                    <Input
                                                        id="weight"
                                                        type="number"
                                                        step="0.01"
                                                        placeholder="0.00"
                                                        value={data.weight}
                                                        onChange={(e) => setData('weight', e.target.value)}
                                                        aria-invalid={!!errors.weight}
                                                    />
                                                    <FieldError>{errors.weight}</FieldError>
                                                </Field>
                                            </div>

                                            <Field>
                                                <FieldLabel htmlFor="target_delivery">
                                                    Target Delivery <span className="text-muted-foreground font-normal">(Opsional)</span>
                                                </FieldLabel>
                                                <Popover>
                                                    <PopoverTrigger asChild>
                                                        <Button
                                                            variant={"outline"}
                                                            className={cn(
                                                                "w-full justify-start text-left font-normal",
                                                                !data.target_delivery && "text-muted-foreground",
                                                                errors.target_delivery ? "border-destructive text-destructive" : ""
                                                            )}
                                                            aria-invalid={!!errors.target_delivery}
                                                        >
                                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                                            {data.target_delivery ? format(new Date(data.target_delivery), "PPP") : <span>Pilih tanggal</span>}
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-auto p-0" align="start">
                                                        <Calendar
                                                            mode="single"
                                                            selected={data.target_delivery ? new Date(data.target_delivery) : undefined}
                                                            onSelect={(date) => setData('target_delivery', date ? format(date, 'yyyy-MM-dd') : '')}
                                                            initialFocus
                                                        />
                                                    </PopoverContent>
                                                </Popover>
                                                <FieldError>{errors.target_delivery}</FieldError>
                                            </Field>

                                            <Field>
                                                <FieldLabel htmlFor="description">
                                                    Spesifikasi Detail
                                                </FieldLabel>
                                                <Textarea
                                                    id="description"
                                                    placeholder="Jelaskan ukuran, material, jumlah, atau referensi desain..."
                                                    className="min-h-[120px] resize-none"
                                                    value={data.description}
                                                    onChange={(e) => setData('description', e.target.value)}
                                                    required
                                                    aria-invalid={!!errors.description}
                                                />
                                                <FieldError>{errors.description}</FieldError>
                                            </Field>
                                        </>
                                    )}

                                    {/* Step 2 */}
                                    {step === 2 && (
                                        <>
                                            <Field>
                                                <FieldLabel htmlFor="name">
                                                    Pemesan (Nama Lengkap / Divisi / Instansi)
                                                </FieldLabel>
                                                <Input
                                                    id="name"
                                                    type="text"
                                                    placeholder="Nama Lengkap Anda atau PT. XYZ"
                                                    value={data.name}
                                                    onChange={(e) => setData('name', e.target.value)}
                                                    required
                                                    autoFocus
                                                    aria-invalid={!!errors.name}
                                                />
                                                <FieldError>{errors.name}</FieldError>
                                            </Field>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <Field>
                                                    <FieldLabel htmlFor="email">
                                                        Email
                                                    </FieldLabel>
                                                    <Input
                                                        id="email"
                                                        type="email"
                                                        placeholder="m@example.com"
                                                        value={data.email}
                                                        onChange={(e) => setData('email', e.target.value)}
                                                        required
                                                        aria-invalid={!!errors.email}
                                                    />
                                                    <FieldError>{errors.email}</FieldError>
                                                </Field>
                                                <Field>
                                                    <FieldLabel htmlFor="phone">
                                                        No. Telp / WhatsApp
                                                    </FieldLabel>
                                                    <Input
                                                        id="phone"
                                                        type="text"
                                                        placeholder="0812xxxx"
                                                        value={data.phone}
                                                        onChange={(e) => setData('phone', e.target.value)}
                                                        aria-invalid={!!errors.phone}
                                                    />
                                                    <FieldError>{errors.phone}</FieldError>
                                                </Field>
                                            </div>

                                            <Field>
                                                <FieldLabel htmlFor="password">
                                                    Password
                                                </FieldLabel>
                                                <Input
                                                    id="password"
                                                    type="password"
                                                    placeholder="Minimal 8 karakter"
                                                    value={data.password}
                                                    onChange={(e) => setData('password', e.target.value)}
                                                    required
                                                    aria-invalid={!!errors.password}
                                                />
                                                <FieldError>{errors.password}</FieldError>
                                            </Field>
                                            <Field>
                                                <FieldLabel htmlFor="password_confirmation">
                                                    Konfirmasi Password
                                                </FieldLabel>
                                                <Input
                                                    id="password_confirmation"
                                                    type="password"
                                                    value={data.password_confirmation}
                                                    onChange={(e) => setData('password_confirmation', e.target.value)}
                                                    required
                                                    aria-invalid={!!errors.password_confirmation}
                                                />
                                                <FieldError>{errors.password_confirmation}</FieldError>
                                            </Field>
                                        </>
                                    )}
                                    </FieldGroup>
                                </CardContent>

                                <CardFooter className="flex flex-col pt-2 pb-6 px-6">
                                    {step === 1 ? (
                                        <Button className="w-full" type="submit">
                                            Lanjutkan
                                        </Button>
                                    ) : (
                                        <div className="flex gap-3 w-full">
                                            <Button type="button" variant="outline" className="w-1/3" onClick={() => setStep(1)}>
                                                Kembali
                                            </Button>
                                            <Button type="submit" disabled={processing} className="w-2/3">
                                                {processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                                Kirim RFQ
                                            </Button>
                                        </div>
                                    )}
                                </CardFooter>
                            </form>
                        </Card>
                    </div>
                </div>
            </section>

            {/* Footer */}
            <footer className="border-t border-slate-200 bg-slate-50">
                <div className="max-w-6xl mx-auto px-6 py-12 flex flex-col md:flex-row items-center justify-between gap-6">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Boxes className="h-4 w-4" />
                        <span>&copy; {new Date().getFullYear()} Produksi Polman. All rights reserved.</span>
                    </div>
                </div>
            </footer>
        </div>
    );
}
