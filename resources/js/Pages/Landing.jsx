import { Head, Link, useForm } from '@inertiajs/react';
import { motion } from 'framer-motion';
import ApplicationLogo from '@/Components/ApplicationLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Field, FieldLabel, FieldError, FieldGroup, FieldDescription } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Loader2, Boxes, ArrowRight, Factory, FileText, Truck, ShieldCheck, Calendar as CalendarIcon, Plus, Trash2, Wrench, MessageSquare, GraduationCap, X } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useState, useEffect, Fragment } from 'react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Dialog, Transition, TransitionChild, DialogPanel } from '@headlessui/react';

const serviceOptions = [
    {
        id: 'Produksi Rekayasa',
        title: 'Produksi Rekayasa',
        description: 'Pembuatan spare part, produk rekayasa, atau manufaktur khusus sesuai desain dan kebutuhan Anda.',
        icon: Wrench,
        color: 'from-blue-500 to-indigo-600',
        bg: 'bg-blue-50',
        iconColor: 'text-blue-600',
        borderColor: 'border-blue-200 hover:border-blue-500',
        shadowColor: 'hover:shadow-blue-500/20'
    },
    {
        id: 'Konsultasi',
        title: 'Konsultasi',
        description: 'Dapatkan solusi dan rekomendasi teknis dari tenaga ahli untuk kebutuhan desain, manufaktur, dan teknologi.',
        icon: MessageSquare,
        color: 'from-emerald-500 to-teal-600',
        bg: 'bg-emerald-50',
        iconColor: 'text-emerald-600',
        borderColor: 'border-emerald-200 hover:border-emerald-500',
        shadowColor: 'hover:shadow-emerald-500/20'
    },
    {
        id: 'Pelatihan',
        title: 'Pelatihan',
        description: 'Tingkatkan kompetensi melalui program pelatihan di bidang teknologi, manufaktur, dan keahlian terkait.',
        icon: GraduationCap,
        color: 'from-orange-500 to-rose-600',
        bg: 'bg-orange-50',
        iconColor: 'text-orange-600',
        borderColor: 'border-orange-200 hover:border-orange-500',
        shadowColor: 'hover:shadow-orange-500/20'
    }
];

