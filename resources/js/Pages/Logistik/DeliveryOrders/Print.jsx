import { Head, usePage } from '@inertiajs/react';
import React, { useEffect } from 'react';
import { format } from 'date-fns';

export default function Print({ deliveryOrder }) {
    const { auth } = usePage().props;
    const js = deliveryOrder.job_sheet;
    const po = js?.purchase_order;
    const customer = po?.quotation?.inquiry?.customer;

    // Format DO date
    const doDate = deliveryOrder.delivery_date ? format(new Date(deliveryOrder.delivery_date), 'dd/M/yyyy') : '';

    return (
        <div className="bg-gray-100 min-h-screen py-8 print:py-0 print:bg-white">
            <Head title={`Cetak DO - ${deliveryOrder.do_number}`} />
            
            <div className="w-[210mm] min-h-[297mm] bg-white mx-auto text-black font-sans text-sm p-[15mm] print:p-0 shadow-lg print:shadow-none" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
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
                <div className="flex justify-between items-start mb-6">
                    <div className="flex items-center gap-4">
                        <img src="/images/logo-polman.png" alt="Polman Logo" className="w-[70px] h-[70px] object-contain" />
                        <div>
                            <div className="text-[10px] tracking-wide text-gray-700">KEMENTERIAN PENDIDIKAN TINGGI, SAINS DAN TEKNOLOGI</div>
                            <div className="text-[17px] font-bold tracking-wider">POLITEKNIK MANUFAKTUR BANDUNG</div>
                            <div className="text-[10px] text-gray-700">(d/h POLITEKNIK MEKANIK SWISS - ITB)</div>
                        </div>
                    </div>
                    <div className="text-right flex flex-col items-end pt-2">
                        <div className="text-[26px] font-bold tracking-widest text-gray-400 mb-2 font-sans" style={{ transform: 'scaleY(1.3)' }}>
                            DELIVERY<br/>ORDER
                        </div>
                        <div className="text-[11px] flex justify-end gap-6 w-full font-bold">
                            <span>Page : &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>
                            <span>Of : &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>
                        </div>
                    </div>
                </div>

                {/* Customer and DO Info */}
                <div className="flex justify-between items-end relative w-full mb-0">
                    {/* Left Box (Customer) */}
                    <div className="border-[1.5px] border-black p-2 min-h-[110px] mb-2" style={{ width: '42%' }}>
                        <div className="text-[11px] underline mb-1">Kepada Yth:</div>
                        <div className="font-bold text-[12px] uppercase">{customer?.name}</div>
                        <div className="text-[12px] mt-2 whitespace-pre-wrap uppercase">{customer?.address || 'TEMPAT'}</div>
                    </div>

                    {/* Right Box (DO Details) */}
                    <div className="flex flex-col border-t-[1.5px] border-l-[1.5px] border-r-[1.5px] border-black absolute right-0 bottom-0 bg-white" style={{ width: '50%' }}>
                        <div className="flex border-b-[1.5px] border-black min-h-[30px]">
                            <div className="w-[50%] border-r-[1.5px] border-black p-1 px-2 text-[11px] flex gap-2 items-center">
                                <span className="font-bold">D. O. No.:</span>
                                <span className="tracking-wider">{deliveryOrder.do_number}</span>
                            </div>
                            <div className="w-[50%] p-1 px-2 text-[11px] flex gap-2 items-center">
                                <span className="font-bold">Date:</span>
                                <span>{doDate}</span>
                            </div>
                        </div>
                        <div className="p-1 px-2 text-[11px] flex items-center gap-4 min-h-[35px]">
                            <span className="font-bold">Your Order No., date, ref. :</span>
                            <span className="tracking-wider">{po?.po_number}</span>
                        </div>
                    </div>
                </div>

                {/* Main Table */}
                <div className="border-[1.5px] border-black">
                    <table className="w-full text-left" style={{ tableLayout: 'fixed' }}>
                        <thead>
                            {/* Column Headers */}
                            <tr className="border-b-[1.5px] border-black bg-white">
                                <th className="p-2 border-r-[1.5px] border-black font-bold text-[11px] w-[20%] text-center align-middle">Our ref. No.</th>
                                <th className="p-2 border-r-[1.5px] border-black font-bold text-[11px] w-[15%] text-center align-middle">Quantity</th>
                                <th className="p-2 border-r-[1.5px] border-black font-bold text-[11px] w-[40%] text-center align-middle">Description</th>
                                <th className="p-2 font-bold text-[11px] w-[25%] text-center align-middle">Forwarding Instructions</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr className="border-b-[1.5px] border-black h-[350px]">
                                <td className="p-2 border-r-[1.5px] border-black text-[12px] align-top text-center tracking-wider">
                                    {js?.job_sheet_number}
                                </td>
                                <td className="p-2 border-r-[1.5px] border-black text-[12px] align-top text-center whitespace-pre-wrap font-mono tracking-widest">
                                    {deliveryOrder.quantity}
                                </td>
                                <td className="p-2 border-r-[1.5px] border-black text-[12px] align-top whitespace-pre-wrap uppercase font-medium">
                                    {deliveryOrder.description}
                                </td>
                                <td className="p-2 text-[12px] align-top whitespace-pre-wrap uppercase">
                                    {deliveryOrder.forwarding_instructions}
                                </td>
                            </tr>
                            {/* Footer Signatures */}
                            <tr className="h-[140px]">
                                <td colSpan={4} className="p-4 align-top text-[11px]">
                                    <div className="flex justify-between h-full">
                                        {/* Left Side */}
                                        <div className="flex flex-col justify-between h-full w-1/2">
                                            <div className="font-bold">We acknowledge receipt of the above-mentioned goods :</div>
                                            <div className="flex gap-8 items-end mt-16">
                                                <div className="text-center w-24">
                                                    <div className="border-b-[1.5px] border-black mb-1"></div>
                                                    <div className="font-bold">Date</div>
                                                </div>
                                                <div className="text-center w-40">
                                                    <div className="border-b-[1.5px] border-black mb-1"></div>
                                                    <div className="font-bold">Signature/Stamp</div>
                                                </div>
                                            </div>
                                        </div>
                                        
                                        {/* Right Side */}
                                        <div className="flex flex-col justify-between h-full w-1/2 items-end pr-8">
                                            <div className="font-bold tracking-wide text-center w-72">POLITEKNIK MANUFAKTUR NEGERI BANDUNG</div>
                                            <div className="text-center w-72 mt-16">
                                                <div className="border-b-[1.5px] border-black mx-12 mb-1"></div>
                                                <div className="font-bold">{auth?.user?.name || 'Roni Kusnowo'}</div>
                                            </div>
                                        </div>
                                    </div>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
