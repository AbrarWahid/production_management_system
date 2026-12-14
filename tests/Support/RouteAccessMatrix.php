<?php

namespace Tests\Support;

use App\Models\DeliveryOrder;
use App\Models\Inquiry;
use App\Models\Invoice;
use App\Models\JobSheet;
use App\Models\OutboundPo;
use App\Models\PurchaseOrder;
use App\Models\Quotation;

/**
 * Snapshot of the role-based access rules enforced by routes/web.php and routes/auth.php.
 *
 * "allow" values:
 *   - list of roles  : only these roles may access (others must receive 403)
 *   - 'auth'         : any authenticated user
 *   - 'guest'        : guests only (authenticated users are redirected)
 *   - 'public'       : everyone
 *
 * "expect" for allowed GET requests:
 *   - Inertia component name : 200 + rendered component must match
 *   - 'redirect'             : allowed, but the controller redirects
 *   - null                   : not executed for allowed users (side effects or signed URL)
 */
class RouteAccessMatrix
{
    public const ROLES = [
        'customer',
        'staff_dpb', 'ketua_dpb',
        'staff_ppc', 'ketua_ppc',
        'staff_logistik', 'ketua_logistik',
        'staff_finance', 'ketua_finance',
    ];

    public const DPB = ['staff_dpb', 'ketua_dpb'];
    public const PPC = ['staff_ppc', 'ketua_ppc'];
    public const LOGISTIK = ['staff_logistik', 'ketua_logistik'];
    public const FINANCE = ['staff_finance', 'ketua_finance'];

    /** URIs owned by framework packages, outside the application's access model. */
    public const VENDOR_URIS = ['up', 'sanctum/csrf-cookie', 'storage/{path}'];

