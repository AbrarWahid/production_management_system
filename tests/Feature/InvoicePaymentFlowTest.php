<?php

namespace Tests\Feature;

use App\Models\Invoice;
use App\Models\User;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Locks the current invoice payment rules: an invoice becomes "paid" only when
 * Finance issues a Kuitansi, and invoices with a down payment go through the
 * two-stage DP verification first.
 */
class InvoicePaymentFlowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('public');

        // Phase 11: new uploads go to the private 'secure' disk; sharing the root keeps these lifecycle assertions

        // (no orphan, old file removed after commit) over both disks. Disk separation: SecureFileAccessTest.

        Storage::set('secure', Storage::disk('public'));
        $this->seed(E2EBaselineSeeder::class);
    }

    public function test_legacy_mark_as_paid_endpoint_is_not_routable(): void
    {
        $invoice = $this->invoice('Inv-26.11.0002');

        $this->assertFalse(Route::has('finance.invoices.pay'));

        $this->actingAs($this->user('staff.finance@polman.com'))
            ->patch("/finance/invoices/{$invoice->id}/pay")
            ->assertNotFound();

        $this->assertSame('pending_verification', $invoice->fresh()->status);
    }

    public function test_invoice_becomes_paid_only_through_receipt_issuance(): void
    {
        $invoice = $this->invoice('Inv-26.11.0002');

        $this->actingAs($this->user('staff.finance@polman.com'))
            ->post(route('finance.receipts.store', $invoice), [
                'received_from' => 'PT Sinar Teknik Mandiri',
                'amount_text' => \App\Support\LegacyTerbilang::text((float) $invoice->grand_total), // Checkpoint 2D: must equal the server terbilang
                'payment_for' => "Pelunasan 100%\n6 pcs",
                'payment_method' => 'Transfer',
                'amount' => $invoice->grand_total,
            ])
            ->assertRedirect(route('finance.receipts.index'));

        $invoice->refresh();
        $this->assertSame('paid', $invoice->status);
        $this->assertNotNull($invoice->receipt);
    }

    public function test_down_payment_invoice_follows_two_stage_verification(): void
    {
        $invoice = $this->invoice('Inv-26.11.0001');
        $customer = $this->user('customer@polman.com');
        $finance = $this->user('staff.finance@polman.com');

        $this->assertGreaterThan(0, (float) $invoice->down_payment);
        $this->assertSame('unpaid', $invoice->status);

        $this->actingAs($customer)->post(route('customer.invoices.pay', $invoice), ['payment_proof' => $this->proof()]);
        $this->assertSame('pending_dp_verification', $invoice->fresh()->status);
        $this->assertNotNull($invoice->fresh()->dp_proof_path);

        $this->actingAs($finance)->post(route('finance.receipts.approve-dp', $invoice));
        $this->assertSame('dp_paid', $invoice->fresh()->status);

        $this->actingAs($customer)->post(route('customer.invoices.pay', $invoice), ['payment_proof' => $this->proof()]);
        $this->assertSame('pending_verification', $invoice->fresh()->status);
        $this->assertNotNull($invoice->fresh()->payment_proof_path);
        $this->assertNull($invoice->fresh()->receipt);
    }

    public function test_rejected_down_payment_requires_new_proof(): void
    {
        $invoice = $this->invoice('Inv-26.11.0001');

        $this->actingAs($this->user('customer@polman.com'))->post(route('customer.invoices.pay', $invoice), ['payment_proof' => $this->proof()]);
        $this->actingAs($this->user('staff.finance@polman.com'))->post(route('finance.receipts.reject', $invoice));

        $invoice->refresh();
        $this->assertSame('dp_payment_failed', $invoice->status);
        $this->assertNull($invoice->dp_proof_path);
    }

    private function invoice(string $number): Invoice
    {
        return Invoice::where('invoice_number', $number)->firstOrFail();
    }

    private function user(string $email): User
    {
        return User::where('email', $email)->firstOrFail();
    }

    private function proof(): UploadedFile
    {
        return UploadedFile::fake()->create('bukti-transfer.pdf', 120, 'application/pdf');
    }
}
