import { Head } from '@inertiajs/react';
import React from 'react';
import { format } from 'date-fns';

/**
 * Template invoice - disamakan dengan invoice fisik (cetak dot-matrix).
 *
 *  - Font monospace + letter-spacing lebar (karakter dot-matrix ±8px/huruf, label ±6px/huruf)
 *  - Garis tipis 1px
 *  - Grid kolom (% lebar tabel):
 *      |-- Our Ref --|-- Qty --|---- Description ----|-- Unit Price --|-- Total --|
 *           14%         15%            31%                 18%            22%
 *  - Garis vertikal 14% berhenti sebelum baris Grand Total; 60% & 78% menerus.
 *  - "Terbilang :" sejajar di baris Grand Total (kiri).
 *
 *  Ganti FONT di bawah jika punya font dot-matrix (mis. 'Dot Matrix', 'Epson1').
 */
const FONT = 'Arial, Helvetica, sans-serif';
const SANS = 'Arial, Helvetica, sans-serif';
const LINE = '#3a3a3a'; // warna garis
const GT_H = 34; // tinggi baris Grand Total (px)

// Ukuran teks: label kecil & nilai (data) lebih besar, keduanya renggang antar huruf
const LBL = 'text-[8px] tracking-[0.15em]';
const VAL = 'text-[10px] tracking-[0.2em]';

// Angka: sedikit lebih rapat supaya nominal besar (mis. 1.000.000.000) tidak mepet garis
const NUM = { letterSpacing: '0.1em' };

const COL = { ref: 'w-[14%]', qty: 'w-[15%]', desc: 'w-[31%]', price: 'w-[18%]', total: 'w-[22%]' };

const fmt = (v) => {
    const n = Number(v);
    return n ? n.toLocaleString('id-ID') : '';
};

const terbilang = (angka) => {
    const bil = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
    if (angka < 12) return bil[angka];
    if (angka < 20) return terbilang(angka - 10) + ' belas';
    if (angka < 100) return terbilang(Math.floor(angka / 10)) + ' puluh ' + terbilang(angka % 10);
    if (angka < 200) return 'seratus ' + terbilang(angka - 100);
    if (angka < 1000) return terbilang(Math.floor(angka / 100)) + ' ratus ' + terbilang(angka % 100);
    if (angka < 2000) return 'seribu ' + terbilang(angka - 1000);
    if (angka < 1e6) return terbilang(Math.floor(angka / 1e3)) + ' ribu ' + terbilang(angka % 1e3);
    if (angka < 1e9) return terbilang(Math.floor(angka / 1e6)) + ' juta ' + terbilang(angka % 1e6);
    if (angka < 1e12) return terbilang(Math.floor(angka / 1e9)) + ' milyar ' + terbilang(angka % 1e9);
    if (angka < 1e15) return terbilang(Math.floor(angka / 1e12)) + ' trilyun ' + terbilang(angka % 1e12);
    return '';
};

const capitalize = (str) => str.replace(/\b\w/g, (l) => l.toUpperCase());

