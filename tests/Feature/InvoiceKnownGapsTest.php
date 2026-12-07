<?php

namespace Tests\Feature;

use App\Models\Invoice;
use App\Models\JobSheet;
use App\Models\User;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Group;
use Tests\TestCase;

/**
 * KNOWN GAPS — these tests document VULNERABLE current behaviour found in the R1 audit
 * (docs/redesign/finance-polman-billing-specification.md). They are NOT requirements: each one
 * must be inverted into a rejection test when the approved specification is implemented.
 * Run separately with `php artisan test --group=known-gap`.
 */
#[Group('known-gap')]
class InvoiceKnownGapsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(E2EBaselineSeeder::class);
    }

    private function finance(): User
    {
        return User::where('email', 'staff.finance@polman.com')->firstOrFail();
    }

    private function jobSheet(string $number): JobSheet
    {
        return JobSheet::where('job_sheet_number', $number)->firstOrFail();
    }

    /** Mirror of the browser useEffect (values the UI posts today). */
    public static function legacy(float $subTotal, float $dp, float $discount, float $shipping): array
    {
        $dpp = max(($subTotal - $dp) * (11 / 12), 0);
        $ppn = $dpp * 0.12;

        return ['sub_total' => $subTotal, 'dpp' => round($dpp, 2), 'tax_ppn' => round($ppn, 2), 'grand_total' => round($subTotal - $dp + $discount + $ppn + $shipping, 2)];
    }

    private function payload(JobSheet $jobSheet, array $overrides = []): array
    {
        $products = $jobSheet->purchaseOrder->quotation->products;
        $subTotal = (float) collect($products)->sum('total_price');
        $base = ['address' => 'Jl. Uji No. 1', 'invoice_number' => 'Inv-UJI-0001', 'up' => null, 'date' => '2026-12-01', 'products' => $products,
            'down_payment' => 0, 'discount' => 0, 'shipping_cost' => 0, 'remarks' => null];
        $merged = array_merge($base, $overrides);
        $calc = self::legacy($overrides['sub_total'] ?? $subTotal, (float) $merged['down_payment'], (float) $merged['discount'], (float) $merged['shipping_cost']);

        return array_merge($base, $calc, $overrides);
    }

    private function store(JobSheet $jobSheet, array $payload)
    {
        return $this->actingAs($this->finance())->post(route('finance.invoices.store', $jobSheet), $payload);
    }


    public function test_currently_a_positive_discount_increases_the_grand_total(): void
    {
        $without = self::legacy(6250000, 1875000, 0, 0)['grand_total'];
        $with = self::legacy(6250000, 1875000, 100000, 0)['grand_total'];

        $this->assertSame(4856250.0, $without);
        $this->assertSame(4956250.0, $with, 'diskon 100.000 MENAMBAH total (perilaku lama)');
    }

    public function test_currently_a_manipulated_grand_total_is_stored_as_sent(): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0013');
        $this->store($jobSheet, $this->payload($jobSheet, ['grand_total' => 1]))->assertSessionHas('status');

        $this->assertSame('1.00', $jobSheet->fresh()->invoice->grand_total);
        $this->assertEqualsWithDelta(1.0, (float) $jobSheet->fresh()->invoice->amount, 0.001, 'amount (tanpa cast decimal) ikut dimanipulasi');
    }

    public function test_currently_manipulated_dpp_ppn_and_sub_total_are_stored_as_sent(): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0013');
        $this->store($jobSheet, $this->payload($jobSheet, ['sub_total' => 10, 'dpp' => 5, 'tax_ppn' => 2, 'products' => [['name' => 'Bukan dari quotation', 'quantity' => 1, 'unit_price' => 10, 'total_price' => 10]]]))
            ->assertSessionHas('status');

        $invoice = $jobSheet->fresh()->invoice;
        $this->assertSame(['10.00', '5.00', '2.00'], [$invoice->sub_total, $invoice->dpp, $invoice->tax_ppn]);
        $this->assertSame('Bukan dari quotation', $invoice->products[0]['name']);
    }

    public function test_currently_negative_and_excessive_amounts_are_accepted(): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0013');
        $this->store($jobSheet, $this->payload($jobSheet, ['discount' => -100000, 'down_payment' => 9000000, 'shipping_cost' => -5]))
            ->assertSessionHasNoErrors();

        $invoice = $jobSheet->fresh()->invoice;
        $this->assertSame(['-100000.00', '9000000.00', '-5.00'], [$invoice->discount, $invoice->down_payment, $invoice->shipping_cost]);
    }

    public function test_currently_an_invoice_can_be_issued_for_a_job_sheet_without_delivery_order(): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0008'); // pending, no Surat Jalan
        $this->assertNull($jobSheet->deliveryOrder);

        $this->store($jobSheet, $this->payload($jobSheet))->assertSessionHas('status');

        $this->assertNotNull($jobSheet->fresh()->invoice);
    }

    public function test_currently_receipt_amount_is_taken_from_the_request(): void
    {
        $invoice = Invoice::where('invoice_number', 'Inv-26.11.0002')->firstOrFail(); // pending_verification

        $this->actingAs($this->finance())->post(route('finance.receipts.store', $invoice), [
            'received_from' => 'Uji', 'amount_text' => 'Satu rupiah', 'payment_for' => 'Pelunasan', 'payment_method' => 'Transfer', 'amount' => 1,
        ])->assertSessionHasNoErrors();

        $this->assertEqualsWithDelta(1.0, (float) $invoice->fresh()->receipt->amount, 0.001);
        $this->assertGreaterThan(1.0, (float) $invoice->fresh()->grand_total);
    }

    public function test_currently_an_invoice_can_be_issued_when_the_quotation_is_not_approved(): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0013');
        $jobSheet->purchaseOrder->quotation->update(['status' => 'pending_customer_approval']);

        $this->store($jobSheet, $this->payload($jobSheet))->assertSessionHas('status');

        $this->assertNotNull($jobSheet->fresh()->invoice);
    }

    public function test_currently_a_receipt_can_be_issued_for_an_unpaid_invoice_and_marks_it_paid(): void
    {
        $invoice = Invoice::where('invoice_number', 'Inv-26.11.0001')->firstOrFail(); // unpaid, DP belum dibayar
        $this->assertSame('unpaid', $invoice->status);

        $this->actingAs($this->finance())->post(route('finance.receipts.store', $invoice), [
            'received_from' => 'Uji', 'amount_text' => 'Uji', 'payment_for' => 'Pelunasan', 'payment_method' => 'Transfer', 'amount' => $invoice->grand_total,
        ])->assertSessionHasNoErrors();

        $this->assertSame('paid', $invoice->fresh()->status);
    }

    public function test_currently_dp_can_be_approved_from_a_status_without_dp_proof(): void
    {
        $invoice = Invoice::where('invoice_number', 'Inv-26.11.0001')->firstOrFail(); // unpaid, tanpa bukti DP
        $this->assertNull($invoice->dp_proof_path);

        $this->actingAs($this->finance())->post(route('finance.receipts.approve-dp', $invoice))->assertRedirect();

        $this->assertSame('dp_paid', $invoice->fresh()->status);
    }
}
