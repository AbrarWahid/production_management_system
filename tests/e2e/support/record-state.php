<?php

use App\Models\Inquiry;
use App\Models\JobSheet;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\Vendor;
use App\Models\VendorQuotation;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../../../vendor/autoload.php';

$app = require __DIR__.'/../../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (DB::connection()->getDriverName() !== 'sqlite' || ! str_ends_with((string) DB::connection()->getConfig('database'), 'e2e.sqlite')) {
    fwrite(STDERR, "Hanya untuk database e2e.sqlite\n");
    exit(1);
}

// Read-only snapshot of DPB records for mutation E2E assertions.
[$kind, $id] = [$argv[1] ?? '', is_numeric($argv[2] ?? null) ? (int) $argv[2] : 0];
$out = match ($kind) {
    'inquiry' => (fn ($i) => ['feasibility_status' => $i->feasibility_status, 'sifat_pesanan' => $i->sifat_pesanan, 'vendors' => Vendor::whereIn('id', VendorQuotation::where('inquiry_id', $i->id)->pluck('vendor_id'))->pluck('name')->all(), 'quotation' => $i->quotation?->only(['id', 'quotation_number', 'status', 'total_amount', 'products', 'rejection_reason']), 'purchase_order' => $i->quotation?->purchaseOrder?->only(['po_number', 'document_path'])])(Inquiry::findOrFail($id)),
    'purchase_order' => (fn ($po) => ['job_sheet' => $po->jobSheet?->only(['job_sheet_number', 'execution_type', 'status', 'pic', 'delivery_date', 'details'])])(PurchaseOrder::findOrFail($id)),
    'job_sheet' => (fn ($js) => ['status' => $js->status, 'execution_type' => $js->execution_type, 'outbound_po' => $js->outboundPo?->only(['po_number', 'status', 'amount', 'vendor_id', 'payment_status']), 'delivery_order' => $js->deliveryOrder?->only(['do_number', 'delivery_date', 'quantity', 'description', 'forwarding_instructions', 'status'])])(JobSheet::findOrFail($id)),
    'latest_inquiry' => Inquiry::whereHas('customer', fn ($q) => $q->where('email', 'customer@polman.com'))->latest('id')->first()?->only(['id', 'document_number', 'request_type', 'details', 'attachment_path', 'feasibility_status']),
    'inquiry_by_number' => Inquiry::where('document_number', $argv[2])->first()?->only(['id', 'request_type', 'details', 'attachment_path', 'feasibility_status']),
    'user' => (fn ($u) => ['name' => $u->name, 'email' => $u->email, 'password_is' => isset($argv[3]) ? Illuminate\Support\Facades\Hash::check($argv[3], $u->password) : null])(App\Models\User::where('email', $argv[2])->firstOrFail()),
    'counts' => collect(['users', 'inquiries', 'vendor_quotations', 'quotations', 'purchase_orders', 'job_sheets', 'outbound_pos', 'delivery_orders', 'invoices', 'receipts'])->mapWithKeys(fn ($t) => [$t => DB::table($t)->count()])->all(),
    'exists' => (fn () => ['inquiry' => Inquiry::where('document_number', $argv[2])->exists(), 'quotation' => Quotation::where('quotation_number', $argv[2])->exists()])(),
    default => throw new InvalidArgumentException($kind),
};
echo json_encode($out);
