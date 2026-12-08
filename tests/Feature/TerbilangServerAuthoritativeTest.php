<?php

namespace Tests\Feature;

use App\Http\Controllers\FinanceReceiptController;
use App\Models\Invoice;
use App\Models\User;
use App\Support\LegacyTerbilang;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** Phase 9 · Checkpoint 6C — the server is the source of the receipt terbilang (LegacyTerbilang, unchanged). */
class TerbilangServerAuthoritativeTest extends TestCase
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

    private function invoiceWith(float $grandTotal): Invoice
    {
        $invoice = Invoice::where('invoice_number', 'Inv-26.11.0002')->firstOrFail(); // pending_verification
        // Store exact decimal strings, as the database holds them (a PHP float would be rounded by the decimal cast).
        $decimal = number_format($grandTotal, 2, '.', '');
        $invoice->update(['grand_total' => $decimal, 'amount' => $decimal]);

        return $invoice->fresh();
    }

    /** Exact decimal text of a stored value (SQLite may return "0.5", "-1500" or a float). */
    private static function exact(mixed $raw): string
    {
        $text = is_float($raw) ? sprintf('%.2F', $raw) : (string) $raw;

        return str_contains($text, '.') ? rtrim(rtrim($text, '0'), '.') : $text;
    }

    public static function supported(): array
    {
        return ['Rp1' => [1], 'Rp21' => [21], 'Rp1.500.000 (spasi ganda legacy)' => [1500000], 'Rp6.526.800' => [6526800], 'batas kolom 9.999.999.999.999' => [9999999999999]];
    }

    #[DataProvider('supported')]
    public function test_create_page_receives_the_legacy_text_for_supported_amounts(float $amount): void
    {
        $invoice = $this->invoiceWith($amount);

        $this->actingAs($this->finance())->get(route('finance.receipts.create', $invoice))
            ->assertInertia(fn ($page) => $page->component('Finance/Receipts/Create')
                ->where('amountText', LegacyTerbilang::text($amount))
                ->where('terbilangAvailable', true)
                ->where('terbilangUnavailableMessage', null));
    }

    public static function unsupported(): array
    {
        return ['Rp0' => [0], 'Rp0,50' => [0.5], 'Rp1,50' => [1.5], 'Rp12,34' => [12.34], 'Rp4.110,89' => [4110.89], 'negatif' => [-1500], 'pecahan besar' => [9999999999999.99]];
    }

    #[DataProvider('unsupported')]
    public function test_create_page_marks_terbilang_unavailable_without_altering_the_amount(float $amount): void
    {
        $invoice = $this->invoiceWith($amount);

        $this->actingAs($this->finance())->get(route('finance.receipts.create', $invoice))
            ->assertOk()
            ->assertInertia(fn ($page) => $page->component('Finance/Receipts/Create')
                ->where('amountText', null)
                ->where('terbilangAvailable', false)
                ->where('terbilangUnavailableMessage', FinanceReceiptController::TERBILANG_UNAVAILABLE_MESSAGE));

        // The stored amount is untouched (no rounding, no zeroing).
        $this->assertSame(self::exact(number_format($amount, 2, '.', '')), self::exact($invoice->fresh()->getRawOriginal('grand_total')));
    }

    #[DataProvider('unsupported')]
    public function test_direct_store_for_unsupported_amounts_is_rejected_without_writing(float $amount): void
    {
        $invoice = $this->invoiceWith($amount);

        $this->actingAs($this->finance())->post(route('finance.receipts.store', $invoice), [
            'received_from' => 'PT Uji', 'amount_text' => 'Undefined', 'payment_for' => 'Pelunasan', 'payment_method' => 'Transfer', 'amount' => $amount,
        ])->assertSessionHasErrors(['amount_text' => FinanceReceiptController::TERBILANG_UNAVAILABLE_MESSAGE]);

        $this->assertNull($invoice->fresh()->receipt);
        $this->assertSame('pending_verification', $invoice->fresh()->status);
    }

    public function test_supported_amount_with_the_server_text_is_issued_and_stored_verbatim(): void
    {
        $invoice = $this->invoiceWith(1500000);
        $props = $this->actingAs($this->finance())->get(route('finance.receipts.create', $invoice))->viewData('page')['props'];

        $this->actingAs($this->finance())->post(route('finance.receipts.store', $invoice), [
            'received_from' => 'PT Uji', 'amount_text' => $props['amountText'], 'payment_for' => $props['initialPaymentFor'], 'payment_method' => 'Transfer', 'amount' => 1500000,
        ])->assertSessionHasNoErrors()->assertSessionHas('status');

        $this->assertSame('Satu Juta Lima Ratus  Ribu Rupiah', $invoice->fresh()->receipt->amount_text, 'format legacy identik, termasuk spasi ganda');
        $this->assertSame('paid', $invoice->fresh()->status);
    }

    #[DataProvider('unauthorised')]
    public function test_roles_without_permission_cannot_open_or_submit(string $email): void
    {
        $invoice = $this->invoiceWith(6526800);
        $user = User::where('email', $email)->firstOrFail();

        $this->actingAs($user)->get(route('finance.receipts.create', $invoice))->assertForbidden();
        $this->actingAs($user)->post(route('finance.receipts.store', $invoice), ['amount_text' => LegacyTerbilang::text(6526800.0)])->assertForbidden();
        $this->assertNull($invoice->fresh()->receipt);
    }

    public static function unauthorised(): array
    {
        return ['ketua finance' => ['ketua.finance@polman.com'], 'customer' => ['customer@polman.com'], 'staff dpb' => ['staff.dpb@polman.com']];
    }
}