export default function Landing({ auth }) {
    const [step, setStep] = useState(1);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [imageLoaded, setImageLoaded] = useState(false);

    useEffect(() => {
        const img = new Image();
        img.src = '/images/PolmanBandung.png';
        img.onload = () => {
            setImageLoaded(true);
        };
    }, []);

    const { data, setData, post, processing, errors } = useForm({
        request_type: '',
        details: {
            pemesan: '',
            kontak: '',
            nama_barang: '',
            jumlah: '',
            berat: '',
            target_delivery: '',
            keterangan: '',
            tanggal_pelaksanaan: '',
            terms_of_reference: '',
            terms_of_payment: '',
            descriptions: [{ judul: '', deskripsi: '' }]
        },
        attachment: null,
        name: '',
        email: '',
        phone: '',
        password: '',
        password_confirmation: '',
    });

    const submit = (e) => {
        e.preventDefault();
        post(route('public-inquiry.store'), {
            forceFormData: true,
            onSuccess: () => setIsModalOpen(false)
        });
    };

    const handleDetailChange = (field, value) => {
        setData('details', { ...data.details, [field]: value });
    };

    const addDescriptionRow = () => {
        setData('details', {
            ...data.details,
            descriptions: [...data.details.descriptions, { judul: '', deskripsi: '' }]
        });
    };

    const removeDescriptionRow = (index) => {
        const newDescriptions = [...data.details.descriptions];
        newDescriptions.splice(index, 1);
        setData('details', { ...data.details, descriptions: newDescriptions });
    };

    const handleDescriptionChange = (index, field, value) => {
        const newDescriptions = [...data.details.descriptions];
        newDescriptions[index][field] = value;
        setData('details', { ...data.details, descriptions: newDescriptions });
    };

    const nextStep = (e) => {
        e.preventDefault();
        if (data.request_type) {
            setStep(2);
        }
    };

    const scrollToForm = () => {
        document.getElementById('rfq-section')?.scrollIntoView({ behavior: 'smooth' });
    };

    const openServiceModal = (type) => {
        setData('request_type', type);
        setStep(1);
        setIsModalOpen(true);
    };

    const closeServiceModal = () => {
        setIsModalOpen(false);
    };

    return (
        <div className="flex flex-col min-h-screen bg-white">
            <Head title="Produksi Polman - Sistem Manajemen Produksi" />

            {/* Navbar */}
            <header className="sticky top-0 z-50 w-full bg-slate-50/80 backdrop-blur-md">
                <div className="flex items-center justify-between px-4 lg:px-8 py-4 max-w-7xl mx-auto">
                    {/* Left: Brand Logo */}
                    <Link href="/" className="shrink-0 flex items-center gap-4">
                        <img src="/images/logo-polman-teks.webp" alt="Logo Polman" className="h-8 md:h-10 w-auto object-contain" />
                        <img src="/images/logo-blu-speed.png" alt="Logo BLU Speed" className="h-10 md:h-12 w-auto object-contain" />
                    </Link>

                    {/* Right: CTA Button */}
                    <div className="flex items-center justify-end">
                        {auth.user ? (
                            <Link href={route('dashboard')}>
                                <Button className="group relative flex items-center h-10 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-medium overflow-hidden cursor-pointer shadow-md w-full sm:w-auto">
                                    <div className="absolute right-1 group-hover:right-[calc(100%-36px)] flex items-center justify-center w-8 h-8 rounded-full bg-primary-foreground text-primary transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] z-10">
                                        <ArrowRight className="w-4 h-4" />
                                    </div>
                                    <span className="whitespace-nowrap font-bold pl-4 pr-11 group-hover:translate-x-9 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]">
                                        Dashboard
                                    </span>
                                </Button>
                            </Link>
                        ) : (
                            <Link href={route('login')}>
                                <Button className="group relative flex items-center h-10 rounded-full bg-primary hover:bg-primary text-primary-foreground text-sm font-medium overflow-hidden cursor-pointer shadow-md hover:shadow-lg w-full sm:w-auto">
                                    <div className="absolute right-1 group-hover:right-[calc(100%-36px)] flex items-center justify-center w-8 h-8 rounded-full bg-white text-primary transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] z-10">
                                        <ArrowRight className="w-4 h-4" />
                                    </div>
                                    <span className="whitespace-nowrap font-bold pl-4 pr-11 group-hover:translate-x-9 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]">
                                        Login
                                    </span>
                                </Button>
                            </Link>
                        )}
                    </div>
                </div>
            </header>


            {/* Main Content Area */}
            <main className="flex-1 flex flex-col">
                {/* Hero Section */}
                <section className="relative flex-1 flex flex-col justify-center border-b border-slate-100 py-16 lg:py-20 bg-slate-900 overflow-hidden">
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: imageLoaded ? 1 : 0 }}
                    transition={{ duration: 1.5, ease: "easeInOut" }}
                    className="absolute inset-0 bg-cover bg-center"
                    style={{ backgroundImage: "url('/images/PolmanBandung.png')" }}
                />
                <div className="absolute inset-0 bg-slate-900/80 backdrop-blur-[2px] z-0"></div>
                <div className="relative z-10 max-w-6xl mx-auto px-6 py-8 text-center">
                    <motion.span
                        initial={{ opacity: 0, y: -20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                        className="inline-block text-xs font-bold text-emerald-400 bg-emerald-400/10 border border-emerald-400/20 px-4 py-1.5 rounded-full mb-8 shadow-sm tracking-wide uppercase"
                    >
                        Layanan Produksi & Pengembangan Kompetensi
                    </motion.span>

                    <motion.h1
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, delay: 0.1 }}
                        className="text-5xl md:text-6xl lg:text-7xl font-extrabold text-white leading-tight mb-8 max-w-4xl mx-auto tracking-tight drop-shadow-md"
                    >
                        Solusi Produksi, &amp; Pelatihan & Konsultasi untuk Kebutuhan Anda
                    </motion.h1>

                    <motion.p
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, delay: 0.2 }}
                        className="text-xl md:text-2xl text-slate-300 max-w-3xl mx-auto mb-12 leading-relaxed font-medium drop-shadow-sm"
                    >
                        Dapatkan layanan produksi, pelatihan, dan konsultasi yang mendukung kebutuhan industri, pendidikan, dan pengembangan kompetensi.
                    </motion.p>

                    <motion.div
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.5, delay: 0.3, type: 'spring', stiffness: 200 }}
                        className="flex flex-col sm:flex-row items-center justify-center gap-4"
                    >
                        <Button onClick={scrollToForm} size="lg" className="h-14 px-8 text-base font-bold rounded-full shadow-lg shadow-primary/30 transition-all hover:scale-105 active:scale-95">
                            Jelajahi Layanan <ArrowRight className="ml-2 w-5 h-5" />
                        </Button>
                        <Link href={route('login')} className="w-full sm:w-auto">
                            <Button variant="outline" size="lg" className="w-full sm:w-auto h-14 px-8 text-base font-bold rounded-full bg-white/10 text-white border-white/20 hover:bg-white/20 hover:text-white transition-all backdrop-blur-sm">
                                Login
                            </Button>
                        </Link>
                    </motion.div>
                </div>
            </section>

            {/* Layanan Section */}
            <section className="relative flex-1 flex flex-col justify-center border-b border-slate-100 bg-slate-50 py-16 lg:py-28 overflow-hidden">
                <div className="absolute top-0 right-0 w-96 h-96 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
                <div className="absolute bottom-0 left-0 w-96 h-96 bg-blue-500/5 rounded-full blur-3xl translate-y-1/2 -translate-x-1/2"></div>
                <div className="relative z-10 max-w-6xl mx-auto px-6 py-12">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, margin: "-100px" }}
                        transition={{ duration: 0.6 }}
                        className="text-center mb-16"
                    >
                        <h2 className="text-4xl font-extrabold text-slate-900 mb-4 tracking-tight">Bagaimana Proses Layanan Kami?</h2>
                        <p className="text-xl text-slate-600 max-w-2xl mx-auto font-medium">
                            Dari pemilihan layanan hingga layanan selesai, setiap kebutuhan Anda dikelola secara terstruktur dan transparan.
                        </p>
                    </motion.div>

                        <motion.div
                            initial="hidden"
                            whileInView="visible"
                            viewport={{ once: true, margin: "-50px" }}
                            variants={{
                                hidden: { opacity: 0 },
                                visible: {
                                    opacity: 1,
                                    transition: { staggerChildren: 0.15 }
                                }
                            }}
                            className="grid grid-cols-1 md:grid-cols-4 gap-x-6 gap-y-12 relative mt-16"
                        >
                            {/* Horizontal Line for Desktop */}
                            <div className="hidden md:block absolute top-12 left-[12%] right-[12%] h-[3px] bg-slate-200 z-0 rounded-full"></div>
                            
                            {[
                                { num: '1', icon: FileText, title: 'Pilih Layanan', desc: 'Tentukan layanan yang sesuai dengan kebutuhan Anda, mulai dari produksi, pelatihan, hingga konsultasi.', color: 'text-blue-600', bg: 'bg-blue-100', border: 'border-blue-200' },
                                { num: '2', icon: ShieldCheck, title: 'Sampaikan Kebutuhan', desc: 'Lengkapi informasi dan kebutuhan yang diperlukan agar kami dapat memahami permintaan Anda dengan tepat.', color: 'text-emerald-600', bg: 'bg-emerald-100', border: 'border-emerald-200' },
                                { num: '3', icon: Factory, title: 'Proses & Konfirmasi', desc: 'Tim kami meninjau kebutuhan, memberikan informasi terkait layanan, dan mengonfirmasi proses pelaksanaannya.', color: 'text-purple-600', bg: 'bg-purple-100', border: 'border-purple-200' },
                                { num: '4', icon: Truck, title: 'Layanan Selesai', desc: 'Layanan dilaksanakan sesuai kesepakatan hingga kebutuhan Anda terpenuhi.', color: 'text-orange-600', bg: 'bg-orange-100', border: 'border-orange-200' },
                            ].map((item, i) => (
                                <motion.div
                                    key={i}
                                    variants={{
                                        hidden: { opacity: 0, y: 30 },
                                        visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 100 } }
                                    }}
                                    className="relative z-10 flex flex-col items-center text-center group"
                                >
                                    {/* Icon Circle */}
                                    <div className={`w-24 h-24 rounded-full bg-white border-4 ${item.border} shadow-xl flex items-center justify-center mb-6 relative group-hover:scale-110 transition-transform duration-500 ease-out z-10`}>
                                        <item.icon className={`w-10 h-10 ${item.color} group-hover:animate-bounce`} />
                                        
                                        {/* Step Number Badge */}
                                        <div className={`absolute -top-2 -right-2 w-9 h-9 rounded-full ${item.bg} ${item.color} font-black text-sm flex items-center justify-center shadow-md border-[3px] border-white`}>
                                            {item.num}
                                        </div>
                                    </div>
                                    
                                    <h3 className="text-xl font-bold text-slate-900 mb-3 tracking-tight">{item.title}</h3>
                                    <p className="text-slate-500 font-medium leading-relaxed max-w-[260px]">{item.desc}</p>
                                </motion.div>
                            ))}
                        </motion.div>
                </div>
            </section>

            {/* RFQ Form Section - Using Animated Cards */}
            <section id="rfq-section" className="relative flex-1 flex flex-col justify-center bg-white py-16 lg:py-28">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-blue-100/40 rounded-full blur-3xl -z-10 opacity-70 pointer-events-none" />

                <div className="max-w-6xl mx-auto px-6 py-12">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, margin: "-100px" }}
                        transition={{ duration: 0.6 }}
                        className="text-center max-w-2xl mx-auto mb-16 space-y-4"
                    >
                        <h2 className="text-4xl font-extrabold text-slate-900 tracking-tight">Jelajahi Layanan Kami</h2>
                        <p className="text-xl text-slate-600 font-medium">
                            Temukan layanan yang sesuai dengan kebutuhan Anda, mulai dari produksi rekayasa, konsultasi, hingga pelatihan di bidang teknologi dan manufaktur.
                        </p>
                    </motion.div>

                    <motion.div
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true, margin: "-50px" }}
                        variants={{
                            hidden: { opacity: 0 },
                            visible: {
                                opacity: 1,
                                transition: { staggerChildren: 0.2 }
                            }
                        }}
                        className="grid grid-cols-1 md:grid-cols-3 gap-8"
                    >
                        {serviceOptions.map((service, index) => (
                            <motion.div
                                key={service.id}
                                variants={{
                                    hidden: { opacity: 0, y: 40 },
                                    visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 100 } }
                                }}
                                onClick={() => openServiceModal(service.id)}
                                className={`group relative overflow-hidden rounded-[2.5rem] border-2 ${service.borderColor} bg-white p-8 transition-all duration-300 hover:shadow-2xl ${service.shadowColor} cursor-pointer hover:-translate-y-2`}
                            >
                                <div className={`absolute -right-12 -top-12 h-40 w-40 rounded-full blur-3xl transition-all duration-500 group-hover:scale-150 ${service.bg} opacity-50`} />

                                <div className="relative z-10 h-full flex flex-col">
                                    <div className={`mb-8 inline-flex h-20 w-20 items-center justify-center rounded-3xl ${service.bg} ${service.iconColor} shadow-inner transition-transform duration-500 group-hover:scale-110 group-hover:rotate-6`}>
                                        <service.icon className="h-10 w-10" />
                                    </div>
                                    <h3 className="mb-4 text-2xl font-bold text-slate-900">{service.title}</h3>
                                    <p className="text-slate-500 leading-relaxed font-medium flex-1">
                                        {service.description}
                                    </p>

                                    <div className={`mt-8 flex items-center text-sm font-bold text-slate-400 transition-colors duration-300 group-hover:${service.iconColor}`}>
                                        Lihat Detail
                                        <ArrowRight className="ml-2 h-5 w-5 transition-transform duration-300 group-hover:translate-x-2" />
                                    </div>
                                </div>
                            </motion.div>
                        ))}
                    </motion.div>
                </div>
            </section>

            {/* MODAL FORM FOR GUEST RFQ */}
            <Transition appear show={isModalOpen} as={Fragment}>
                <Dialog as="div" className="relative z-50" onClose={closeServiceModal}>
                    <TransitionChild
                        as={Fragment}
                        enter="ease-out duration-300"
                        enterFrom="opacity-0"
                        enterTo="opacity-100"
                        leave="ease-in duration-200"
                        leaveFrom="opacity-100"
                        leaveTo="opacity-0"
                    >
                        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" />
                    </TransitionChild>

                    <div className="fixed inset-0 overflow-y-auto">
                        <div className="flex min-h-full items-center justify-center p-4 text-center sm:p-6">
                            <TransitionChild
                                as={Fragment}
                                enter="ease-out duration-300"
                                enterFrom="opacity-0 scale-95 translate-y-8"
                                enterTo="opacity-100 scale-100 translate-y-0"
                                leave="ease-in duration-200"
                                leaveFrom="opacity-100 scale-100 translate-y-0"
                                leaveTo="opacity-0 scale-95 translate-y-8"
                            >
                                <DialogPanel className="w-full max-w-3xl transform overflow-hidden rounded-[2rem] bg-white text-left align-middle shadow-2xl transition-all">
                                    <form onSubmit={step === 1 ? nextStep : submit} className="flex flex-col max-h-[85vh]">

                                        {/* Modal Header */}
                                        <div className="px-8 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between shrink-0 sticky top-0 z-10">
                                            <div>
                                                <h3 className="text-2xl font-bold text-slate-900 flex items-center gap-3 tracking-tight">
                                                    {step === 1 ? 'Detail Kebutuhan' : 'Buat Akun'}
                                                </h3>
                                                <p className="text-slate-500 text-sm mt-1">
                                                    {step === 1
                                                        ? <>Lengkapi informasi untuk <strong>{data.request_type}</strong></>
                                                        : 'Lengkapi informasi Anda untuk menyelesaikan pendaftaran.'}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-4">
                                                <span className="text-sm font-bold text-primary bg-primary/10 px-3 py-1 rounded-full border border-primary/20 hidden sm:block">
                                                    Langkah {step}/2
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={closeServiceModal}
                                                    className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 transition-colors"
                                                >
                                                    <X className="w-5 h-5" />
                                                </button>
                                            </div>
                                        </div>

                                        {/* Modal Body (Scrollable) */}
                                        <div className="px-8 py-2 overflow-y-auto flex-1 custom-scrollbar">
                                            <FieldGroup>
                                                {/* Step 1: Request Details */}
                                                {step === 1 && (
                                                    <div className="space-y-6 animate-in fade-in duration-500">

                                                        {data.request_type === 'Produksi Rekayasa' && (
                                                            <div className="space-y-6">
                                                                <h3 className="font-bold text-lg text-slate-900 mb-4">Informasi Pekerjaan</h3>

                                                                <Field>
                                                                    <FieldLabel>Nama Barang / Subjek Pesanan <span className="text-red-500">*</span></FieldLabel>
                                                                    <Input
                                                                        value={data.details.nama_barang}
                                                                        onChange={e => handleDetailChange('nama_barang', e.target.value)}
                                                                        required
                                                                        placeholder="Masukkan Nama Barang"
                                                                        className="h-11 rounded-xl bg-slate-50"
                                                                    />
                                                                </Field>

                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                    <Field>
                                                                        <FieldLabel>Jumlah <span className="text-red-500">*</span></FieldLabel>
                                                                        <Input
                                                                            type="number" min="1"
                                                                            value={data.details.jumlah}
                                                                            onChange={e => handleDetailChange('jumlah', e.target.value)}
                                                                            required
                                                                            placeholder="Masukkan Jumlah Unit"
                                                                            className="h-11 rounded-xl bg-slate-50"
                                                                        />
                                                                    </Field>
                                                                    <Field>
                                                                        <FieldLabel>Berat (kg) <span className="text-red-500">*</span></FieldLabel>
                                                                        <Input
                                                                            type="number" step="0.01" min="0"
                                                                            value={data.details.berat}
                                                                            onChange={e => handleDetailChange('berat', e.target.value)}
                                                                            required
                                                                            placeholder="Masukkan Estimasi Berat"
                                                                            className="h-11 rounded-xl bg-slate-50"
                                                                        />
                                                                    </Field>
                                                                </div>

                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                    <Field>
                                                                        <FieldLabel>Target Delivery <span className="text-red-500">*</span></FieldLabel>
                                                                        <Popover>
                                                                            <PopoverTrigger render={
                                                                                <Button
                                                                                    variant={"outline"}
                                                                                    className={cn(
                                                                                        "w-full h-11 rounded-xl bg-slate-50 border-slate-200 justify-start text-left font-normal hover:bg-slate-100",
                                                                                        !data.details.target_delivery && "text-muted-foreground"
                                                                                    )}
                                                                                >
                                                                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                                                                    {data.details.target_delivery ? format(new Date(data.details.target_delivery), "PPP") : <span>Pilih Tanggal</span>}
                                                                                </Button>
                                                                            } />
                                                                            <PopoverContent className="w-auto p-0 rounded-xl" align="start">
                                                                                <Calendar
                                                                                    mode="single"
                                                                                    selected={data.details.target_delivery ? new Date(data.details.target_delivery) : undefined}
                                                                                    onSelect={(date) => handleDetailChange('target_delivery', date ? format(date, 'yyyy-MM-dd') : '')}
                                                                                    initialFocus
                                                                                />
                                                                            </PopoverContent>
                                                                        </Popover>
                                                                    </Field>
                                                                    <Field>
                                                                        <FieldLabel>Metode Pembayaran <span className="text-red-500">*</span></FieldLabel>
                                                                        <Select
                                                                            value={data.details.terms_of_payment}
                                                                            onValueChange={(value) => handleDetailChange('terms_of_payment', value)}
                                                                            required
                                                                        >
                                                                            <SelectTrigger className="h-11 rounded-xl bg-slate-50 border-slate-200 hover:bg-slate-100">
                                                                                <SelectValue placeholder="-- Pilih Pembayaran --" />
                                                                            </SelectTrigger>
                                                                            <SelectContent className="rounded-xl">
                                                                                <SelectItem value="Transfer">Transfer Bank</SelectItem>
                                                                                <SelectItem value="COD">Cash on Delivery (COD)</SelectItem>
                                                                            </SelectContent>
                                                                        </Select>
                                                                    </Field>
                                                                </div>

                                                                <Field>
                                                                    <FieldLabel>Keterangan / Informasi Lanjutan</FieldLabel>
                                                                    <Textarea
                                                                        rows={3}
                                                                        value={data.details.keterangan}
                                                                        onChange={e => handleDetailChange('keterangan', e.target.value)}
                                                                        placeholder="Masukkan Keterangan Lanjutan"
                                                                        className="rounded-xl bg-slate-50"
                                                                    />
                                                                </Field>

                                                                <Field>
                                                                    <FieldLabel>Unggah Gambar Kerja <span className="text-slate-400 font-normal">(Opsional)</span></FieldLabel>
                                                                    <div className="p-1 border border-slate-200 rounded-xl bg-slate-50 shadow-sm flex items-center">
                                                                        <Input
                                                                            type="file"
                                                                            className="cursor-pointer border-none shadow-none bg-transparent"
                                                                            onChange={e => setData('attachment', e.target.files[0])}
                                                                            accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.rar,.png,.jpg,.jpeg"
                                                                        />
                                                                    </div>
                                                                </Field>
                                                            </div>
                                                        )}

                                                        {(data.request_type === 'Konsultasi' || data.request_type === 'Pelatihan') && (
                                                            <div className="space-y-6">
                                                                <h3 className="font-bold text-lg text-slate-900 mb-4">Informasi Kegiatan</h3>

                                                                <Field>
                                                                    <FieldLabel>Nama Pemesan / Instansi <span className="text-red-500">*</span></FieldLabel>
                                                                    <Input
                                                                        value={data.details.pemesan}
                                                                        onChange={e => handleDetailChange('pemesan', e.target.value)}
                                                                        required
                                                                        placeholder="Masukkan Nama / Instansi"
                                                                        className="h-11 rounded-xl bg-slate-50"
                                                                    />
                                                                </Field>

                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                    {data.request_type === 'Pelatihan' && (
                                                                        <Field>
                                                                            <FieldLabel>Tanggal Pelaksanaan <span className="text-red-500">*</span></FieldLabel>
                                                                            <Popover>
                                                                                <PopoverTrigger render={
                                                                                    <Button
                                                                                        variant={"outline"}
                                                                                        className={cn(
                                                                                            "w-full h-11 rounded-xl bg-slate-50 border-slate-200 justify-start text-left font-normal hover:bg-slate-100",
                                                                                            !data.details.tanggal_pelaksanaan && "text-muted-foreground"
                                                                                        )}
                                                                                    >
                                                                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                                                                        {data.details.tanggal_pelaksanaan ? format(new Date(data.details.tanggal_pelaksanaan), "PPP") : <span>Pilih Tanggal</span>}
                                                                                    </Button>
                                                                                } />
                                                                                <PopoverContent className="w-auto p-0 rounded-xl" align="start">
                                                                                    <Calendar
                                                                                        mode="single"
                                                                                        selected={data.details.tanggal_pelaksanaan ? new Date(data.details.tanggal_pelaksanaan) : undefined}
                                                                                        onSelect={(date) => handleDetailChange('tanggal_pelaksanaan', date ? format(date, 'yyyy-MM-dd') : '')}
                                                                                        initialFocus
                                                                                    />
                                                                                </PopoverContent>
                                                                            </Popover>
                                                                        </Field>
                                                                    )}
                                                                    <Field className={data.request_type !== 'Pelatihan' ? 'md:col-span-2' : ''}>
                                                                        <FieldLabel>Metode Pembayaran <span className="text-red-500">*</span></FieldLabel>
                                                                        <Select
                                                                            value={data.details.terms_of_payment}
                                                                            onValueChange={(value) => handleDetailChange('terms_of_payment', value)}
                                                                            required
                                                                        >
                                                                            <SelectTrigger className="h-11 rounded-xl bg-slate-50 border-slate-200 hover:bg-slate-100">
                                                                                <SelectValue placeholder="-- Pilih Pembayaran --" />
                                                                            </SelectTrigger>
                                                                            <SelectContent className="rounded-xl">
                                                                                <SelectItem value="Transfer">Transfer Bank</SelectItem>
                                                                                <SelectItem value="COD">Cash on Delivery (COD)</SelectItem>
                                                                            </SelectContent>
                                                                        </Select>
                                                                    </Field>
                                                                </div>

                                                                {data.request_type === 'Pelatihan' && (
                                                                    <Field>
                                                                        <FieldLabel>Terms of References / Materi <span className="text-red-500">*</span></FieldLabel>
                                                                        <Textarea
                                                                            rows={3}
                                                                            value={data.details.terms_of_reference}
                                                                            onChange={e => handleDetailChange('terms_of_reference', e.target.value)}
                                                                            required
                                                                            placeholder="Masukkan Referensi Kegiatan"
                                                                            className="rounded-xl bg-slate-50"
                                                                        />
                                                                    </Field>
                                                                )}

                                                                <div className="space-y-3 bg-slate-50 p-6 rounded-2xl border border-slate-200">
                                                                    <div className="flex justify-between items-center mb-2">
                                                                        <Label className="text-base font-bold text-slate-800">Rincian Kebutuhan <span className="text-red-500">*</span></Label>
                                                                        <Button type="button" variant="outline" size="sm" onClick={addDescriptionRow} className="gap-2 rounded-xl bg-white">
                                                                            <Plus className="w-4 h-4" /> Tambah
                                                                        </Button>
                                                                    </div>

                                                                    <div className="space-y-4">
                                                                        {data.details.descriptions.map((desc, idx) => (
                                                                            <div key={idx} className="flex flex-col sm:flex-row gap-4 items-start bg-white p-4 rounded-xl border border-slate-200">
                                                                                <div className="w-full sm:w-1/3 space-y-2">
                                                                                    <Label className="text-xs font-semibold text-slate-500 uppercase">Judul Aspek</Label>
                                                                                    <Input
                                                                                        placeholder="Masukkan Judul Aspek"
                                                                                        value={desc.judul}
                                                                                        onChange={e => handleDescriptionChange(idx, 'judul', e.target.value)}
                                                                                        required
                                                                                        className="h-10 rounded-xl"
                                                                                    />
                                                                                </div>
                                                                                <div className="w-full sm:flex-1 space-y-2">
                                                                                    <Label className="text-xs font-semibold text-slate-500 uppercase">Deskripsi</Label>
                                                                                    <Textarea
                                                                                        placeholder="Masukkan Deskripsi Lengkap"
                                                                                        rows={2}
                                                                                        value={desc.deskripsi}
                                                                                        onChange={e => handleDescriptionChange(idx, 'deskripsi', e.target.value)}
                                                                                        required
                                                                                        className="rounded-xl"
                                                                                    />
                                                                                </div>
                                                                                {data.details.descriptions.length > 1 && (
                                                                                    <Button
                                                                                        type="button"
                                                                                        variant="ghost"
                                                                                        size="icon"
                                                                                        className="mt-6 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg shrink-0"
                                                                                        onClick={() => removeDescriptionRow(idx)}
                                                                                    >
                                                                                        <Trash2 className="w-5 h-5" />
                                                                                    </Button>
                                                                                )}
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                </div>

                                                                <Field>
                                                                    <FieldLabel>Unggah Dokumen Pendukung <span className="text-slate-400 font-normal">(Opsional)</span></FieldLabel>
                                                                    <div className="p-1 border border-slate-200 rounded-xl bg-slate-50 shadow-sm flex items-center">
                                                                        <Input
                                                                            type="file"
                                                                            className="cursor-pointer border-none shadow-none bg-transparent"
                                                                            onChange={e => setData('attachment', e.target.files[0])}
                                                                            accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.rar"
                                                                        />
                                                                    </div>
                                                                </Field>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Step 2: Account Information */}
                                                {step === 2 && (
                                                    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                                                        <div className="mb-2">
                                                            <h3 className="font-bold text-lg text-slate-900">Informasi Akun</h3>
                                                            <p className="text-sm text-slate-500">Data ini digunakan untuk membuat akun dan memudahkan Anda mengelola layanan serta memantau proses pengajuan.</p>
                                                        </div>

                                                        <Field>
                                                            <FieldLabel htmlFor="name">
                                                                Nama Lengkap / Instansi <span className="text-red-500">*</span>
                                                            </FieldLabel>
                                                            <Input
                                                                id="name"
                                                                type="text"
                                                                placeholder="Masukkan Nama atau Instansi"
                                                                value={data.name}
                                                                onChange={(e) => setData('name', e.target.value)}
                                                                required
                                                                autoFocus
                                                                aria-invalid={!!errors.name}
                                                                className="h-11 rounded-xl bg-slate-50"
                                                            />
                                                            <FieldError>{errors.name}</FieldError>
                                                        </Field>

                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                            <Field>
                                                                <FieldLabel htmlFor="email">
                                                                    Alamat Email <span className="text-red-500">*</span>
                                                                </FieldLabel>
                                                                <Input
                                                                    id="email"
                                                                    type="email"
                                                                    placeholder="Masukkan Alamat Email"
                                                                    value={data.email}
                                                                    onChange={(e) => setData('email', e.target.value)}
                                                                    required
                                                                    aria-invalid={!!errors.email}
                                                                    className="h-11 rounded-xl bg-slate-50"
                                                                />
                                                                <FieldError>{errors.email}</FieldError>
                                                            </Field>
                                                            <Field>
                                                                <FieldLabel htmlFor="phone">
                                                                    No. Telp / WhatsApp <span className="text-red-500">*</span>
                                                                </FieldLabel>
                                                                <Input
                                                                    id="phone"
                                                                    type="text"
                                                                    placeholder="Masukkan No. Telp / WhatsApp"
                                                                    value={data.phone}
                                                                    onChange={(e) => setData('phone', e.target.value)}
                                                                    required
                                                                    aria-invalid={!!errors.phone}
                                                                    className="h-11 rounded-xl bg-slate-50"
                                                                />
                                                                <FieldError>{errors.phone}</FieldError>
                                                            </Field>
                                                        </div>

                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                            <Field>
                                                                <FieldLabel htmlFor="password">
                                                                    Password <span className="text-red-500">*</span>
                                                                </FieldLabel>
                                                                <Input
                                                                    id="password"
                                                                    type="password"
                                                                    placeholder="Masukkan Password"
                                                                    value={data.password}
                                                                    onChange={(e) => setData('password', e.target.value)}
                                                                    required
                                                                    aria-invalid={!!errors.password}
                                                                    className="h-11 rounded-xl bg-slate-50"
                                                                />
                                                                <FieldError>{errors.password}</FieldError>
                                                            </Field>
                                                            <Field>
                                                                <FieldLabel htmlFor="password_confirmation">
                                                                    Konfirmasi Password <span className="text-red-500">*</span>
                                                                </FieldLabel>
                                                                <Input
                                                                    id="password_confirmation"
                                                                    type="password"
                                                                    placeholder="Masukkan Ulang Password"
                                                                    value={data.password_confirmation}
                                                                    onChange={(e) => setData('password_confirmation', e.target.value)}
                                                                    required
                                                                    aria-invalid={!!errors.password_confirmation}
                                                                    className="h-11 rounded-xl bg-slate-50"
                                                                />
                                                                <FieldError>{errors.password_confirmation}</FieldError>
                                                            </Field>
                                                        </div>
                                                    </div>
                                                )}
                                            </FieldGroup>
                                        </div>

                                        {/* Modal Footer */}
                                        <div className="px-8 py-5 border-t border-slate-100 bg-white flex flex-col shrink-0 rounded-b-[2rem]">
                                            {step === 1 ? (
                                                <Button className="w-full h-12 text-base font-semibold rounded-xl shadow-md transition-all active:scale-[0.98]" type="submit">
                                                    Lanjutkan ke Data Diri
                                                </Button>
                                            ) : (
                                                <div className="flex gap-4 w-full">
                                                    <Button type="button" variant="outline" className="w-1/3 h-12 text-base font-semibold rounded-xl border-slate-200 hover:bg-slate-50" onClick={() => setStep(1)}>
                                                        Kembali
                                                    </Button>
                                                    <Button type="submit" disabled={processing} className="w-2/3 h-12 text-base font-semibold rounded-xl shadow-md transition-all active:scale-[0.98]">
                                                        {processing && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}
                                                        Buat Akun & Kirim Pengajuan
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                    </form>
                                </DialogPanel>
                            </TransitionChild>
                        </div>
                    </div>
                </Dialog>
            </Transition>

            </main>

            {/* Footer */}
            <motion.footer
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8 }}
                className="mt-auto bg-primary text-primary-foreground"
            >
                <div className="max-w-6xl mx-auto px-6 py-12 flex flex-col md:flex-row justify-between gap-12">
                    {/* Logo & Copyright */}
                    <div className="flex flex-col gap-6 md:w-1/2">
                        <img src="/images/logo-banner.png" alt="Polman Logo Banner" className="h-16 w-auto object-contain object-left" />
                        <div className="text-sm font-medium text-primary-foreground/80">
                            © 2024 Politeknik Manufaktur Bandung. All rights reserved.
                        </div>
                    </div>

                    {/* Address Info */}
                    <div className="flex flex-col gap-2 text-sm text-primary-foreground/90 md:w-1/2 md:text-right">
                        <h4 className="font-bold text-lg text-white mb-2">Alamat Kampus</h4>
                        <p>Jl. Kanayakan No. 21, Dago, Kecamatan Coblong</p>
                        <p>Kota Bandung, Jawa Barat 40135</p>
                        <p>Telepon: (022) 2500241</p>
                        <p>Surel: sekretariat@polman-bandung.ac.id</p>
                    </div>
                </div>
            </motion.footer>
        </div>
    );
}