export default function Print({ invoice }) {
    const js = invoice?.job_sheet;
    const po = js?.purchase_order;
    const quotation = po?.quotation;
    const customer = quotation?.inquiry?.customer;
    const products = quotation?.products || [];

    const invoiceDate = format(new Date(invoice?.date || invoice?.created_at || new Date()), 'd-MMM-yyyy');

    const grandTotalWords =
        capitalize(terbilang(Math.floor(Number(invoice?.grand_total) || 0)).replace(/\s+/g, ' ').trim()) + ' Rupiah';

    const unitOf = (name = '') => {
        const n = name.toLowerCase();
        return n.includes('jasa') || n.includes('konsul') ? 'lot' : 'pcs';
    };

    const calcRows = [
        { label: 'Sub Total', value: invoice?.sub_total },
        { label: 'Uang muka', value: invoice?.down_payment },
        { label: 'Diskon', value: invoice?.discount },
        { label: 'DPP 11/12', value: invoice?.dpp },
        { label: 'PPN', value: invoice?.tax_ppn },
        { label: 'Biaya Pengiriman', value: invoice?.shipping_cost },
    ];

    const bd = { borderColor: LINE };

    return (
        <div className="bg-gray-100 min-h-screen py-8 print:py-0 print:bg-white">
            <Head title={`Cetak Invoice - ${invoice?.invoice_number || 'Invoice'}`} />

            <div
                className={`w-[210mm] min-h-[297mm] bg-white mx-auto text-[#222] ${VAL} p-[10mm] print:p-[10mm] shadow-lg print:shadow-none relative`}
                style={{ fontFamily: FONT }}
            >
                {/* Tombol aksi (hanya layar) */}
                <div className="fixed top-4 right-4 print:hidden flex gap-2" style={{ fontFamily: SANS, letterSpacing: 0 }}>
                    <button onClick={() => window.print()} className="bg-blue-600 text-white px-4 py-2 rounded shadow hover:bg-blue-700 font-semibold text-[12px]">
                        Cetak PDF
                    </button>
                    <button onClick={() => window.close()} className="bg-gray-600 text-white px-4 py-2 rounded shadow hover:bg-gray-700 font-semibold text-[12px]">
                        Tutup
                    </button>
                </div>

                {/* Header: logo + nama instansi (rata kiri dengan tabel) */}
                <div className="flex items-center gap-2 mb-2">
                    <img src="/images/logo-polman.png" alt="Polman Logo" className="w-12 h-12 object-contain" />
                    <div className="text-[11px] font-bold tracking-[0.18em] uppercase text-gray-600" style={{ fontFamily: SANS }}>
                        Politeknik Manufaktur Bandung
                    </div>
                </div>

                {/* Kotak customer: tepi kiri = tepi kiri tabel, tepi kanan = garis 60% */}
                <div className="flex items-stretch w-full">
                    <div className="w-[60%] border rounded-[32px] px-5 pt-3 pb-4 flex flex-col" style={bd}>
                        <div className="text-[9px] tracking-[0.15em]">Kepada Yth:</div>
                        <div className="mt-[14px] ml-4">{customer?.name}</div>
                        <div
                            className="mt-[12px] whitespace-pre-wrap leading-[20px]"
                            style={{ textIndent: '8px' }}
                        >
                            {invoice?.address || customer?.address}
                        </div>

                        {/* UP & Telp: jarak tetap dari baris alamat terakhir */}
                        <div className="mt-[10px]">
                            <div className="text-[9px] tracking-[0.18em] flex leading-[20px]">
                                <span className="w-20">UP :</span>
                                <span>{invoice?.up || 'Accounting Dept.'}</span>
                            </div>
                            <div className="text-[9px] tracking-[0.18em] flex leading-[20px]">
                                <span className="w-20">Telp.</span>
                                <span>{customer?.phone}</span>
                            </div>
                        </div>
                    </div>

                    <div className="w-[40%] relative pl-5">
                        <div className="text-[8px] tracking-[0.35em] text-gray-500 leading-[15px] whitespace-nowrap">
                            <p>Jl. Kanayakan No. 21 Bandung 40135</p>
                            <p>T. 022 - 2500241 &nbsp; F. 022 - 2502649</p>
                        </div>
                        <div
                            className="absolute left-5 right-0 bottom-[60px] text-center"
                        >
                            <div className="text-2xl font-bold tracking-widest text-gray-400 font-sans inline-block" style={{ transform: 'scaleY(1.1)', fontFamily: SANS }}>
                                FAKTUR/INVOICE
                            </div>
                        </div>
                    </div>
                </div>

                {/* Baris 1: Your Order | Invoice No | Date */}
                <div className={`flex w-full mt-1 border ${LBL}`} style={bd}>
                    <div className="w-[60%] px-2 py-1 min-h-[53px]">
                        <div>Your Order No., date, ref.</div>
                        <div className={`${VAL} mt-2`}>{po?.po_number || ''}</div>
                    </div>
                    <div className="w-[18%] border-l px-2 py-1" style={bd}>
                        <div>Invoice No. :</div>
                        <div className={`${VAL} mt-2 whitespace-nowrap`} style={{ letterSpacing: '0.1em' }}>{invoice?.invoice_number || ''}</div>
                    </div>
                    <div className="w-[22%] border-l px-2 py-1" style={bd}>
                        <div>Date :</div>
                        <div className={`${VAL} mt-2 text-center`}>{invoiceDate}</div>
                    </div>
                </div>

                {/* Baris 2: DO No | Term of Payment | Remarks */}
                <div className={`flex w-full border-x border-b ${LBL}`} style={bd}>
                    <div className="w-[29%] px-2 py-1 min-h-[40px]">
                        <div>DO No.</div>
                        <div className={`${VAL} mt-1`}>{js?.delivery_order?.do_number || ''}</div>
                    </div>
                    <div className="w-[31%] border-l px-2 py-1" style={bd}>
                        <div>Term of Payment</div>
                        <div className={`${VAL} mt-1 text-center`}>{quotation?.payment_terms || ''}</div>
                    </div>
                    <div className="w-[40%] border-l px-2 py-1" style={bd}>
                        <div>Remarks</div>
                        <div className={`${VAL} mt-1 text-right whitespace-pre-wrap`}>{invoice?.remarks || ''}</div>
                    </div>
                </div>

                {/* Tabel item + perhitungan + grand total */}
                <div className="relative flex flex-col border-x border-b min-h-[400px]" style={bd}>
                    {/* Garis vertikal: 14% berhenti sebelum Grand Total; 60% & 78% menerus */}
                    <div className="absolute top-0 left-[14%] w-px" style={{ bottom: GT_H, background: LINE }} />
                    <div className="absolute top-0 bottom-0 left-[60%] w-px" style={{ background: LINE }} />
                    <div className="absolute top-0 bottom-0 left-[78%] w-px" style={{ background: LINE }} />

                    {/* Header kolom */}
                    <div className={`relative flex border-b text-center items-center h-[30px] ${LBL}`} style={bd}>
                        <div className="w-[14%]">Our Ref.</div>
                        <div className="w-[46%]">Description</div>
                        <div className="w-[18%]">Unit Price</div>
                        <div className="w-[22%]">Total</div>
                    </div>

                    {/* Daftar item */}
                    <div className="relative pt-[20px]">
                        {products.map((p, i) => (
                            <div key={i} className="flex leading-[16px]">
                                <div className={`${COL.ref} text-center`}>{i === 0 ? quotation?.quotation_number : ''}</div>
                                <div className={`${COL.qty} pl-[28px] whitespace-pre`}>{`${p.quantity}  ${unitOf(p.name)}`}</div>
                                <div className={`${COL.desc} pl-1`}>{p.name}</div>
                                <div className={`${COL.price} text-right pr-[20px]`} style={NUM}>{fmt(p.unit_price)}</div>
                                <div className={`${COL.total} text-right pr-[14px]`} style={NUM}>{fmt(p.total_price)}</div>
                            </div>
                        ))}
                    </div>

                    {/* Perhitungan */}
                    <div className="relative mt-auto pb-[3px]">
                        {calcRows.map((r) => (
                            <div key={r.label} className="flex leading-[16px]">
                                <div className="w-[60%] text-right pr-1">{r.label}</div>
                                <div className="w-[18%]" />
                                <div className="w-[22%] text-right pr-[14px]" style={NUM}>{fmt(r.value)}</div>
                            </div>
                        ))}
                    </div>

                    {/* Baris Grand Total: "Terbilang :" di kiri */}
                    <div className="relative flex border-t items-center" style={{ ...bd, height: GT_H }}>
                        <div className={`w-[60%] pl-1 ${LBL}`}>Terbilang :</div>
                        <div className="w-[18%] pl-3">Grand Total</div>
                        <div className="w-[22%] text-right pr-[14px]" style={NUM}>{fmt(invoice?.grand_total)}</div>
                    </div>
                </div>

                {/* Kotak terbilang: menyatu dengan tabel (berbagi garis bawah tabel, sudut bawah rounded) */}
                <div className="border border-t-0 py-3 text-center" style={bd}>
                    # {grandTotalWords} #
                </div>

                {/* Footer */}
                <div className="flex w-full mt-1">
                    <div className="w-[60%] text-[8px] tracking-[0.03em] leading-[11px]">
                        <div>note : payment should be transferred to</div>
                        <div className="font-bold mt-1">Bank BNI</div>
                        <div>A/C 00050 100177 8202 a.n. RPL 022 BLU Polman Bdg Utk Ops F2KP</div>
                        <div>Swift : BNIIDJA</div>
                    </div>

                    <div className="w-[40%] text-[11px] tracking-[0.2em] leading-[15px]">
                        <div className="flex">
                            <span className="w-[48%]">Bandung,</span>
                            <span>{invoiceDate}</span>
                        </div>
                        <div>Ketua Tim Kerja Keuangan</div>
                        <div className="h-[100px]" />
                        <div>Iva Febriani Irawati</div>
                    </div>
                </div>
            </div>
        </div>
    );
}