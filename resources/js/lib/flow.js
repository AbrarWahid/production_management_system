/** The production workflow as implemented by the routes and controllers, in order. */
export const PRODUCTION_FLOW = [
    { key: 'inquiry', label: 'Inquiry', owner: 'Customer → DPB' },
    { key: 'quotation', label: 'Quotation', owner: 'DPB → Customer' },
    { key: 'purchase_order', label: 'Purchase Order', owner: 'Customer' },
    { key: 'job_sheet', label: 'Job Sheet', owner: 'DPB' },
    { key: 'production', label: 'Produksi / Vendor', owner: 'PPC · Logistik' },
    { key: 'delivery_order', label: 'Surat Jalan', owner: 'Logistik' },
    { key: 'invoice', label: 'Invoice', owner: 'Finance' },
    { key: 'receipt', label: 'Kuitansi', owner: 'Finance' },
];
