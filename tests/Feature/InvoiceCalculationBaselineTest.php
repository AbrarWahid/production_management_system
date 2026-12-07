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
 * Phase 9 · Checkpoint 2 (audit) — CHARACTERISATION of the current invoice behaviour, before any
 * formula change. Tests named "currently_*" document gaps (client-supplied totals, no bounds) and
 * are expected to be rewritten when the approved R1 formula is implemented.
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

    public function test_currently_a_positive_discount_increases_the_grand_total(): void
    {
        $without = self::legacy(6250000, 1875000, 0, 0)['grand_total'];
        $with = self::legacy(6250000, 1875000, 100000, 0)['grand_total'];

        $this->assertSame(4856250.0, $without);
        $this->assertSame(4956250.0, $with, 'diskon 100.000 MENAMBAH total (perilaku lama)');
    }

    public function test_full_down_payment_leaves_only_discount_and_shipping(): void
    {
        $this->assertSame(['sub_total' => 6250000.0, 'dpp' => 0.0, 'tax_ppn' => 0.0, 'grand_total' => 150000.0], self::legacy(6250000, 6250000, 0, 150000));
    }

    public function test_decimal_prices_and_rounding_boundaries_follow_float_rounding(): void
    {
        // 3 × 1.234,50 = 3.703,50 → DPP 3.394,875 (boundary) → PPN 407,385
        $calc = self::legacy(3703.50, 0, 0, 0);
        $this->assertSame(3394.88, $calc['dpp']);
        $this->assertSame(407.39, $calc['tax_ppn']);
        $this->assertSame(4110.89, $calc['grand_total']);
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

    public function test_currently_receipt_amount_is_taken_from_the_request(): void
    {
        $invoice = Invoice::where('invoice_number', 'Inv-26.11.0002')->firstOrFail(); // pending_verification

        $this->actingAs($this->finance())->post(route('finance.receipts.store', $invoice), [
            'received_from' => 'Uji', 'amount_text' => 'Satu rupiah', 'payment_for' => 'Pelunasan', 'payment_method' => 'Transfer', 'amount' => 1,
        ])->assertSessionHasNoErrors();

        $this->assertEqualsWithDelta(1.0, (float) $invoice->fresh()->receipt->amount, 0.001);
        $this->assertGreaterThan(1.0, (float) $invoice->fresh()->grand_total);
    }
}
