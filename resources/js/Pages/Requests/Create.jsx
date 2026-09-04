import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm, Link } from '@inertiajs/react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, ArrowLeft, Calendar as CalendarIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { useEffect } from 'react';
import { toast } from 'sonner';

const requestTitles = {
    'tool_production': 'Pembuatan / Produksi Alat',
    'teaching_aid': 'Teaching Aid Standard',
    'training': 'Pelatihan',
    'certification': 'Sertifikasi'
};

export default function Create({ requestType }) {
    const { data, setData, post, processing, errors } = useForm({
        type: requestType || '',
        title: '',
        description: '',
        details: {},
    });

    useEffect(() => {
        if (Object.keys(errors).length > 0) {
            toast.error("Terdapat kesalahan pada form. Silakan periksa kembali.");
        }
    }, [errors]);

    const submit = (e) => {
        e.preventDefault();
        post(route('requests.store'));
    };

    const handleDetailChange = (key, value) => {
        setData('details', { ...data.details, [key]: value });
    };

    const pageTitle = requestTitles[requestType] || 'Buat Permintaan Baru';

    return (
        <AuthenticatedLayout
            header={<h2 className="font-semibold text-xl text-slate-800 leading-tight">Pengajuan: {pageTitle}</h2>}
        >
            <Head title={`Form ${pageTitle}`} />

            <div className="py-4">
                <div className="max-w-3xl mx-auto sm:px-6 lg:px-8">
                    <div className="mb-4">
                        <Link href={route('dashboard')} className="text-sm text-slate-500 hover:text-slate-800 flex items-center gap-1">
                            <ArrowLeft className="w-4 h-4" /> Kembali ke Dashboard
                        </Link>
                    </div>

                    <Card className="border-none shadow-sm bg-white">
                        <form onSubmit={submit}>
                            <CardHeader>
                                <CardTitle>Formulir {pageTitle}</CardTitle>
                                <CardDescription>Silakan isi detail pengajuan Anda di bawah ini.</CardDescription>
                            </CardHeader>
                            
                            <CardContent className="space-y-6">
                                <div className="space-y-2">
                                    <Label className={errors.title ? "text-destructive" : ""}>Judul Pengajuan</Label>
                                    <Input
                                        value={data.title}
                                        onChange={(e) => setData('title', e.target.value)}
                                        placeholder="Contoh: Pembuatan Alat Bantu A"
                                        className={errors.title ? "border-destructive ring-destructive bg-red-50" : "bg-slate-50 border-transparent"}
                                    />
                                    {errors.title && <p className="text-sm text-destructive">{errors.title}</p>}
                                </div>

                                <div className="space-y-2">
                                    <Label className={errors.description ? "text-destructive" : ""}>Deskripsi / Latar Belakang</Label>
                                    <Textarea
                                        value={data.description}
                                        onChange={(e) => setData('description', e.target.value)}
                                        placeholder="Jelaskan secara detail mengenai permintaan ini..."
                                        rows={4}
                                        className={errors.description ? "border-destructive ring-destructive bg-red-50" : "bg-slate-50 border-transparent"}
                                    />
                                    {errors.description && <p className="text-sm text-destructive">{errors.description}</p>}
                                </div>

                                {/* Dynamic Fields Based on Type */}
                                <div className="p-4 bg-slate-50 rounded-lg space-y-4 border border-slate-100">
                                    <h4 className="font-medium text-sm text-slate-700">Detail Spesifik</h4>
                                    
                                    {data.type === 'tool_production' && (
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label>Target Selesai</Label>
                                                <Popover>
                                                    <PopoverTrigger asChild>
                                                        <Button
                                                            variant={"outline"}
                                                            className={cn(
                                                                "w-full bg-white border-transparent justify-start text-left font-normal",
                                                                !data.details.target_date && "text-muted-foreground"
                                                            )}
                                                        >
                                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                                            {data.details.target_date ? format(new Date(data.details.target_date), "PPP") : <span>Pilih Tanggal</span>}
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-auto p-0 rounded-xl" align="start">
                                                        <Calendar
                                                            mode="single"
                                                            selected={data.details.target_date ? new Date(data.details.target_date) : undefined}
                                                            onSelect={(date) => handleDetailChange('target_date', date ? format(date, 'yyyy-MM-dd') : '')}
                                                            initialFocus
                                                        />
                                                    </PopoverContent>
                                                </Popover>
                                            </div>
                                            <div className="space-y-2">
                                                <Label>Estimasi Budget</Label>
                                                <Input type="number" placeholder="Rp." className="bg-white border-transparent" value={data.details.budget || ''} onChange={(e) => handleDetailChange('budget', e.target.value)} />
                                            </div>
                                        </div>
                                    )}

                                    {data.type === 'training' && (
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label>Jumlah Peserta</Label>
                                                <Input type="number" className="bg-white border-transparent" value={data.details.participant_count || ''} onChange={(e) => handleDetailChange('participant_count', e.target.value)} />
                                            </div>
                                            <div className="space-y-2">
                                                <Label>Bidang Pelatihan</Label>
                                                <Input type="text" placeholder="Misal: K3, Leadership" className="bg-white border-transparent" value={data.details.field || ''} onChange={(e) => handleDetailChange('field', e.target.value)} />
                                            </div>
                                        </div>
                                    )}

                                    {data.type === 'certification' && (
                                        <div className="space-y-2">
                                            <Label>Lembaga Sertifikasi Target</Label>
                                            <Input type="text" placeholder="Misal: BNSP, ISO" className="bg-white border-transparent" value={data.details.institution || ''} onChange={(e) => handleDetailChange('institution', e.target.value)} />
                                        </div>
                                    )}

                                    {data.type === 'teaching_aid' && (
                                        <div className="space-y-2">
                                            <Label>Mata Pelajaran / Topik</Label>
                                            <Input type="text" placeholder="Misal: Mesin CNC Dasar" className="bg-white border-transparent" value={data.details.topic || ''} onChange={(e) => handleDetailChange('topic', e.target.value)} />
                                        </div>
                                    )}
                                </div>
                            </CardContent>

                            <CardFooter className="flex justify-end gap-2 border-t pt-6">
                                <Link href={route('dashboard')}>
                                    <Button type="button" variant="ghost">Batal</Button>
                                </Link>
                                <Button type="submit" disabled={processing || !data.type}>
                                    {processing ? (
                                        <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Menyimpan...</>
                                    ) : 'Kirim Pengajuan'}
                                </Button>
                            </CardFooter>
                        </form>
                    </Card>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
