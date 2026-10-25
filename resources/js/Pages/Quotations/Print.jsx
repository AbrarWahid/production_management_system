import { Head } from '@inertiajs/react';
import React, { useEffect } from 'react';

export default function Print({ quotation }) {
    useEffect(() => {
        // Otomatis bisa memanggil dialog print:
        // window.print();
    }, []);

    const inquiry = quotation.inquiry || {};
    const customer = inquiry.customer || {};
    const products = quotation.products || [];
    
    // Format tanggal
    const date = new Date(quotation.created_at || new Date());
    const formattedDate = date.toLocaleDateString('id-ID', {
        day: '2-digit', month: 'long', year: 'numeric'
    });

    // Waktu pengerjaan (4 hari setelah tanggal pembuatan)
    const workingDate = new Date(date);
    workingDate.setDate(workingDate.getDate() + 4);
    const formattedWorkingDate = workingDate.toLocaleDateString('id-ID', {
        day: '2-digit', month: 'long', year: 'numeric'
    });

    return (
        <div className="min-h-screen bg-gray-100 py-8 print:py-0 print:bg-white flex justify-center">
            <Head title={`Quotation - ${quotation.quotation_number || quotation.id}`} />
            
            <div className="w-[210mm] min-h-[297mm] bg-white shadow-xl relative overflow-hidden print:shadow-none print:w-full print:h-auto">

                {/* Control bar, hidden on print */}
                <div className="print:hidden absolute top-0 left-0 w-full bg-blue-600 p-4 flex justify-between items-center z-10 shadow-md">
                    <span className="text-white font-semibold">Tampilan Cetak Quotation</span>
                    <div className="flex gap-4">
                        <button 
                            onClick={() => window.close()} 
                            className="px-4 py-2 bg-white/20 hover:bg-white/30 text-white rounded text-sm transition-colors"
                        >
                            Tutup
                        </button>
                        <button 
                            onClick={() => window.print()} 
                            className="px-4 py-2 bg-white text-blue-600 font-bold rounded text-sm hover:bg-gray-100 shadow-sm transition-colors"
                        >
                            Cetak (PDF)
                        </button>
                    </div>
                </div>

                {/* Document Content */}
                <div className="p-[15mm] sm:p-[20mm] pt-[80px] print:pt-[15mm] text-black font-sans relative z-10">
                    
                    {/* Header Table */}
                    <table className="w-full border-collapse border border-black mb-6 text-xs sm:text-[13px]">
                        <tbody>
                            <tr>
                                <td className="border border-black px-2 py-1 font-bold w-[35%]">DATE : {formattedDate}</td>
                                <td className="border border-black px-2 py-1 font-bold w-[25%]">PAGE : 1 of 1</td>
                                <td className="border border-black px-2 py-1 font-bold whitespace-nowrap">Ref. No. : {quotation.quotation_number || inquiry.document_number}</td>
                                <td className="border border-black px-2 py-1 font-bold whitespace-nowrap bg-gray-50">FAX - MESSAGE</td>
                            </tr>
                            <tr>
                                <td colSpan="2" className="border border-black p-3 align-top">
                                    <div className="flex gap-4 items-start">
                                        {/* Logo */}
                                        <img src="/images/logo-polman.png" alt="Polman" className="w-[70px] h-[70px] object-contain" onError={(e) => { e.target.style.display='none' }} />
                                        
                                        <div className="text-[10px] leading-[1.2] flex-1">
                                            <p className="font-medium">JL. KANAYAKAN DAGO (JL. IR. H. JUANDA)</p>
                                            <p className="font-medium">TROMOL POS 851 BANDUNG 40008 -</p>
                                            <p className="font-medium">INDONESIA</p>
                                            <table className="mt-1.5 w-full">
                                                <tbody>
                                                    <tr><td className="w-10">Phone</td><td>: ( 022 ) 2500241 ( 5 lines )</td></tr>
                                                    <tr><td>Fax</td><td>: ( 022 ) 2502649</td></tr>
                                                    <tr><td>E-mail</td><td>: upmpolman@gmail.com</td></tr>
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </td>
                                <td colSpan="2" rowSpan="2" className="border border-black p-3 align-top bg-gray-50/50">
                                    <table className="w-full text-xs">
                                        <tbody>
                                            <tr><td className="font-bold w-10 align-top">To</td><td className="font-bold align-top">: {customer.name || '-'}</td></tr>
                                            <tr><td className="align-top">Attn</td><td className="align-top">: {customer.contact_person || '-'}</td></tr>
                                            <tr><td className="align-top">Add</td><td className="align-top">: {customer.address || '-'}</td></tr>
                                            <tr><td className="align-top">Tlp</td><td className="align-top">: {customer.phone || '-'}</td></tr>
                                            <tr><td className="align-top">E-mail</td><td className="align-top">: {customer.email || '-'}</td></tr>
                                        </tbody>
                                    </table>
                                </td>
                            </tr>
                            <tr>
                                <td colSpan="2" className="border border-black p-2 text-center bg-gray-50/50">
                                    <div className="text-[11px]">Ministry of Education and Culture</div>
                                    <div className="font-bold text-[15px] tracking-wide mt-0.5">POLITEKNIK MANUFAKTUR BANDUNG</div>
                                    <div className="text-[10px]">(BANDUNG POLYTECHNIC FOR MANUFACTURING)</div>
                                </td>
                            </tr>
                        </tbody>
                    </table>

                    {/* Title */}
                    <h2 className="font-bold text-[15px] mb-4 underline decoration-2 underline-offset-4">Penawaran {quotation.quotation_number || inquiry.document_number || 'Q'}</h2>
                    
                    <p className="mb-2 text-[13.5px]">Berikut kami sampaikan dengan hormat penawaran harga sebagai berikut:</p>
                    <p className="font-bold text-[13.5px]">A.</p>

                    {/* Products Table */}
                    <table className="w-full border-collapse border border-black mb-5 text-[13px]">
                        <thead>
                            <tr className="bg-gray-100">
                                <th className="border border-black py-1.5 px-1 text-center font-bold w-8">No</th>
                                <th className="border border-black py-1.5 px-2 text-center font-bold">Nama Produk</th>
                                <th className="border border-black py-1.5 px-1 text-center font-bold w-12">Jml</th>
                                <th className="border border-black py-1.5 px-2 text-center font-bold">Jenis</th>
                                <th className="border border-black py-1.5 px-2 text-center font-bold">Material</th>
                                <th className="border border-black py-1.5 px-2 text-center font-bold w-28">Harga Satuan</th>
                                <th className="border border-black py-1.5 px-2 text-center font-bold w-32">Harga</th>
                            </tr>
                        </thead>
                        <tbody>
                            {products && products.length > 0 ? (
                                products.map((product, idx) => (
                                    <tr key={idx}>
                                        <td className="border border-black py-1.5 px-1 text-center">{idx + 1}</td>
                                        <td className="border border-black py-1.5 px-2">{product.name}</td>
                                        <td className="border border-black py-1.5 px-1 text-center">{product.quantity} <span className="text-[10px]">pcs</span></td>
                                        <td className="border border-black py-1.5 px-2 text-center">{product.jenis || '-'}</td>
                                        <td className="border border-black py-1.5 px-2 text-center">{product.material || '-'}</td>
                                        <td className="border border-black py-1.5 px-2">
                                            <div className="flex justify-between">
                                                <span>Rp</span>
                                                <span className="tabular-nums">{Number(product.unit_price).toLocaleString('id-ID')}</span>
                                            </div>
                                        </td>
                                        <td className="border border-black py-1.5 px-2 font-medium bg-gray-50/50">
                                            <div className="flex justify-between">
                                                <span>Rp</span>
                                                <span className="tabular-nums">{Number(product.total_price).toLocaleString('id-ID')}</span>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="7" className="border border-black py-4 px-2 text-center whitespace-pre-wrap italic">
                                        {quotation.calculation_details || "Sesuai rincian yang disepakati"}
                                    </td>
                                </tr>
                            )}
                            {/* TOTAL ROW */}
                            <tr>
                                <td colSpan="6" className="border border-black py-1.5 px-2 text-right font-bold tracking-wider">TOTAL</td>
                                <td className="border border-black py-1.5 px-2 font-bold bg-gray-100">
                                    <div className="flex justify-between">
                                        <span>Rp</span>
                                        <span className="tabular-nums">{Number(quotation.total_amount).toLocaleString('id-ID')}</span>
                                    </div>
                                </td>
                            </tr>
                        </tbody>
                    </table>

                    {/* Notes */}
                    <div className="mb-4 text-[13.5px]">
                        <p className="font-bold mb-1 underline">Catatan :</p>
                        <ul className="list-disc pl-5 space-y-0.5">
                            <li>Waktu Pengerjaan : {formattedWorkingDate}, dikerjakan setelah terbit PO</li>
                            <li>Harga tsb. diatas <span className="font-bold italic underline">tidak termasuk</span> biaya pengiriman barang</li>
                            <li>Jika PO melebihi tanggal berlaku penawaran, maka jadwal produksi diatur ulang</li>
                        </ul>
                    </div>

                    {/* Payment Terms */}
                    <div className="mb-6 text-[13.5px]">
                        <p>Syarat pembayaran :</p>
                        <p className="font-bold text-center mt-2 mb-4 text-base tracking-widest uppercase">
                            {inquiry.details?.terms_of_payment ? inquiry.details.terms_of_payment : 'COD ATAU TRANSFER'}
                        </p>

                        <p className="text-center mb-1">Pembayaran dapat dilakukan langsung di Politeknik atau di transfer ke :</p>
                        <div className="text-center font-bold">
                            <p>Bank BRI</p>
                            <p>No. Rekening 040501001778303</p>
                            <p>a.n RPL 022 BLU POLMAN BDG UTK OPS P2KR</p>
                        </div>
                    </div>

                    {/* Validity */}
                    <div className="mb-8 text-[13.5px]">
                        <p>Penawaran harga ini berlaku sampai <span className="font-bold">18 Agustus 2026</span></p>
                        <p>Atas perhatian serta kerjasama yang baik kami ucapkan terima kasih.</p>
                    </div>

                    {/* Footer Signature */}
                    <div className="text-[13.5px] flex flex-col items-start pb-8">
                        <p>Hormat kami,</p>
                        <p className="mb-16">Ka. Div. Pengembangan Bisnis</p>
                        
                        <p className="underline font-bold decoration-2 underline-offset-4">Roni Kusnowo</p>
                        <p className="mt-1">NIP. 197502272000121001</p>
                    </div>
                </div>
            </div>
        </div>
    );
}
