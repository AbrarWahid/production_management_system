<?php

use App\Models\DeliveryOrder;
use App\Models\Inquiry;
use App\Models\Invoice;
use App\Models\JobSheet;
use App\Models\OutboundPo;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../../../vendor/autoload.php';

$app = require __DIR__.'/../../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (DB::connection()->getDriverName() !== 'sqlite' || ! str_ends_with((string) DB::connection()->getConfig('database'), 'e2e.sqlite')) {
    fwrite(STDERR, "Fixture export hanya untuk database e2e.sqlite\n");
    exit(1);
}

$id = fn (string $model, string $column, string $value) => $model::where($column, $value)->value('id');

echo json_encode([
    'inquiry.pending' => $id(Inquiry::class, 'document_number', 'RFQ26.0001'),
    'inquiry.rejected' => $id(Inquiry::class, 'document_number', 'RFQ26.0003'),
    'inquiry.feasibleNoQuotation' => $id(Inquiry::class, 'document_number', 'RFQ26.0004'),
    // CP11I: feasibility locked (11H) — Inquiry with a pending quotation / with an approved quotation and PO.
    'inquiry.quotedPending' => Quotation::where('quotation_number', 'Q26.0001')->value('inquiry_id'),
    'inquiry.quotedApproved' => PurchaseOrder::where('po_number', 'PO/STM/2026/0107')->first()?->quotation?->inquiry_id,
    'quotation.pending' => $id(Quotation::class, 'quotation_number', 'Q26.0001'),
    'quotation.rejected' => $id(Quotation::class, 'quotation_number', 'Q26.0002'),
    'po.withoutJobSheet' => $id(PurchaseOrder::class, 'po_number', 'PO/STM/2026/0107'),
    'jobSheet.pending' => $id(JobSheet::class, 'job_sheet_number', 'PO26.0.0008'),
    'jobSheet.inProgress' => $id(JobSheet::class, 'job_sheet_number', 'PO26.0.0009'),
    'jobSheet.completedNoDo' => $id(JobSheet::class, 'job_sheet_number', 'PO26.0.0010'),
    'jobSheet.outhouseNoVendorPo' => $id(JobSheet::class, 'job_sheet_number', 'PO26.0.0011'),
    'jobSheet.deliveredNoInvoice' => $id(JobSheet::class, 'job_sheet_number', 'PO26.0.0013'),
    'jobSheet.outhouseInProgress' => $id(JobSheet::class, 'job_sheet_number', 'PO26.0.0012'),
    'outboundPo.pending' => $id(OutboundPo::class, 'po_number', 'VPO26.0001'),
    'deliveryOrder.editable' => $id(DeliveryOrder::class, 'do_number', 'DO26.0001'),
    'deliveryOrder.paidChain' => $id(DeliveryOrder::class, 'do_number', 'DO26.0004'),
    'invoice.pendingVerification' => $id(Invoice::class, 'invoice_number', 'Inv-26.11.0002'),
    'invoice.dpApprove' => $id(Invoice::class, 'invoice_number', 'Inv-26.11.0005'),
    'invoice.dpReject' => $id(Invoice::class, 'invoice_number', 'Inv-26.11.0006'),
    'other.inquiry' => $id(Inquiry::class, 'document_number', 'RFQ26.0017'),
    'other.quotation' => $id(Quotation::class, 'quotation_number', 'Q26.0004'),
    'other.invoice' => $id(Invoice::class, 'invoice_number', 'Inv-26.11.0004'),
    'invoice.unpaidDp' => $id(Invoice::class, 'invoice_number', 'Inv-26.11.0001'),
    'invoice.paid' => $id(Invoice::class, 'invoice_number', 'Inv-26.11.0003'),
    'receipt.paid' => Invoice::where('invoice_number', 'Inv-26.11.0003')->first()?->receipt?->id,
], JSON_PRETTY_PRINT);
