<?php

namespace Tests\Feature;

use App\Models\Invoice;
use App\Models\JobSheet;
use App\Models\User;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 2B — the legacy invoice formula is the CONFIRMED Finance Polman rule
 * (DPP = max((SubTotal − DP) × 11/12, 0); PPN = 12% × DPP; GrandTotal = SubTotal − DP + Diskon + PPN + Ongkir).
 * These tests lock its results. Security gaps live in InvoiceKnownGapsTest
 * (group "known-gap") and are not requirements.
 *
 * Legacy browser formula (Finance/Invoices/Create.jsx):
 *   DPP = max((SubTotal − DP) × 11/12, 0); PPN = DPP × 12%; GrandTotal = SubTotal − DP + Discount + PPN + Shipping
 */
class InvoiceCalculationBaselineTest extends TestCase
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

    #[DataProvider('legacyCases')]
    public function test_values_computed_by_the_ui_are_stored_unchanged(float $dp, float $discount, float $shipping): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0013');
        $payload = $this->payload($jobSheet, ['down_payment' => $dp, 'discount' => $discount, 'shipping_cost' => $shipping]);

        $this->store($jobSheet, $payload)->assertRedirect(route('finance.invoices.index'))->assertSessionHas('status');

        $invoice = $jobSheet->fresh()->invoice;
        foreach (['sub_total', 'down_payment', 'discount', 'dpp', 'tax_ppn', 'shipping_cost', 'grand_total'] as $field) {
            $this->assertEqualsWithDelta((float) $payload[$field], (float) $invoice->{$field}, 0.001, $field);
        }
        $this->assertEqualsWithDelta((float) $payload['grand_total'], (float) $invoice->amount, 0.001, 'amount mengikuti grand_total');
        $this->assertSame('unpaid', $invoice->status);
    }

    public static function legacyCases(): array
    {
        // PO26.0.0013 sub total = 50 × 125.000 = 6.250.000
        return [
            'tanpa diskon, DP 0' => [0, 0, 0],
            'diskon nol eksplisit' => [0, 0.0, 0],
            'DP sebagian 30%' => [1875000, 0, 0],
            'DP penuh' => [6250000, 0, 0],
            'ongkos kirim' => [0, 0, 150000],
        ];
    }

    public function test_full_down_payment_leaves_only_discount_and_shipping(): void
    {
        $this->assertSame(['sub_total' => 6250000.0, 'dpp' => 0.0, 'tax_ppn' => 0.0, 'grand_total' => 150000.0], self::legacy(6250000, 6250000, 0, 150000));
    }

    public function test_decimal_prices_and_rounding_follow_the_browser_exactly(): void
    {
        // 3 × 1.234,50 = 3.703,50 → JS toFixed(2) on the binary doubles gives PPN 407,38 (not 407,39).
        $calc = \App\Support\LegacyInvoiceCalculator::calculate([['total_price' => 3703.5]], 0, 0, 0);
        $this->assertSame(['3394.88', '407.38', '4110.89'], [$calc['dpp'], $calc['tax_ppn'], $calc['grand_total']]);
    }

    public function test_duplicate_request_creates_only_one_invoice(): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0013');
        $payload = $this->payload($jobSheet);

        $this->store($jobSheet, $payload)->assertSessionHas('status');
        $this->store($jobSheet, array_merge($payload, ['invoice_number' => 'Inv-UJI-0002']))->assertSessionHas('error', 'Invoice untuk Job Sheet ini sudah ada.');

        $this->assertSame(1, Invoice::where('job_sheet_id', $jobSheet->id)->count());
    }

    public function test_job_sheet_whose_invoice_already_has_a_receipt_is_untouched(): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0016');
        $invoice = $jobSheet->invoice;
        $this->assertNotNull($invoice->receipt);
        $before = $invoice->only(['grand_total', 'discount', 'status', 'amount']);

        $this->store($jobSheet, $this->payload($jobSheet, ['discount' => 999999, 'grand_total' => 1]))->assertSessionHas('error', 'Invoice untuk Job Sheet ini sudah ada.');

        $this->assertSame($before, $invoice->fresh()->only(['grand_total', 'discount', 'status', 'amount']));
    }

    public function test_second_receipt_for_the_same_invoice_is_rejected(): void
    {
        $invoice = Invoice::where('invoice_number', 'Inv-26.11.0003')->firstOrFail(); // paid, has receipt
        $before = $invoice->receipt->only(['id', 'amount']);

        $this->actingAs($this->finance())->post(route('finance.receipts.store', $invoice), [
            'received_from' => 'Uji', 'amount_text' => 'Uji', 'payment_for' => 'Uji', 'payment_method' => 'Transfer', 'amount' => 1,
        ])->assertSessionHas('error', 'Kuitansi untuk Invoice ini sudah ada.');

        $this->assertSame(1, \App\Models\Receipt::where('invoice_id', $invoice->id)->count());
        $this->assertSame($before, $invoice->fresh()->receipt->only(['id', 'amount']));
    }

    public function test_positive_discount_is_added_to_grand_total_per_finance_polman_rule(): void
    {
        // Confirmed business rule (Checkpoint 2B): GrandTotal = SubTotal − DP + Diskon + PPN + Ongkir.
        $without = \App\Support\LegacyInvoiceCalculator::calculate([['total_price' => 6250000]], 1875000, 0, 0);
        $with = \App\Support\LegacyInvoiceCalculator::calculate([['total_price' => 6250000]], 1875000, 100000, 0);
        $this->assertSame(['4856250.00', '4956250.00'], [$without['grand_total'], $with['grand_total']]);
    }
}
