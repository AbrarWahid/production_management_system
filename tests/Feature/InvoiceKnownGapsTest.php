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
 * KNOWN GAPS — remaining behaviour that needs a BUSINESS decision before it can change (not fixed in
 * Checkpoint 2B because the legacy workflow never enforced it). Fixed gaps moved to InvoiceSecurityTest.
 * Original audit notes: VULNERABLE current behaviour found in the R1 audit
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

    public function test_currently_an_invoice_can_be_issued_when_the_quotation_is_not_approved(): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0013');
        $jobSheet->purchaseOrder->quotation->update(['status' => 'pending_customer_approval']);

        $this->store($jobSheet, $this->payload($jobSheet))->assertSessionHas('status');

        $this->assertNotNull($jobSheet->fresh()->invoice);
    }

}
