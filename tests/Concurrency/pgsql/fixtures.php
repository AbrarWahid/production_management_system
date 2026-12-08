<?php

/* Shared fixture for the PostgreSQL harness (isolated production_management_test only; see bootstrap.php). */

use App\Models\DeliveryOrder;
use App\Models\Inquiry;
use App\Models\Invoice;
use App\Models\JobSheet;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\User;
use Illuminate\Support\Facades\DB;

function fixture(bool $withInvoice): array
{
    DB::statement('TRUNCATE receipts, invoices, delivery_orders, outbound_pos, job_sheets, purchase_orders, quotations, vendor_quotations, inquiries, users RESTART IDENTITY CASCADE');
    $customer = User::create(['name' => 'Customer CC', 'email' => 'cc@polman.test', 'password' => bcrypt('x'), 'role' => User::ROLE_CUSTOMER]);
    $inquiry = Inquiry::create(['customer_id' => $customer->id, 'document_number' => 'RFQ-CC-1', 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji', 'details' => [], 'feasibility_status' => 'feasible_inhouse']);
    $products = [['name' => 'Poros', 'quantity' => 1, 'material' => 'S45C', 'unit_price' => 1000000, 'total_price' => 1000000]];
    $quotation = Quotation::create(['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-CC-1', 'products' => $products, 'total_amount' => 1000000, 'status' => 'approved']);
    $po = PurchaseOrder::create(['quotation_id' => $quotation->id, 'po_number' => 'PO-CC-1', 'issued_date' => '2026-12-01']);
    $jobSheet = JobSheet::create(['po_id' => $po->id, 'job_sheet_number' => 'JS-CC-1', 'execution_type' => 'inhouse', 'status' => 'completed', 'delivery_date' => '2026-12-05']);
    DeliveryOrder::create(['job_sheet_id' => $jobSheet->id, 'do_number' => 'DO-CC-1', 'delivery_date' => '2026-12-06', 'status' => 'delivered', 'quantity' => '1 lot', 'description' => 'Uji']);
    $invoice = $withInvoice ? Invoice::create(['job_sheet_id' => $jobSheet->id, 'invoice_number' => 'Inv-CC-BASE', 'date' => '2026-12-07', 'products' => $products,
        'sub_total' => 1000000, 'down_payment' => 0, 'discount' => 0, 'dpp' => '916666.67', 'tax_ppn' => '110000.00', 'shipping_cost' => 0, 'grand_total' => '1110000.00', 'amount' => '1110000.00', 'status' => 'pending_verification']) : null;

    return [$jobSheet->id, $invoice?->id];
}
