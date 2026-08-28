import { Head, Link } from '@inertiajs/react';
import React, { useEffect } from 'react';

export default function Print({ jobSheet }) {
    useEffect(() => {
        // Uncomment to auto-print
        // window.print();
    }, []);

    const inquiry = jobSheet.purchase_order?.quotation?.inquiry;
    const customer = inquiry?.customer;
    const details = inquiry?.details;

    return (
        <div className="min-h-screen print:min-h-0 bg-gray-100 py-8 print:py-0 print:bg-white flex justify-center">
            <Head title={`SPK - ${jobSheet.job_sheet_number}`} />

            <div className="w-[210mm] min-h-[297mm] print:min-h-0 bg-white shadow-xl relative overflow-hidden print:shadow-none print:w-full print:h-auto font-sans text-sm">

                {/* Control bar, hidden on print */}
                <div className="print:hidden fixed top-0 left-0 w-full bg-slate-800 p-4 flex justify-between items-center z-50 shadow-md">
                    <span className="text-white font-semibold">Tampilan Cetak SPK</span>
                    <div className="flex gap-4">
                        <Link
                            href={`/ppc/job-sheets/${jobSheet.id}`}
                            className="px-4 py-2 bg-white/20 hover:bg-white/30 text-white rounded text-sm transition-colors cursor-pointer"
                        >
                            Tutup
                        </Link>
                        <button
                            type="button"
                            onClick={(e) => { e.preventDefault(); setTimeout(() => window.print(), 150); }}
                            className="px-4 py-2 bg-white text-slate-800 font-bold rounded text-sm hover:bg-gray-100 shadow-sm transition-colors cursor-pointer"
                        >
                            Cetak SPK (PDF)
                        </button>
                    </div>
                </div>

                {/* Document Content */}
                <div className="p-[15mm] sm:p-[20mm] pt-[100px] print:p-0 text-black relative z-10">


                <div className="border-2 border-black w-full relative">

                    {/* Header Row */}
                    <div className="flex border-b-2 border-black min-h-[80px] items-stretch">
                        <div className="w-[120px] border-r-2 border-black flex items-center justify-center p-2">
                            <img src="/images/logo-polman.png" alt="Polman Logo" className="w-[70px] h-[70px] object-contain" />
                        </div>
                        <div className="flex-1 flex items-center justify-center relative p-2">
                            <h1 className="text-2xl font-bold tracking-wider text-center">SURAT PERINTAH KERJA</h1>
                        </div>
                    </div>

                    {/* Customer Info Row */}
                    <div className="flex justify-between items-start w-full p-2" style={{ borderBottom: '2px solid black' }}>
                        <div>
                            <div className="flex items-start">
                                <span className="font-bold w-24 shrink-0">PEMESAN</span>
                                <span className="font-bold mr-1 shrink-0">:</span>
                                <span className="font-medium text-black uppercase flex flex-col leading-tight">
                                    <span className="text-lg font-bold">DIVISI AE</span>
                                    {customer?.name && (
                                        <span>{customer.name}</span>
                                    )}
                                </span>
                            </div>
                            <div className="flex mt-1">
                                <span className="font-bold w-24">PIC</span>
                                <span className="font-bold mr-1">:</span>
                                <span className="font-medium text-black uppercase">
                                    {jobSheet.pic || '-'}
                                </span>
                            </div>
                        </div>
                        <div className="border-2 border-black w-24 h-12 flex flex-col items-center justify-center bg-white mr-2">
                            <span className="text-xs font-bold leading-tight">SALINAN 3</span>
                            <span className="text-[10px] leading-tight">( QC UKM )</span>
                        </div>
                    </div>

                    {/* Reference Row - table + inline style border supaya PASTI tampil, tidak tergantung Tailwind compile */}
                    <table
                        className="w-full text-xs text-center font-bold"
                        style={{ borderCollapse: 'collapse', borderBottom: '2px solid black' }}
                    >
                        <tbody>
                            <tr>
                                <td className="p-1 align-middle" style={{ borderRight: '2px solid black' }}>
                                    <div className="whitespace-nowrap">No. Penawaran, tanggal:</div>
                                    <div className="text-black font-normal mt-1">
                                        {jobSheet.purchase_order?.quotation?.quotation_number || '-'}
                                    </div>
                                </td>
                                <td className="p-1 align-middle" style={{ borderRight: '2px solid black' }}>
                                    <div className="whitespace-nowrap">No. Order Pembelian, tanggal:</div>
                                    <div className="text-black font-normal mt-1">
                                        {jobSheet.purchase_order?.po_number || '-'}
                                    </div>
                                </td>
                                <td className="p-1 align-middle" style={{ borderRight: '2px solid black' }}>
                                    <div className="whitespace-nowrap">No. Pesanan:</div>
                                    <div className="text-black font-normal mt-1">
                                        {jobSheet.job_sheet_number}
                                    </div>
                                </td>
                                <td className="p-1 align-middle">
                                    <div className="whitespace-nowrap">Tanggal Penyerahan:</div>
                                    <div className="text-black font-normal mt-1">
                                        {jobSheet.delivery_date ? new Date(jobSheet.delivery_date).toLocaleDateString('id-ID') : (details?.target_delivery || '-')}
                                    </div>
                                </td>
                            </tr>
                        </tbody>
                    </table>

                    {/* Body Content */}
                    <div className="p-4">
                        <h2 className="text-black font-bold mb-2 uppercase">{inquiry?.request_type || 'PRODUKSI'}</h2>

                        <p className="text-black mb-2">
                            Mengacu pada data dan spesifikasi teknis dari internal order pekerjaan {inquiry?.request_type ? inquiry.request_type.toLowerCase() : 'produksi'}, dengan rincian sebagai berikut :
                        </p>

                        <table className="w-full border-collapse border border-black mb-2">
                            <thead>
                                <tr>
                                    <th className="border border-black p-1 w-12 text-black font-normal">No</th>
                                    <th className="border border-black p-1 text-black font-normal">Nama Produk</th>
                                    <th className="border border-black p-1 w-24 text-black font-normal">Jumlah</th>
                                    <th className="border border-black p-1 w-48 text-black font-normal">Keterangan</th>
                                </tr>
                            </thead>
                            <tbody>
                                {jobSheet.purchase_order?.quotation?.products && jobSheet.purchase_order.quotation.products.length > 0 ? (
                                    jobSheet.purchase_order.quotation.products.map((product, idx) => (
                                        <tr key={idx}>
                                            <td className="border border-black p-1 text-center text-black">{idx + 1}</td>
                                            <td className="border border-black p-1 text-center text-black uppercase">{product.name || '-'}</td>
                                            <td className="border border-black p-1 text-center text-black uppercase">{product.quantity || '-'} PCS</td>
                                            <td className="border border-black p-1">{product.material || ''}</td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td className="border border-black p-1 text-center text-black">1</td>
                                        <td className="border border-black p-1 text-center text-black uppercase">{details?.nama_barang || '-'}</td>
                                        <td className="border border-black p-1 text-center text-black uppercase">{details?.jumlah || '-'} PCS</td>
                                        <td className="border border-black p-1"></td>
                                    </tr>
                                )}
                            </tbody>
                        </table>

                        <p className="text-black mb-4">Catatan : {jobSheet.details || details?.keterangan || '-'}</p>

                        <h3 className="text-black font-bold mb-1 uppercase">SCHEDULE</h3>
                        <table className="w-1/2 border-collapse border border-black text-xs">
                            <thead>
                                <tr>
                                    <th rowSpan="2" className="border border-black p-1 w-8 text-black font-normal">No</th>
                                    <th rowSpan="2" className="border border-black p-1 text-black font-normal">Aktivitas</th>
                                    <th colSpan="4" className="border border-black p-1 text-center text-black font-normal">Bulan</th>
                                </tr>
                                <tr>
                                    <th className="border border-black p-1 w-8 text-center text-black font-normal">1</th>
                                    <th className="border border-black p-1 w-8 text-center text-black font-normal">2</th>
                                    <th className="border border-black p-1 w-8 text-center text-black font-normal">3</th>
                                    <th className="border border-black p-1 w-8 text-center text-black font-normal">4</th>
                                </tr>
                            </thead>
                            <tbody className="text-black">
                                <tr><td className="border border-black p-1 text-center">1</td><td className="border border-black p-1">Konsep Design</td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td></tr>
                                <tr><td className="border border-black p-1 text-center">2</td><td className="border border-black p-1">Material Preparation</td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td></tr>
                                <tr><td className="border border-black p-1 text-center">3</td><td className="border border-black p-1">Machining</td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td></tr>
                                <tr><td className="border border-black p-1 text-center">4</td><td className="border border-black p-1">Assy</td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td></tr>
                                <tr><td className="border border-black p-1 text-center">5</td><td className="border border-black p-1">Trial/Improve</td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td></tr>
                                <tr><td className="border border-black p-1 text-center">6</td><td className="border border-black p-1">Delivery</td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td></tr>
                                <tr><td className="border border-black p-1 text-center">7</td><td className="border border-black p-1">Keuangan</td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td></tr>
                            </tbody>
                        </table>
                    </div>

                    {/* Signatures Row */}
                    <table className="w-full h-[80px]" style={{ borderCollapse: 'collapse', borderTop: '2px solid black' }}>
                        <tbody>
                            <tr>
                                <td className="p-1 align-top" style={{ borderRight: '2px solid black' }}>
                                    <div className="font-bold text-[10px] whitespace-nowrap">Tanggal Dikeluarkan UPM:</div>
                                    <div className="text-black text-[10px] mt-1">{new Date(jobSheet.created_at).toLocaleDateString('id-ID')}</div>
                                </td>
                                <td className="p-1 font-bold text-[10px] align-top" style={{ borderRight: '2px solid black' }}>
                                    <div className="whitespace-nowrap">Pelaksana UPM:</div>
                                </td>
                                <td className="p-1 font-bold text-[9px] align-top" style={{ borderRight: '2px solid black' }}>
                                    <div className="whitespace-nowrap">Disetujui oleh Ka. Jur./ Ka. Unit / Ka. PPC :</div>
                                </td>
                                <td className="p-1 font-bold text-[10px] align-top">
                                    <div className="whitespace-nowrap">Kordinator / Ketua Tim Pelaksana:</div>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                {/* Pelaksana Block */}
                    <div className="grid grid-cols-2 gap-4 text-[10px] font-bold p-2 mt-2">
                        <div>
                            <table className="w-full border-collapse border border-black">
                                <thead>
                                    <tr>
                                        <th className="border border-black p-1 text-center bg-gray-100">PELAKSANA</th>
                                        <th className="border border-black p-1 text-center bg-gray-100 w-16 leading-tight">Diterima<br/>tanggal</th>
                                        <th className="border border-black p-1 text-center bg-gray-100 w-12">Paraf</th>
                                        <th className="border border-black p-1 text-center bg-gray-100 w-16 leading-tight">Selesai<br/>tanggal</th>
                                        <th className="border border-black p-1 text-center bg-gray-100 w-12">Paraf</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {[
                                        'KEUANGAN "DP"',
                                        'PPC "DE"',
                                        'PPC "FE"',
                                        'PPC "ME"',
                                        'PPC "AE"'
                                    ].map((item, idx) => (
                                        <tr key={idx}>
                                            <td className="border border-black p-1.5">{item}</td>
                                            <td className="border border-black p-1.5"></td>
                                            <td className="border border-black p-1.5"></td>
                                            <td className="border border-black p-1.5"></td>
                                            <td className="border border-black p-1.5"></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div>
                            <table className="w-full h-full border-collapse border border-black">
                                <thead>
                                    <tr>
                                        <th className="border border-black p-1 text-center bg-gray-100">PELAKSANA</th>
                                        <th className="border border-black p-1 text-center bg-gray-100 w-16 leading-tight">Diterima<br/>tanggal</th>
                                        <th className="border border-black p-1 text-center bg-gray-100 w-12">Paraf</th>
                                        <th className="border border-black p-1 text-center bg-gray-100 w-16 leading-tight">Selesai<br/>tanggal</th>
                                        <th className="border border-black p-1 text-center bg-gray-100 w-12">Paraf</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr><td className="border border-black p-1.5">UNIT LAIN</td><td className="border border-black"></td><td className="border border-black"></td><td className="border border-black"></td><td className="border border-black"></td></tr>
                                    <tr><td className="border border-black p-1.5">QC UKM</td><td className="border border-black"></td><td className="border border-black"></td><td className="border border-black"></td><td className="border border-black"></td></tr>
                                    <tr><td className="border border-black p-1.5 h-8">LOGISTIK</td><td className="border border-black"></td><td className="border border-black"></td><td className="border border-black"></td><td className="border border-black"></td></tr>
                                    <tr><td className="border border-black p-1.5 h-12 leading-tight">KEUANGAN<br/>(PELUNASAN)</td><td className="border border-black"></td><td className="border border-black"></td><td className="border border-black"></td><td className="border border-black"></td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
}