    public static function routes(): array
    {
        $inquiry = fn (string $number) => Inquiry::where('document_number', $number)->value('id');
        $quotation = fn (string $number) => Quotation::where('quotation_number', $number)->value('id');
        $po = fn (string $number) => PurchaseOrder::where('po_number', $number)->value('id');
        $jobSheet = fn (string $number) => JobSheet::where('job_sheet_number', $number)->value('id');
        $outbound = fn (string $number) => OutboundPo::where('po_number', $number)->value('id');
        $do = fn (string $number) => DeliveryOrder::where('do_number', $number)->value('id');
        $invoice = fn (string $number) => Invoice::where('invoice_number', $number)->value('id');
        $receipt = fn (string $invoiceNumber) => Invoice::where('invoice_number', $invoiceNumber)->first()?->receipt?->id;

        return [
            // Public & shared
            'landing' => ['method' => 'GET', 'allow' => 'public', 'expect' => 'Landing'],
            'public-inquiry.store' => ['method' => 'POST', 'allow' => 'public', 'expect' => null],
            'dashboard' => ['method' => 'GET', 'allow' => 'auth', 'expect' => 'Dashboard'],
            'profile.edit' => ['method' => 'GET', 'allow' => 'auth', 'expect' => 'Profile/Edit'],
            'profile.update' => ['method' => 'PATCH', 'allow' => 'auth', 'expect' => null],
            'profile.destroy' => ['method' => 'DELETE', 'allow' => 'auth', 'expect' => null],
            'delivery-orders.print' => ['method' => 'GET', 'allow' => 'auth', 'expect' => 'Logistik/DeliveryOrders/Print', 'params' => fn () => ['delivery_order' => $do('DO26.0004')]],
            'invoices.print' => ['method' => 'GET', 'allow' => 'auth', 'expect' => 'Finance/Invoices/Print', 'params' => fn () => ['invoice' => $invoice('Inv-26.11.0003')]],
            // Phase 11 (B-1): record-scoped file delivery. Other roles 403; customer ownership is tested in SecureFileAccessTest.
            'files.inquiry-attachment' => ['method' => 'GET', 'allow' => ['customer', 'staff_dpb', 'ketua_dpb'], 'expect' => null, 'params' => fn () => ['inquiry' => $inquiry('RFQ26.0001')]],
            'files.purchase-order-document' => ['method' => 'GET', 'allow' => ['customer', 'staff_dpb'], 'expect' => null, 'params' => fn () => ['purchase_order' => $po('PO/STM/2026/0107')]],
            'files.invoice-proof' => ['method' => 'GET', 'allow' => ['customer', 'staff_finance', 'ketua_finance'], 'expect' => null, 'params' => fn () => ['invoice' => $invoice('Inv-26.11.0003'), 'kind' => 'dp-proof']],
            'receipts.print' => ['method' => 'GET', 'allow' => 'auth', 'expect' => 'Finance/Receipts/Print', 'params' => fn () => ['receipt' => $receipt('Inv-26.11.0003')]],

            // Auth scaffolding
            'login' => ['method' => 'GET', 'allow' => 'guest', 'expect' => 'Auth/Login'],
            'POST login' => ['method' => 'POST', 'uri' => 'login', 'allow' => 'guest', 'expect' => null],
            'register' => ['method' => 'GET', 'allow' => 'guest', 'expect' => 'Auth/Register'],
            'POST register' => ['method' => 'POST', 'uri' => 'register', 'allow' => 'guest', 'expect' => null],
            'password.request' => ['method' => 'GET', 'allow' => 'guest', 'expect' => 'Auth/ForgotPassword'],
            'password.email' => ['method' => 'POST', 'allow' => 'guest', 'expect' => null],
            'password.reset' => ['method' => 'GET', 'allow' => 'guest', 'expect' => 'Auth/ResetPassword', 'params' => fn () => ['token' => 'baseline-token']],
            'password.store' => ['method' => 'POST', 'allow' => 'guest', 'expect' => null],
            'verification.notice' => ['method' => 'GET', 'allow' => 'auth', 'expect' => 'redirect'],
            'verification.verify' => ['method' => 'GET', 'allow' => 'auth', 'expect' => null, 'params' => fn () => ['id' => 1, 'hash' => 'x']],
            'verification.send' => ['method' => 'POST', 'allow' => 'auth', 'expect' => null],
            'password.confirm' => ['method' => 'GET', 'allow' => 'auth', 'expect' => 'Auth/ConfirmPassword'],
            'POST confirm-password' => ['method' => 'POST', 'uri' => 'confirm-password', 'allow' => 'auth', 'expect' => null],
            'password.update' => ['method' => 'PUT', 'allow' => 'auth', 'expect' => null],
            'logout' => ['method' => 'POST', 'allow' => 'auth', 'expect' => null],

            // Internal tooling (registered only in local/testing/e2e)
            'design-system' => ['method' => 'GET', 'allow' => [...self::DPB, ...self::PPC, ...self::LOGISTIK, ...self::FINANCE], 'expect' => 'Internal/DesignSystem'],

            // Customer
            'inquiries.index' => ['method' => 'GET', 'allow' => ['customer'], 'expect' => 'Inquiries/Index'],
            'inquiries.create' => ['method' => 'GET', 'allow' => ['customer'], 'expect' => 'Inquiries/Create'],
            'inquiries.store' => ['method' => 'POST', 'allow' => ['customer'], 'expect' => null],
            'inquiries.edit' => ['method' => 'GET', 'allow' => ['customer'], 'expect' => 'Inquiries/Edit', 'params' => fn () => ['inquiry' => $inquiry('RFQ26.0001')]],
            'inquiries.update' => ['method' => 'PATCH', 'allow' => ['customer'], 'expect' => null, 'params' => fn () => ['inquiry' => $inquiry('RFQ26.0001')]],
            'quotations.index' => ['method' => 'GET', 'allow' => ['customer'], 'expect' => 'Quotations/Index'],
            'quotations.show' => ['method' => 'GET', 'allow' => ['customer'], 'expect' => 'Quotations/Show', 'params' => fn () => ['quotation' => $quotation('Q26.0001')]],
            'quotations.print' => ['method' => 'GET', 'allow' => ['customer'], 'expect' => 'Quotations/Print', 'params' => fn () => ['quotation' => $quotation('Q26.0001')]],
            'quotations.status' => ['method' => 'POST', 'allow' => ['customer'], 'expect' => null, 'params' => fn () => ['quotation' => $quotation('Q26.0001')], 'payload' => ['status' => 'rejected', 'rejection_reason' => 'regression']],
            'purchase-orders.index' => ['method' => 'GET', 'allow' => ['customer'], 'expect' => 'PurchaseOrders/Index'],
            'customer.invoices.index' => ['method' => 'GET', 'allow' => ['customer'], 'expect' => 'Customer/Invoices/Index'],
            'customer.invoices.pay' => ['method' => 'POST', 'allow' => ['customer'], 'expect' => null, 'params' => fn () => ['invoice' => $invoice('Inv-26.11.0001')], 'payload' => ['payment_method_preference' => 'COD']],

            // DPB
            'dpb.inquiries.index' => ['method' => 'GET', 'allow' => self::DPB, 'expect' => 'DPB/Inquiries/Index'],
            'dpb.inquiries.show' => ['method' => 'GET', 'allow' => self::DPB, 'expect' => 'DPB/Inquiries/Show', 'params' => fn () => ['inquiry' => $inquiry('RFQ26.0001')]],
            'dpb.inquiries.feasibility' => ['method' => 'PATCH', 'allow' => ['staff_dpb'], 'expect' => null, 'params' => fn () => ['inquiry' => $inquiry('RFQ26.0001')], 'payload' => ['feasibility_status' => 'rejected', 'sifat_pesanan' => 'Normal']],
            'dpb.inquiries.destroy' => ['method' => 'DELETE', 'allow' => ['staff_dpb'], 'expect' => null, 'params' => fn () => ['inquiry' => $inquiry('RFQ26.0001')]],
            'dpb.quotations.index' => ['method' => 'GET', 'allow' => self::DPB, 'expect' => 'DPB/Quotations/Index'],
            'dpb.quotations.print' => ['method' => 'GET', 'allow' => self::DPB, 'expect' => 'Quotations/Print', 'params' => fn () => ['quotation' => $quotation('Q26.0001')]],
            'dpb.quotations.create' => ['method' => 'GET', 'allow' => ['staff_dpb'], 'expect' => 'DPB/Quotations/Create', 'params' => fn () => ['inquiry' => $inquiry('RFQ26.0004')]],
            'dpb.quotations.store' => ['method' => 'POST', 'allow' => ['staff_dpb'], 'expect' => null, 'params' => fn () => ['inquiry' => $inquiry('RFQ26.0004')]],
            'dpb.quotations.edit' => ['method' => 'GET', 'allow' => ['staff_dpb'], 'expect' => 'DPB/Quotations/Edit', 'params' => fn () => ['quotation' => $quotation('Q26.0001')]],
            'dpb.quotations.update' => ['method' => 'PATCH', 'allow' => ['staff_dpb'], 'expect' => null, 'params' => fn () => ['quotation' => $quotation('Q26.0001')]],
            'dpb.quotations.destroy' => ['method' => 'DELETE', 'allow' => ['staff_dpb'], 'expect' => null, 'params' => fn () => ['quotation' => $quotation('Q26.0001')]],
            'dpb.job-sheets.index' => ['method' => 'GET', 'allow' => self::DPB, 'expect' => 'DPB/JobSheets/Index'],
            'dpb.job-sheets.create' => ['method' => 'GET', 'allow' => ['staff_dpb'], 'expect' => 'DPB/JobSheets/Create', 'params' => fn () => ['purchase_order' => $po('PO/STM/2026/0107')]],
            'dpb.job-sheets.store' => ['method' => 'POST', 'allow' => ['staff_dpb'], 'expect' => null, 'params' => fn () => ['purchase_order' => $po('PO/STM/2026/0107')]],
            'dpb.job-sheets.edit' => ['method' => 'GET', 'allow' => ['staff_dpb'], 'expect' => 'DPB/JobSheets/Edit', 'params' => fn () => ['job_sheet' => $jobSheet('PO26.0.0008')]],
            'dpb.job-sheets.update' => ['method' => 'PATCH', 'allow' => ['staff_dpb'], 'expect' => null, 'params' => fn () => ['job_sheet' => $jobSheet('PO26.0.0008')]],
            'dpb.job-sheets.destroy' => ['method' => 'DELETE', 'allow' => ['staff_dpb'], 'expect' => null, 'params' => fn () => ['job_sheet' => $jobSheet('PO26.0.0008')]],

            // PPC
            'ppc.job-sheets.index' => ['method' => 'GET', 'allow' => self::PPC, 'expect' => 'PPC/JobSheets/Index'],
            'ppc.job-sheets.print' => ['method' => 'GET', 'allow' => self::PPC, 'expect' => 'PPC/JobSheets/Print', 'params' => fn () => ['job_sheet' => $jobSheet('PO26.0.0009')]],
            'ppc.job-sheets.status' => ['method' => 'PATCH', 'allow' => ['staff_ppc'], 'expect' => null, 'params' => fn () => ['job_sheet' => $jobSheet('PO26.0.0008')], 'payload' => ['status' => 'completed']],

            // Logistik
            'logistik.outbound-pos.index' => ['method' => 'GET', 'allow' => self::LOGISTIK, 'expect' => 'Logistik/OutboundPos/Index'],
            'logistik.outbound-pos.create' => ['method' => 'GET', 'allow' => ['staff_logistik'], 'expect' => 'Logistik/OutboundPos/Create', 'params' => fn () => ['job_sheet' => $jobSheet('PO26.0.0011')]],
            'logistik.outbound-pos.store' => ['method' => 'POST', 'allow' => ['staff_logistik'], 'expect' => null, 'params' => fn () => ['job_sheet' => $jobSheet('PO26.0.0011')]],
            'logistik.outbound-pos.edit' => ['method' => 'GET', 'allow' => ['staff_logistik'], 'expect' => 'Logistik/OutboundPos/Edit', 'params' => fn () => ['outbound_po' => $outbound('VPO26.0001')]],
            'logistik.outbound-pos.update' => ['method' => 'PATCH', 'allow' => ['staff_logistik'], 'expect' => null, 'params' => fn () => ['outbound_po' => $outbound('VPO26.0001')]],
            'logistik.outbound-pos.status' => ['method' => 'PATCH', 'allow' => ['staff_logistik'], 'expect' => null, 'params' => fn () => ['outbound_po' => $outbound('VPO26.0001')], 'payload' => ['status' => 'completed']],
            'logistik.delivery-orders.index' => ['method' => 'GET', 'allow' => self::LOGISTIK, 'expect' => 'Logistik/DeliveryOrders/Index'],
            'logistik.delivery-orders.create' => ['method' => 'GET', 'allow' => ['staff_logistik'], 'expect' => 'Logistik/DeliveryOrders/Create', 'params' => fn () => ['job_sheet' => $jobSheet('PO26.0.0010')]],
            'logistik.delivery-orders.store' => ['method' => 'POST', 'allow' => ['staff_logistik'], 'expect' => null, 'params' => fn () => ['job_sheet' => $jobSheet('PO26.0.0010')]],
            'logistik.delivery-orders.edit' => ['method' => 'GET', 'allow' => ['staff_logistik'], 'expect' => 'Logistik/DeliveryOrders/Edit', 'params' => fn () => ['delivery_order' => $do('DO26.0001')]],
            'logistik.delivery-orders.update' => ['method' => 'PATCH', 'allow' => ['staff_logistik'], 'expect' => null, 'params' => fn () => ['delivery_order' => $do('DO26.0001')]],

            // Finance
            'finance.invoices.index' => ['method' => 'GET', 'allow' => self::FINANCE, 'expect' => 'Finance/Invoices/Index'],
            'finance.invoices.create' => ['method' => 'GET', 'allow' => ['staff_finance'], 'expect' => 'Finance/Invoices/Create', 'params' => fn () => ['job_sheet' => $jobSheet('PO26.0.0013')]],
            'finance.invoices.store' => ['method' => 'POST', 'allow' => ['staff_finance'], 'expect' => null, 'params' => fn () => ['job_sheet' => $jobSheet('PO26.0.0013')]],
            'finance.receipts.index' => ['method' => 'GET', 'allow' => self::FINANCE, 'expect' => 'Finance/Receipts/Index'],
            'finance.receipts.create' => ['method' => 'GET', 'allow' => ['staff_finance'], 'expect' => 'Finance/Receipts/Create', 'params' => fn () => ['invoice' => $invoice('Inv-26.11.0002')]],
            'finance.receipts.store' => ['method' => 'POST', 'allow' => ['staff_finance'], 'expect' => null, 'params' => fn () => ['invoice' => $invoice('Inv-26.11.0002')]],
            'finance.receipts.approve-dp' => ['method' => 'POST', 'allow' => ['staff_finance'], 'expect' => null, 'params' => fn () => ['invoice' => $invoice('Inv-26.11.0001')]],
            'finance.receipts.reject' => ['method' => 'POST', 'allow' => ['staff_finance'], 'expect' => null, 'params' => fn () => ['invoice' => $invoice('Inv-26.11.0002')]],
            'finance.vendor-payments.index' => ['method' => 'GET', 'allow' => self::FINANCE, 'expect' => 'Finance/VendorPayments/Index'],
            'finance.vendor-payments.pay' => ['method' => 'PATCH', 'allow' => ['staff_finance'], 'expect' => null, 'params' => fn () => ['outbound_po' => $outbound('VPO26.0002')]],
        ];
    }

    public static function allows(array $entry, ?string $role): bool
    {
        return match (true) {
            $entry['allow'] === 'public' => true,
            $entry['allow'] === 'guest' => $role === null,
            $entry['allow'] === 'auth' => $role !== null,
            default => $role !== null && in_array($role, $entry['allow'], true),
        };
    }
}
