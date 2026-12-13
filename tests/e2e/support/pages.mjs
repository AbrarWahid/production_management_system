import fs from 'node:fs';
import { FIXTURES_FILE } from './env.mjs';

let cache;
export const fx = (key) => {
    cache ??= JSON.parse(fs.readFileSync(FIXTURES_FILE, 'utf8'));
    if (cache[key] == null) {
        throw new Error(`[e2e] Fixture "${key}" tidak ditemukan`);
    }
    return cache[key];
};

/**
 * Every routed Inertia page, grouped by the critical business flow it belongs to.
 * `mobile: true` adds a 390px baseline; `print: true` marks an official document
 * whose format must stay pixel-identical (see print.spec.js).
 */
export const PAGES = [
    // Publik & autentikasi
    { id: 'landing', flow: 'publik', role: null, path: () => '/', component: 'Landing', mobile: true },
    { id: 'landing-rfq-modal', flow: 'publik', role: null, path: () => '/', component: 'Landing', state: 'rfq-modal', viewportOnly: true },
    { id: 'auth-login', flow: 'publik', role: null, path: () => '/login', component: 'Auth/Login', mobile: true },
    { id: 'auth-register', flow: 'publik', role: null, path: () => '/register', component: 'Auth/Register' },
    { id: 'auth-forgot-password', flow: 'publik', role: null, path: () => '/forgot-password', component: 'Auth/ForgotPassword' },
    { id: 'auth-reset-password', flow: 'publik', role: null, path: () => '/reset-password/baseline-token?email=customer%40polman.com', component: 'Auth/ResetPassword' },
    { id: 'auth-verify-email', flow: 'publik', role: 'customer_unverified', path: () => '/verify-email', component: 'Auth/VerifyEmail' },
    { id: 'auth-confirm-password', flow: 'publik', role: 'customer', path: () => '/confirm-password', component: 'Auth/ConfirmPassword' },

    // Alur customer: permintaan → penawaran → PO → tagihan
    { id: 'customer-dashboard', flow: 'customer', role: 'customer', path: () => '/dashboard', component: 'Dashboard', mobile: true },
    { id: 'customer-inquiries-index', flow: 'customer', role: 'customer', path: () => '/inquiries', component: 'Inquiries/Index', mobile: true },
    { id: 'customer-inquiries-create', flow: 'customer', role: 'customer', path: () => '/inquiries/create', component: 'Inquiries/Create' },
    { id: 'customer-inquiries-edit', flow: 'customer', role: 'customer', path: () => `/inquiries/${fx('inquiry.pending')}/edit`, component: 'Inquiries/Edit' },
    { id: 'customer-quotations-index', flow: 'customer', role: 'customer', path: () => '/quotations', component: 'Quotations/Index' },
    { id: 'customer-quotations-show-pending', flow: 'customer', role: 'customer', path: () => `/quotations/${fx('quotation.pending')}`, component: 'Quotations/Show', mobile: true },
    { id: 'customer-quotations-show-rejected', flow: 'customer', role: 'customer', path: () => `/quotations/${fx('quotation.rejected')}`, component: 'Quotations/Show' },
    { id: 'customer-purchase-orders', flow: 'customer', role: 'customer', path: () => '/purchase-orders', component: 'PurchaseOrders/Index', mobile: true },
    { id: 'customer-invoices', flow: 'customer', role: 'customer', path: () => '/customer/invoices', component: 'Customer/Invoices/Index', mobile: true },
    { id: 'customer-profile', flow: 'customer', role: 'customer', path: () => '/profile', component: 'Profile/Edit' },

    // Alur DPB: kajian kelayakan → quotation → job sheet
    { id: 'dpb-dashboard', flow: 'dpb', role: 'staff_dpb', path: () => '/dashboard', component: 'Dashboard' },
    { id: 'dpb-inquiries-index', flow: 'dpb', role: 'staff_dpb', path: () => '/dpb/inquiries', component: 'DPB/Inquiries/Index' },
    { id: 'dpb-inquiries-show', flow: 'dpb', role: 'staff_dpb', path: () => `/dpb/inquiries/${fx('inquiry.pending')}`, component: 'DPB/Inquiries/Show' },
    // CP11I: feasibility decision locked once a quotation exists (11H): pending and approved quotation.
    { id: 'dpb-inquiries-show-locked', flow: 'dpb', role: 'staff_dpb', path: () => `/dpb/inquiries/${fx('inquiry.quotedPending')}`, component: 'DPB/Inquiries/Show', mobile: true },
    { id: 'dpb-inquiries-show-locked-approved', flow: 'dpb', role: 'staff_dpb', path: () => `/dpb/inquiries/${fx('inquiry.quotedApproved')}`, component: 'DPB/Inquiries/Show', mobile: true },
    { id: 'dpb-quotations-index', flow: 'dpb', role: 'staff_dpb', path: () => '/dpb/quotations', component: 'DPB/Quotations/Index' },
    { id: 'dpb-quotations-index-ketua', flow: 'dpb', role: 'ketua_dpb', path: () => '/dpb/quotations', component: 'DPB/Quotations/Index' },
    { id: 'dpb-quotations-create', flow: 'dpb', role: 'staff_dpb', path: () => `/dpb/quotations/${fx('inquiry.feasibleNoQuotation')}/create`, component: 'DPB/Quotations/Create' },
    { id: 'dpb-quotations-edit-rejected', flow: 'dpb', role: 'staff_dpb', path: () => `/dpb/quotations/${fx('quotation.rejected')}/edit`, component: 'DPB/Quotations/Edit' },
    { id: 'dpb-job-sheets-index', flow: 'dpb', role: 'staff_dpb', path: () => '/dpb/job-sheets', component: 'DPB/JobSheets/Index' },
    { id: 'dpb-job-sheets-create', flow: 'dpb', role: 'staff_dpb', path: () => `/dpb/job-sheets/${fx('po.withoutJobSheet')}/create`, component: 'DPB/JobSheets/Create' },
    { id: 'dpb-job-sheets-edit', flow: 'dpb', role: 'staff_dpb', path: () => `/dpb/job-sheets/${fx('jobSheet.pending')}/edit`, component: 'DPB/JobSheets/Edit' },

    // Alur PPC: lantai produksi
    { id: 'ppc-dashboard', flow: 'ppc', role: 'staff_ppc', path: () => '/dashboard', component: 'Dashboard' },
    { id: 'ppc-kanban', flow: 'ppc', role: 'staff_ppc', path: () => '/ppc/job-sheets', component: 'PPC/JobSheets/Index', mobile: true },
    { id: 'ppc-kanban-ketua', flow: 'ppc', role: 'ketua_ppc', path: () => '/ppc/job-sheets', component: 'PPC/JobSheets/Index' },
    { id: 'ppc-kanban-start-dialog', flow: 'ppc', role: 'staff_ppc', path: () => '/ppc/job-sheets', component: 'PPC/JobSheets/Index', state: 'ppc-start-dialog', viewportOnly: true },

    // Alur Logistik: vendor → surat jalan
    { id: 'logistik-dashboard', flow: 'logistik', role: 'staff_logistik', path: () => '/dashboard', component: 'Dashboard' },
    { id: 'logistik-outbound-index', flow: 'logistik', role: 'staff_logistik', path: () => '/logistik/outbound-pos', component: 'Logistik/OutboundPos/Index' },
    { id: 'logistik-outbound-create', flow: 'logistik', role: 'staff_logistik', path: () => `/logistik/outbound-pos/${fx('jobSheet.outhouseNoVendorPo')}/create`, component: 'Logistik/OutboundPos/Create' },
    { id: 'logistik-outbound-edit', flow: 'logistik', role: 'staff_logistik', path: () => `/logistik/outbound-pos/${fx('outboundPo.pending')}/edit`, component: 'Logistik/OutboundPos/Edit' },
    { id: 'logistik-do-index', flow: 'logistik', role: 'staff_logistik', path: () => '/logistik/delivery-orders', component: 'Logistik/DeliveryOrders/Index' },
    { id: 'logistik-do-index-ketua', flow: 'logistik', role: 'ketua_logistik', path: () => '/logistik/delivery-orders', component: 'Logistik/DeliveryOrders/Index' },
    { id: 'logistik-do-create', flow: 'logistik', role: 'staff_logistik', path: () => `/logistik/delivery-orders/${fx('jobSheet.completedNoDo')}/create`, component: 'Logistik/DeliveryOrders/Create' },
    { id: 'logistik-do-edit', flow: 'logistik', role: 'staff_logistik', path: () => `/logistik/delivery-orders/${fx('deliveryOrder.editable')}/edit`, component: 'Logistik/DeliveryOrders/Edit' },

    // Alur Finance: invoice → kuitansi → pembayaran vendor
    { id: 'finance-dashboard', flow: 'finance', role: 'staff_finance', path: () => '/dashboard', component: 'Dashboard', mobile: true },
    { id: 'finance-invoices-index', flow: 'finance', role: 'staff_finance', path: () => '/finance/invoices', component: 'Finance/Invoices/Index', mobile: true },
    { id: 'finance-invoices-index-ketua', flow: 'finance', role: 'ketua_finance', path: () => '/finance/invoices', component: 'Finance/Invoices/Index' },
    { id: 'finance-invoices-create', flow: 'finance', role: 'staff_finance', path: () => `/finance/invoices/${fx('jobSheet.deliveredNoInvoice')}/create`, component: 'Finance/Invoices/Create' },
    { id: 'finance-receipts-index', flow: 'finance', role: 'staff_finance', path: () => '/finance/receipts', component: 'Finance/Receipts/Index' },
    { id: 'finance-receipts-create', flow: 'finance', role: 'staff_finance', path: () => `/finance/receipts/${fx('invoice.pendingVerification')}/create`, component: 'Finance/Receipts/Create' },
    { id: 'finance-vendor-payments', flow: 'finance', role: 'staff_finance', path: () => '/finance/vendor-payments', component: 'Finance/VendorPayments/Index' },

    // Internal: galeri design system (local/testing/e2e saja)
    { id: 'design-system', flow: 'internal', role: 'staff_dpb', path: () => '/_design-system', component: 'Internal/DesignSystem', mobile: true },

    // Dokumen cetak resmi (format dikunci)
    { id: 'print-quotation', flow: 'cetak', role: 'staff_dpb', path: () => `/dpb/quotations/${fx('quotation.pending')}/print`, component: 'Quotations/Print', print: true },
    { id: 'print-job-sheet', flow: 'cetak', role: 'staff_ppc', path: () => `/ppc/job-sheets/${fx('jobSheet.inProgress')}/print`, component: 'PPC/JobSheets/Print', print: true },
    { id: 'print-delivery-order', flow: 'cetak', role: 'staff_logistik', path: () => `/delivery-orders/${fx('deliveryOrder.paidChain')}/print`, component: 'Logistik/DeliveryOrders/Print', print: true },
    { id: 'print-invoice', flow: 'cetak', role: 'staff_finance', path: () => `/invoices/${fx('invoice.paid')}/print`, component: 'Finance/Invoices/Print', print: true },
    { id: 'print-receipt', flow: 'cetak', role: 'staff_finance', path: () => `/receipts/${fx('receipt.paid')}/print`, component: 'Finance/Receipts/Print', print: true },
    { id: 'print-quotation-customer', flow: 'cetak', role: 'customer', path: () => `/quotations/${fx('quotation.pending')}/print`, component: 'Quotations/Print' },
];
