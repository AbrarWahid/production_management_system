<?php

namespace Tests\Feature;

use App\Models\Invoice;
use App\Models\User;
use App\Support\LegacyTerbilang;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Group;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 6A (AUDIT-ONLY) — characterises the CURRENT terbilang behaviour while the
 * official Finance Polman format is undecided. Nothing here is a requirement: the "currently_*"
 * tests document legacy behaviour that may change once Finance decides (Checkpoint 6B).
 * Input matrix: tests/Fixtures/terbilang-legacy-matrix-js.json (node tests/Characterization/terbilang-matrix.mjs).
 */
class TerbilangCharacterizationTest extends TestCase
{
    use RefreshDatabase;

    public static function matrix(): array
    {
        $rows = json_decode(file_get_contents(__DIR__.'/../Fixtures/terbilang-legacy-matrix-js.json'), true);

        return array_combine(array_map(fn ($r) => var_export($r['input'], true), $rows), array_map(fn ($r) => [$r], $rows));
    }

    #[Group('known-gap')]
    #[DataProvider('matrix')]
    public function test_currently_php_matches_the_receipt_js_where_defined_and_defers_otherwise(array $row): void
    {
        $input = $row['input'];
        $number = is_numeric($input) ? (float) $input : ($input === 'Infinity' ? INF : NAN);
        $php = LegacyTerbilang::text($number);

        if ($php === null) {
            // Non-integer, < 1, ≥ 10^15, negative or invalid: PHP does not imitate the broken legacy output.
            $this->assertTrue(! is_finite($number) || $number < 1 || $number >= 1e15 || floor($number) !== $number);
        } else {
            $this->assertSame($row['receipt']['text'] ?? null, $php);
        }
    }

    private function receiptAttempt(float $grandTotal, string $amountText)
    {
        $this->seed(E2EBaselineSeeder::class);
        $invoice = Invoice::where('invoice_number', 'Inv-26.11.0002')->firstOrFail(); // pending_verification
        $invoice->update(['grand_total' => $grandTotal, 'amount' => $grandTotal]);
        $finance = User::where('email', 'staff.finance@polman.com')->firstOrFail();
        $paymentFor = $this->actingAs($finance)->get(route('finance.receipts.create', $invoice))->viewData('page')['props']['initialPaymentFor'];

        $response = $this->actingAs($finance)->post(route('finance.receipts.store', $invoice), [
            'received_from' => 'PT Uji', 'amount_text' => $amountText, 'payment_for' => $paymentFor, 'payment_method' => 'Transfer', 'amount' => $grandTotal,
        ]);

        return [$response, $invoice];
    }

    // CP6C: was "currently_a_zero_grand_total_cannot_get_a_receipt_because_the_ui_sends_empty_text"; still rejected, now with the explicit message.
    public function test_zero_grand_total_is_held_back_with_the_unavailable_message(): void
    {
        [$response, $invoice] = $this->receiptAttempt(0, '');

        $response->assertSessionHasErrors(['amount_text' => \App\Http\Controllers\FinanceReceiptController::TERBILANG_UNAVAILABLE_MESSAGE]);
        $this->assertNull($invoice->fresh()->receipt, 'tidak ada data parsial');
        $this->assertSame('pending_verification', $invoice->fresh()->status);
    }

    // CP6C: was "currently_a_decimal_grand_total_stores_the_legacy_undefined_text_verbatim" (accepted & stored); gap closed.
    public function test_decimal_grand_total_with_the_legacy_undefined_text_is_rejected(): void
    {
        [$response, $invoice] = $this->receiptAttempt(4110.89, 'Empat Ribu Seratus Undefined Rupiah');

        $response->assertSessionHasErrors(['amount_text' => \App\Http\Controllers\FinanceReceiptController::TERBILANG_UNAVAILABLE_MESSAGE]);
        $this->assertNull($invoice->fresh()->receipt);
        $this->assertSame('pending_verification', $invoice->fresh()->status);
    }

    // CP6C: was "currently_the_server_cannot_verify_the_text_for_non_integer_amounts" (free text stored); gap closed.
    public function test_free_text_for_non_integer_amounts_is_rejected(): void
    {
        [$response, $invoice] = $this->receiptAttempt(0.5, 'Teks Bebas Rupiah');

        $response->assertSessionHasErrors(['amount_text' => \App\Http\Controllers\FinanceReceiptController::TERBILANG_UNAVAILABLE_MESSAGE]);
        $this->assertNull($invoice->fresh()->receipt);
    }

    public function test_integer_amounts_are_still_enforced_by_the_server(): void
    {
        [$response, $invoice] = $this->receiptAttempt(4956250, 'Teks Bebas Rupiah');

        $response->assertSessionHasErrors('amount_text');
        $this->assertNull($invoice->fresh()->receipt);
    }
}
