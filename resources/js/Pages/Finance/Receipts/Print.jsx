import { Head, usePage } from '@inertiajs/react';
import React from 'react';
import { format } from 'date-fns';

export default function Print({ receipt }) {
    const { auth } = usePage().props;
    const invoice = receipt.invoice;
    const js = invoice?.job_sheet;
    const po = js?.purchase_order;
    const customer = po?.quotation?.inquiry?.customer;

    // Use current date as Print Date or Receipt creation date
    const receiptDate = receipt.created_at ? format(new Date(receipt.created_at), 'dd/M/yyyy') : '';
    
    return (
        <div className="bg-gray-100 min-h-screen py-8 print:py-0 print:bg-white">
            <Head title={`Cetak Kuitansi - ${invoice?.invoice_number || 'Kuitansi'}`} />
            
            <div className="w-[210mm] min-h-[148mm] bg-white mx-auto text-black font-sans text-sm p-[15mm] print:p-0 shadow-lg print:shadow-none relative" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
                {/* Fixed Action Button for screen only */}
                <div className="fixed top-4 right-4 print:hidden flex gap-2">
                    <button onClick={() => window.print()} className="bg-blue-600 text-white px-4 py-2 rounded shadow hover:bg-blue-700 font-semibold">
                        Cetak PDF
                    </button>
                    <button onClick={() => window.close()} className="bg-gray-600 text-white px-4 py-2 rounded shadow hover:bg-gray-700 font-semibold">
                        Tutup
                    </button>
                </div>

                {/* Header */}
                <div className="flex justify-between items-center mb-6 px-2">
                    <div className="flex items-center gap-4">
                        <img src="/images/logo-polman.png" alt="Polman Logo" className="w-16 h-16 object-contain" />
                        <div>
                            <div className="text-[14px] font-bold tracking-wider uppercase text-gray-700">Politeknik Manufaktur Bandung</div>
                        </div>
                    </div>
                    <div className="text-right">
                        <div className="text-2xl font-bold tracking-widest text-gray-400 font-sans" style={{ transform: 'scaleY(1.1)' }}>
                            KUITANSI
                        </div>
                    </div>
                </div>

                {/* Top Reference Boxes */}
                <div className="flex w-full border-t-[1.5px] border-l-[1.5px] border-r-[1.5px] border-black">
                    <div className="w-1/3 border-r-[1.5px] border-black p-1 px-3 flex flex-col justify-between min-h-[40px]">
                        <div className="text-[10px]">Your Ref. No :</div>
                        <div className="text-center font-bold text-[13px] mt-1">{po?.po_number || '-'}</div>
                    </div>
                    <div className="w-1/3 border-r-[1.5px] border-black p-1 px-3 flex flex-col justify-between min-h-[40px]">
                        <div className="text-[10px]">Our Ref. No :</div>
                        <div className="text-center font-bold text-[13px] mt-1">{invoice?.up || po?.quotation?.inquiry?.id || '-'}</div>
                    </div>
                    <div className="w-1/3 p-1 px-3 flex flex-col justify-between min-h-[40px]">
                        <div className="text-[10px]">Invoice No. :</div>
                        <div className="text-center font-bold text-[13px] mt-1">{invoice?.invoice_number || '-'}</div>
                    </div>
                </div>

                {/* Body Details */}
                <div className="border-[1.5px] border-black p-4 space-y-6 text-[12px] pt-6 pb-1">
                    <div className="flex">
                        <div className="w-[35mm] text-gray-700 shrink-0">Sudah Terima dari</div>
                        <div className="w-[5mm] text-center shrink-0">:</div>
                        <div className="flex-1 font-bold text-[13px] pl-2">{receipt.received_from || customer?.name}</div>
                    </div>
                    
                    <div className="flex">
                        <div className="w-[35mm] text-gray-700 shrink-0">Sejumlah Uang</div>
                        <div className="w-[5mm] text-center shrink-0">:</div>
                        <div className="flex-1 italic font-bold tracking-wide pl-2">{receipt.amount_text}</div>
                    </div>

                    <div className="flex min-h-[120px]">
                        <div className="w-[35mm] text-gray-700 shrink-0">Untuk Pembayaran</div>
                        <div className="w-[5mm] text-center shrink-0">:</div>
                        <div className="flex-1 flex gap-2 pl-2">
                            <div className="w-[45%] whitespace-pre-wrap leading-relaxed pr-2">{receipt.payment_for}</div>
                            
                            {/* Breakdown (if available in invoice) */}
                            {invoice && (
                            <div className="flex flex-col gap-1 w-[55%] mt-[18px]">
                                {(invoice.products || []).map((product, idx) => (
                                    <div key={idx} className="flex justify-between">
                                        <div className="w-[70%]">{product.name}</div>
                                        <div className="w-[30%] text-right">{Number(product.total_price || product.total).toLocaleString('id-ID')}</div>
                                    </div>
                                ))}
                                {Number(invoice.down_payment) > 0 && (
                                    <div className="flex justify-between">
                                        <div className="w-[70%]">Uang muka</div>
                                        <div className="w-[30%] text-right">({Number(invoice.down_payment).toLocaleString('id-ID')})</div>
                                    </div>
                                )}
                                {Number(invoice.dpp) > 0 && (
                                    <div className="flex justify-between">
                                        <div className="w-[70%]">DPP 11/12</div>
                                        <div className="w-[30%] text-right">{Number(invoice.dpp).toLocaleString('id-ID')}</div>
                                    </div>
                                )}
                                {Number(invoice.tax_ppn) > 0 && (
                                    <div className="flex justify-between">
                                        <div className="w-[70%]">PPN</div>
                                        <div className="w-[30%] text-right">{Number(invoice.tax_ppn).toLocaleString('id-ID')}</div>
                                    </div>
                                )}
                            </div>
                            )}
                        </div>
                    </div>

                    <div className="flex mt-8">
                        <div className="w-[35mm] text-gray-700 shrink-0">Pembayaran Melalui</div>
                        <div className="w-[5mm] text-center shrink-0">:</div>
                        <div className="flex-1 text-[11px] font-medium text-gray-800 pl-2">
                            <div className="whitespace-pre-wrap leading-relaxed">{receipt.payment_method}</div>
                        </div>
                    </div>
                </div>

                {/* Footer Section */}
                <div className="flex justify-between mt-2 px-1">
                    {/* Note and Grand Total */}
                    <div className="flex flex-col text-[11px] text-gray-800 pt-1">
                        <div className="leading-tight">
                            <div>note : payment should be transferred to</div>
                            <div>Bank BRI</div>
                            <div>A/C 04050 100177 8303 a.n. RPL 022 BLU Polman Bdg Ops P2KR</div>
                        </div>
                        
                        <div className="mt-4 pb-1">
                            {/* Grand Total Box */}
                            <div className="border-[1.5px] border-black py-2 px-8 font-bold text-[15px] tracking-wider inline-block text-black">
                                {Number(receipt.amount).toLocaleString('id-ID')}
                            </div>
                        </div>
                    </div>

                    {/* Signature */}
                    <div className="text-[12px] w-[250px] flex flex-col justify-between pt-1">
                        <div>
                            <div className="mb-1 text-left">Bandung, {receiptDate}</div>
                            <div className="text-left">Ketua Tim Kerja Keuangan</div>
                        </div>
                        <div className="text-left font-bold mt-16 pb-1">{auth?.user?.name || 'Iva Febriani Irawati'}</div>
                    </div>
                </div>
            </div>
        </div>
    );
}
