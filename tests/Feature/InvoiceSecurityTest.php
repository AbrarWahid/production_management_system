<?php

namespace Tests\Feature;

use App\Models\Invoice;
use App\Models\Inquiry;
use App\Models\JobSheet;
use App\Models\Quotation;
use App\Models\Receipt;
use App\Models\User;
use App\Support\LegacyInvoiceCalculator;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 2B — security hardening that preserves the Finance Polman formula.
 * The server recomputes every derived amount with LegacyInvoiceCalculator (exact twin of the
 * browser) and rejects manipulated requests; receipts and DP verification follow the statuses
 * the existing UI already enforced.
 */
class InvoiceSecurityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(E2EBaselineSeeder::class);
    }

    private function user(string $email): User
    {
        return User::where('email', $email)->firstOrFail();
    }

    private function finance(): User
    {
        return $this->user('staff.finance@polman.com');
    }

    private function jobSheet(string $number): JobSheet
    {
        return JobSheet::where('job_sheet_number', $number)->firstOrFail();
    }

    private function invoice(string $number): Invoice
    {
        return Invoice::where('invoice_number', $number)->firstOrFail();
    }

    /** Payload exactly as the Finance form submits it (products from props, totals from the browser formula). */
    private function uiPayload(JobSheet $jobSheet, array $inputs = [], array $overrides = []): array
    {
        $products = $jobSheet->purchaseOrder->quotation->products;
        $in = array_merge(['down_payment' => 0, 'discount' => 0, 'shipping_cost' => 0], $inputs);
        $calc = LegacyInvoiceCalculator::calculate($products, $in['down_payment'], $in['discount'], $in['shipping_cost']);

        return array_merge([
            'address' => 'Jl. Uji No. 1', 'invoice_number' => 'Inv-UJI-0001', 'up' => null, 'date' => '2026-12-01', 'remarks' => null,
            'products' => $products, 'sub_total' => $calc['sub_total'], 'dpp' => (float) $calc['dpp'], 'tax_ppn' => (float) $calc['tax_ppn'], 'grand_total' => (float) $calc['grand_total'],
        ], $in, $overrides);
    }

    private function storeInvoice(JobSheet $jobSheet, array $payload)
    {
        return $this->actingAs($this->finance())->post(route('finance.invoices.store', $jobSheet), $payload);
    }

    // ── Calculation parity with the browser ────────────────────────────

    public static function jsFixtures(): array
    {
        $fixtures = json_decode(file_get_contents(__DIR__.'/../Fixtures/legacy-invoice-js.json'), true);

        return array_map(fn ($c) => [$c['input'], $c['expected']], $fixtures);
    }

    #[DataProvider('jsFixtures')]
    public function test_server_calculator_is_identical_to_the_legacy_browser_formula(array $input, array $expected): void
    {
        $calc = LegacyInvoiceCalculator::calculate($input['products'], $input['down_payment'], $input['discount'], $input['shipping_cost']);

        $this->assertSame([$expected['dpp_s'], $expected['tax_ppn_s'], $expected['grand_total_s']], [$calc['dpp'], $calc['tax_ppn'], $calc['grand_total']]);
        $this->assertSame((float) $expected['sub_total'], $calc['sub_total']);
    }

    #[DataProvider('validInputs')]
    public function test_valid_ui_submission_is_stored_with_identical_amounts(array $inputs): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0013');
        $payload = $this->uiPayload($jobSheet, $inputs);

        $this->storeInvoice($jobSheet, $payload)->assertSessionHasNoErrors()->assertSessionHas('status');

        $invoice = $jobSheet->fresh()->invoice;
        foreach (['sub_total', 'down_payment', 'discount', 'dpp', 'tax_ppn', 'shipping_cost', 'grand_total'] as $field) {
            $this->assertSame(LegacyInvoiceCalculator::toFixed2((float) $payload[$field]), LegacyInvoiceCalculator::toFixed2((float) $invoice->{$field}), $field);
        }
        $this->assertSame((float) $invoice->grand_total, (float) $invoice->amount);
        $this->assertSame($jobSheet->purchaseOrder->quotation->products, $invoice->products);
    }

    public static function validInputs(): array
    {
        return [
            'tanpa DP/diskon' => [[]],
            'DP 30% + diskon + ongkir' => [['down_payment' => 1875000, 'discount' => 100000, 'shipping_cost' => 150000]],
            'DP penuh' => [['down_payment' => 6250000]],
            'input string desimal' => [['down_payment' => '1875000.5', 'discount' => '0', 'shipping_cost' => '12345.67']],
        ];
    }

    // ── Request manipulation ───────────────────────────────────────────

    #[DataProvider('manipulations')]
    public function test_manipulated_amounts_are_rejected_and_nothing_is_written(array $overrides, string $errorKey): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0013');
        $addressBefore = $jobSheet->purchaseOrder->quotation->inquiry->customer->address;

        $this->storeInvoice($jobSheet, $this->uiPayload($jobSheet, [], $overrides))->assertSessionHasErrors($errorKey);

        $this->assertNull($jobSheet->fresh()->invoice);
        $this->assertSame($addressBefore, $jobSheet->purchaseOrder->quotation->inquiry->customer->fresh()->address, 'transaksi di-rollback');
    }

    public static function manipulations(): array
    {
        return [
            'grand total palsu' => [['grand_total' => 1], 'grand_total'],
            'sub total palsu' => [['sub_total' => 10], 'grand_total'],
            'DPP palsu' => [['dpp' => 5], 'grand_total'],
            'PPN palsu' => [['tax_ppn' => 2], 'grand_total'],
            'produk palsu' => [['products' => [['name' => 'Bukan dari quotation', 'quantity' => 1, 'unit_price' => 10, 'total_price' => 10]]], 'products'],
            'harga produk diubah' => [['products' => [['name' => 'Perlakuan Panas Hardening Pisau Potong', 'quantity' => 50, 'material' => 'S45C', 'unit_price' => 1, 'total_price' => 50]]], 'products'],
            'nilai melebihi kolom' => [['shipping_cost' => 99999999999999], 'shipping_cost'],
        ];
    }

    public function test_amount_and_totals_omitted_by_a_direct_request_are_computed_by_the_server(): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0013');
        $payload = $this->uiPayload($jobSheet, ['down_payment' => 1875000, 'discount' => 100000]);
        unset($payload['products'], $payload['sub_total'], $payload['dpp'], $payload['tax_ppn'], $payload['grand_total']);
        $payload['amount'] = 1;

        $this->storeInvoice($jobSheet, $payload)->assertSessionHasNoErrors();

        $invoice = $jobSheet->fresh()->invoice;
        $this->assertSame(['4956250.00', '4956250.00'], [$invoice->grand_total, LegacyInvoiceCalculator::toFixed2((float) $invoice->amount)]);
    }

    public function test_invoice_without_linked_quotation_is_rejected(): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0013');
        $payload = $this->uiPayload($jobSheet);
        $jobSheet->purchaseOrder->quotation->update(['products' => []]);

        $this->storeInvoice($jobSheet, $payload)->assertSessionHasErrors('products');
        $this->assertNull($jobSheet->fresh()->invoice);
    }

    #[DataProvider('unauthorised')]
    public function test_roles_without_permission_cannot_create_invoices_or_receipts(string $email): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0013');
        $invoice = $this->invoice('Inv-26.11.0002');

        $this->actingAs($this->user($email))->post(route('finance.invoices.store', $jobSheet), $this->uiPayload($jobSheet))->assertForbidden();
        $this->actingAs($this->user($email))->post(route('finance.receipts.store', $invoice), ['amount' => $invoice->grand_total])->assertForbidden();
        $this->actingAs($this->user($email))->post(route('finance.receipts.approve-dp', $invoice))->assertForbidden();

        $this->assertNull($jobSheet->fresh()->invoice);
        $this->assertNull($invoice->fresh()->receipt);
    }

    public static function unauthorised(): array
    {
        return ['ketua finance' => ['ketua.finance@polman.com'], 'customer pemilik' => ['customer@polman.com'], 'staff dpb' => ['staff.dpb@polman.com']];
    }

    // ── Duplicate invoices ─────────────────────────────────────────────

    public function test_second_and_retried_invoice_requests_never_create_a_duplicate(): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0013');
        $payload = $this->uiPayload($jobSheet);

        $this->storeInvoice($jobSheet, $payload)->assertSessionHas('status');
        $this->storeInvoice($jobSheet, $payload)->assertSessionHas('error', 'Invoice untuk Job Sheet ini sudah ada.');
        $this->storeInvoice($jobSheet, array_merge($payload, ['invoice_number' => 'Inv-UJI-0002']))->assertSessionHas('error');

        $this->assertSame(1, Invoice::where('job_sheet_id', $jobSheet->id)->count());
    }

    // ── Quotation integrity ────────────────────────────────────────────

    public function test_quotation_line_total_must_equal_quantity_times_unit_price(): void
    {
        $inquiry = Inquiry::where('document_number', 'RFQ26.0004')->firstOrFail();
        $line = ['name' => 'Poros', 'quantity' => 12, 'material' => null, 'unit_price' => 185000];
        $staff = $this->user('staff.dpb@polman.com');

        $this->actingAs($staff)->post(route('dpb.quotations.store', $inquiry), ['quotation_number' => 'Q-UJI-1', 'products' => [$line + ['total_price' => 1]]])
            ->assertSessionHasErrors('products.0.total_price');
        $this->assertNull($inquiry->fresh()->quotation);

        $this->actingAs($staff)->post(route('dpb.quotations.store', $inquiry), ['quotation_number' => 'Q-UJI-1', 'products' => [$line + ['total_price' => 2220000], ['name' => 'Jasa', 'quantity' => '2', 'unit_price' => '1250000.5', 'total_price' => 2500001]]])
            ->assertSessionHasNoErrors();
        $this->assertSame('4720001.00', $inquiry->fresh()->quotation->total_amount);
    }

    public function test_quotation_update_rejects_manipulated_line_total_and_keeps_existing_data(): void
    {
        $quotation = Quotation::where('quotation_number', 'Q26.0001')->firstOrFail();
        $before = $quotation->only(['products', 'total_amount']);

        $this->actingAs($this->user('staff.dpb@polman.com'))->patch(route('dpb.quotations.update', $quotation), [
            'quotation_number' => 'Q26.0001', 'products' => [['name' => 'Housing', 'quantity' => 40, 'unit_price' => 185000, 'total_price' => 1]],
        ])->assertSessionHasErrors('products.0.total_price');

        $this->assertSame($before, $quotation->fresh()->only(['products', 'total_amount']));
    }

    // ── Receipt integrity ──────────────────────────────────────────────

    private function issueReceipt(Invoice $invoice, mixed $amount, ?string $paymentFor = null, ?string $amountText = null)
    {
        $amountText ??= \App\Support\LegacyTerbilang::text((float) $invoice->grand_total) ?? 'Uji';
        if ($paymentFor === null) {
            $page = $this->actingAs($this->finance())->get(route('finance.receipts.create', $invoice));
            $paymentFor = $page->isRedirect() ? 'Pelunasan' : ($page->viewData('page')['props']['initialPaymentFor'] ?? '');
        }

        return $this->actingAs($this->finance())->post(route('finance.receipts.store', $invoice), [
            'received_from' => 'PT Uji', 'amount_text' => $amountText, 'payment_for' => $paymentFor, 'payment_method' => 'Transfer', 'amount' => $amount,
        ]);
    }

    public function test_receipt_payment_for_must_match_the_server_generated_text(): void
    {
        $invoice = $this->invoice('Inv-26.11.0002');

        $this->issueReceipt($invoice, $invoice->grand_total, "Pelunasan 1%\n999 pcs")->assertSessionHasErrors('payment_for');
        $this->assertNull($invoice->fresh()->receipt);
        $this->assertSame('pending_verification', $invoice->fresh()->status);
    }

    public function test_receipt_amount_must_equal_invoice_grand_total(): void
    {
        $invoice = $this->invoice('Inv-26.11.0002'); // pending_verification

        $this->issueReceipt($invoice, 1)->assertSessionHasErrors('amount');
        $this->assertNull($invoice->fresh()->receipt);
        $this->assertSame('pending_verification', $invoice->fresh()->status);

        $this->issueReceipt($invoice, $invoice->grand_total)->assertSessionHas('status');
        $this->assertSame((float) $invoice->grand_total, (float) $invoice->fresh()->receipt->amount);
        $this->assertSame('paid', $invoice->fresh()->status);
    }

    #[DataProvider('statusesWithoutVerifiedSettlement')]
    public function test_receipt_requires_a_settlement_awaiting_verification(string $number): void
    {
        $invoice = $this->invoice($number);
        $status = $invoice->status;

        $this->issueReceipt($invoice, $invoice->grand_total)->assertSessionHas('error');

        $this->assertNull($invoice->fresh()->receipt);
        $this->assertSame($status, $invoice->fresh()->status);
    }

    public static function statusesWithoutVerifiedSettlement(): array
    {
        return ['unpaid (DP belum dibayar)' => ['Inv-26.11.0001']];
    }

    public function test_second_and_retried_receipts_are_rejected_without_changes(): void
    {
        $invoice = $this->invoice('Inv-26.11.0002');

        $this->issueReceipt($invoice, $invoice->grand_total)->assertSessionHas('status');
        $this->issueReceipt($invoice, $invoice->grand_total)->assertSessionHas('error', 'Kuitansi untuk Invoice ini sudah ada.');

        $this->assertSame(1, Receipt::where('invoice_id', $invoice->id)->count());
    }

    // ── DP verification ────────────────────────────────────────────────

    public function test_dp_can_only_be_approved_while_awaiting_verification_and_only_once(): void
    {
        $invoice = $this->invoice('Inv-26.11.0001'); // unpaid

        $this->actingAs($this->finance())->post(route('finance.receipts.approve-dp', $invoice))->assertSessionHas('error');
        $this->assertSame('unpaid', $invoice->fresh()->status);

        $invoice->update(['status' => 'pending_dp_verification', 'payment_method_preference' => 'COD']); // COD: no proof file in the existing flow
        $this->actingAs($this->finance())->post(route('finance.receipts.approve-dp', $invoice))->assertSessionHas('status');
        $this->assertSame('dp_paid', $invoice->fresh()->status);

        $this->actingAs($this->finance())->post(route('finance.receipts.approve-dp', $invoice))->assertSessionHas('error');
        $this->assertSame('dp_paid', $invoice->fresh()->status);
    }

    public function test_payment_rejection_only_applies_to_payments_awaiting_verification(): void
    {
        $unpaid = $this->invoice('Inv-26.11.0001');
        $this->actingAs($this->finance())->post(route('finance.receipts.reject', $unpaid))->assertSessionHas('error');
        $this->assertSame('unpaid', $unpaid->fresh()->status);

        $pending = $this->invoice('Inv-26.11.0002');
        $this->actingAs($this->finance())->post(route('finance.receipts.reject', $pending))->assertSessionHas('status');
        $this->assertSame('payment_failed', $pending->fresh()->status);

        $paid = $this->invoice('Inv-26.11.0003');
        $this->actingAs($this->finance())->post(route('finance.receipts.reject', $paid))->assertSessionHas('error');
        $this->assertSame('paid', $paid->fresh()->status);
    }

    // ── Checkpoint 2D: nominal validation & invoice prerequisites (formerly known gaps) ──

    #[DataProvider('invalidAmounts')]
    public function test_negative_or_excessive_amounts_are_rejected_without_writing(array $inputs, string $errorKey): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0013');

        $this->storeInvoice($jobSheet, $this->uiPayload($jobSheet, $inputs))->assertSessionHasErrors($errorKey);

        $this->assertNull($jobSheet->fresh()->invoice);
    }

    public static function invalidAmounts(): array
    {
        return [
            'DP negatif' => [['down_payment' => -1], 'down_payment'],
            'diskon negatif' => [['discount' => -100000], 'discount'],
            'ongkir negatif' => [['shipping_cost' => -5], 'shipping_cost'],
            'DP melebihi Sub Total' => [['down_payment' => 6250000.01], 'down_payment'],
            'bukan angka' => [['discount' => 'abc'], 'discount'],
            'INF' => [['shipping_cost' => 'INF'], 'shipping_cost'],
        ];
    }

    public function test_invoice_requires_a_delivery_order(): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0008'); // pending, no Surat Jalan
        $this->assertNull($jobSheet->deliveryOrder);

        $this->storeInvoice($jobSheet, $this->uiPayload($jobSheet))->assertSessionHasErrors('products');

        $this->assertNull($jobSheet->fresh()->invoice);
    }

    public function test_invoice_requires_an_approved_quotation(): void
    {
        $jobSheet = $this->jobSheet('PO26.0.0013');
        $payload = $this->uiPayload($jobSheet);
        $jobSheet->purchaseOrder->quotation->update(['status' => 'pending_customer_approval']);

        $this->storeInvoice($jobSheet, $payload)->assertSessionHasErrors('products');

        $this->assertNull($jobSheet->fresh()->invoice);
    }

    // ── Checkpoint 2D: amount_text (terbilang) ──

    public static function terbilangFixtures(): array
    {
        $rows = json_decode(file_get_contents(__DIR__.'/../Fixtures/legacy-terbilang-js.json'), true);

        return array_combine(array_map(fn ($r) => (string) $r['value'], $rows), array_map(fn ($r) => [$r], $rows));
    }

    #[DataProvider('terbilangFixtures')]
    public function test_server_terbilang_is_identical_to_the_legacy_browser_text(array $row): void
    {
        $server = \App\Support\LegacyTerbilang::text((float) $row['value']);
        $derivable = isset($row['text']) && $row['value'] >= 1 && $row['value'] < 1e15 && floor($row['value']) == $row['value'];

        $derivable ? $this->assertSame($row['text'], $server) : $this->assertNull($server, 'format lama tidak valid (desimal/nol/≥10^15) tidak ditiru');
    }

    public function test_receipt_amount_text_must_match_the_server_terbilang(): void
    {
        $invoice = $this->invoice('Inv-26.11.0002');

        $this->issueReceipt($invoice, $invoice->grand_total, null, 'Satu Rupiah')->assertSessionHasErrors('amount_text');
        $this->assertNull($invoice->fresh()->receipt);
        $this->assertSame('pending_verification', $invoice->fresh()->status);

        $this->issueReceipt($invoice, $invoice->grand_total)->assertSessionHasNoErrors();
        $this->assertSame(\App\Support\LegacyTerbilang::text((float) $invoice->grand_total), $invoice->fresh()->receipt->amount_text);
    }
}
