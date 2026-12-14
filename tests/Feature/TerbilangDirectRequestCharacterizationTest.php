<?php

namespace Tests\Feature;

use App\Models\Invoice;
use App\Models\Receipt;
use App\Models\User;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 6B/6C — what a DIRECT request can store as `amount_text`. Kept separate on purpose:
 *  - CP6C requirements (the former CP6B known gap is now a rejection test);
 *  - legacy behaviour that is correct and must survive 6C.
 * Expectation changes are listed in docs/redesign/phase-9-checkpoint-6c-terbilang-implementation.md.
 */
class TerbilangDirectRequestCharacterizationTest extends TestCase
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

    private function attempt(float $grandTotal, string $amountText)
    {
        $invoice = Invoice::where('invoice_number', 'Inv-26.11.0002')->firstOrFail(); // pending_verification
        $invoice->update(['grand_total' => $grandTotal, 'amount' => $grandTotal]);
        $paymentFor = $this->actingAs($this->finance())->get(route('finance.receipts.create', $invoice))->viewData('page')['props']['initialPaymentFor'];

        $response = $this->actingAs($this->finance())->post(route('finance.receipts.store', $invoice), [
            'received_from' => 'PT Uji', 'amount_text' => $amountText, 'payment_for' => $paymentFor, 'payment_method' => 'Transfer', 'amount' => $grandTotal,
        ]);

        return [$response, $invoice->fresh()];
    }

    public static function unsupportedAmountsWithForgedText(): array
    {
        $rows = [];
        foreach (['Rp0' => 0, 'Rp0,50' => 0.5, 'Rp1,50' => 1.5, 'Rp12,34' => 12.34, 'Rp4.110,89' => 4110.89] as $label => $amount) {
            foreach (['Undefined' => 'Undefined', 'NaN' => 'NaN', 'teks arbitrer' => 'Seratus Miliar Rupiah', 'legacy Undefined' => 'Empat Ribu Seratus Undefined Rupiah'] as $kind => $text) {
                $rows["$label · $kind"] = [$amount, $text];
            }
        }

        return $rows;
    }

    /**
     * CP6C requirement (replaces the CP6B known gap "currently_any_non_empty_text_is_stored…", which
     * asserted that such text was accepted): amounts LegacyTerbilang cannot express are held back.
     */
    #[DataProvider('unsupportedAmountsWithForgedText')]
    public function test_forged_text_for_amounts_legacy_terbilang_cannot_express_is_rejected_without_writing(float $amount, string $text): void
    {
        [$response, $invoice] = $this->attempt($amount, $text);

        $response->assertSessionHasErrors(['amount_text' => \App\Http\Controllers\FinanceReceiptController::TERBILANG_UNAVAILABLE_MESSAGE]);
        $this->assertNull($invoice->receipt);
        $this->assertSame('pending_verification', $invoice->status);
    }

    #[DataProvider('emptyTextCases')]
    public function test_empty_text_is_rejected_without_partial_data(float $amount): void
    {
        [$response, $invoice] = $this->attempt($amount, '');

        $response->assertSessionHasErrors('amount_text');
        $this->assertNull($invoice->receipt);
        $this->assertSame('pending_verification', $invoice->status);
    }

    public static function emptyTextCases(): array
    {
        return ['Rp0' => [0], 'Rp0,50' => [0.5], 'Rp4.956.250' => [4956250]];
    }

    #[DataProvider('integerForgeries')]
    public function test_forged_text_for_integer_amounts_is_already_rejected(string $text): void
    {
        [$response, $invoice] = $this->attempt(4956250, $text);

        $response->assertSessionHasErrors('amount_text');
        $this->assertNull($invoice->receipt);
    }

    public static function integerForgeries(): array
    {
        return ['Undefined' => ['Undefined'], 'NaN' => ['NaN'], 'arbitrer' => ['Seratus Miliar Rupiah'], 'spasi dirapikan' => ['Empat Juta Sembilan Ratus Lima Puluh Enam Ribu Dua Ratus Lima Puluh  Rupiah']];
    }

    public function test_historical_receipt_text_is_served_to_print_verbatim(): void
    {
        $receipt = Receipt::whereHas('invoice', fn ($q) => $q->where('invoice_number', 'Inv-26.11.0003'))->firstOrFail();
        $stored = $receipt->amount_text;

        $this->actingAs($this->finance())->get(route('receipts.print', $receipt))
            ->assertInertia(fn ($page) => $page->component('Finance/Receipts/Print')->where('receipt.amount_text', $stored));

        $this->assertSame('Lima juta delapan ratus delapan puluh tiga ribu rupiah', $stored, 'teks historis (huruf kecil) tidak diubah');
    }
}
