<?php

namespace Tests\Feature;

use App\Models\DeliveryOrder;
use App\Models\Inquiry;
use App\Models\Invoice;
use App\Models\JobSheet;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\User;
use App\Support\LegacyInvoiceCalculator;
use App\Support\LegacyTerbilang;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 11C — customer payment-proof upload (E5) decides on the invoice row locked inside the
 * transaction (the lock Finance already takes), so a stale upload cannot reopen a paid/receipted invoice, replace the
 * verified proof, or leave a new file behind. Real lock races: tests/Concurrency/pgsql/invoice-payment-race.php.
 */
class InvoicePaymentEvidenceRaceTest extends TestCase
{
    use RefreshDatabase;

    private User $customer;
    private User $finance;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        // Phase 11: new uploads go to the private 'secure' disk; sharing the root keeps these lifecycle assertions
        // (no orphan, old file removed after commit) over both disks. Disk separation: SecureFileAccessTest.
        Storage::set('secure', Storage::disk('public'));
        $this->customer = User::factory()->create(['role' => User::ROLE_CUSTOMER]);
        $this->finance = User::factory()->create(['role' => User::ROLE_STAFF_FINANCE]);
    }

    /** Invoice built with the unchanged legacy formula; qty × price lines, optional DP. */
    private function invoice(string $status = 'unpaid', int $downPayment = 0, string $terms = 'Transfer', array $extra = []): Invoice
    {
        $products = [['name' => 'Poros', 'quantity' => 2, 'material' => 'S45C', 'unit_price' => 1000000, 'total_price' => 2000000]];
        $inquiry = Inquiry::create(['customer_id' => $this->customer->id, 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji 11C',
            'details' => ['terms_of_payment' => $terms], 'feasibility_status' => 'feasible_inhouse']);
        $quotation = Quotation::create(['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-11C-'.uniqid(), 'products' => $products, 'total_amount' => 2000000, 'status' => 'approved']);
        $po = PurchaseOrder::create(['quotation_id' => $quotation->id, 'po_number' => 'PO-11C-'.uniqid(), 'issued_date' => '2026-12-13']);
        $js = JobSheet::create(['po_id' => $po->id, 'job_sheet_number' => 'JS-11C-'.uniqid(), 'execution_type' => 'inhouse', 'status' => 'completed', 'delivery_date' => '2026-12-13']);
        DeliveryOrder::create(['job_sheet_id' => $js->id, 'do_number' => 'DO-11C-'.uniqid(), 'delivery_date' => '2026-12-13', 'status' => 'delivered', 'quantity' => '2', 'description' => 'Uji']);
        $calc = LegacyInvoiceCalculator::calculate($products, $downPayment, 0, 0);

        return Invoice::create(['job_sheet_id' => $js->id, 'invoice_number' => 'Inv-11C-'.uniqid(), 'date' => '2026-12-13', 'products' => $products,
            'sub_total' => $calc['sub_total'], 'down_payment' => $downPayment, 'discount' => 0, 'dpp' => $calc['dpp'], 'tax_ppn' => $calc['tax_ppn'], 'shipping_cost' => 0,
            'grand_total' => $calc['grand_total'], 'amount' => $calc['grand_total'], 'status' => $status, 'payment_method_preference' => $terms] + $extra);
    }

    private function proof(string $name = 'bukti.pdf', int $kb = 20, string $mime = 'application/pdf'): UploadedFile
    {
        return UploadedFile::fake()->create($name, $kb, $mime);
    }

    private function pay(Invoice $invoice, array $data = [], ?User $as = null)
    {
        return $this->actingAs($as ?? $this->customer)->from('/customer/invoices')
            ->post(route('customer.invoices.pay', $invoice), $data + ['payment_proof' => $this->proof()]);
    }

    private function receiptPayload(Invoice $invoice, array $overrides = []): array
    {
        $dp = (float) $invoice->down_payment;

        return $overrides + ['received_from' => 'PT Uji', 'amount_text' => LegacyTerbilang::text((float) $invoice->grand_total),
            'payment_for' => ($dp > 0 ? 'Pelunasan '.(100 - round($dp / 2000000 * 100)).'%' : 'Pelunasan 100%')."\n2 pcs",
            'payment_method' => 'Transfer', 'amount' => $invoice->grand_total];
    }

    /** Invoice row, receipts and every stored file: what a refused upload must leave untouched. */
    private function snapshot(Invoice $invoice): array
    {
        return [(array) DB::table('invoices')->where('id', $invoice->id)->first(), DB::table('receipts')->where('invoice_id', $invoice->id)->get()->map(fn ($r) => (array) $r)->all(),
            DB::table('payments')->count(), Storage::disk('public')->allFiles()];
    }

    /** Runs $mutate once, right after route-model binding loaded the invoice (before the locked re-read). */
    private function afterBinding(callable $mutate): void
    {
        $done = false;
        Invoice::retrieved(function (Invoice $bound) use (&$done, $mutate) {
            if (! $done) {
                $done = true;
                $mutate($bound);
            }
        });
    }

    /** Finance's committed settlement verification: receipt + paid (as FinanceReceiptController::store writes it). */
    private function issueReceiptDirectly(Invoice $invoice): void
    {
        DB::table('receipts')->insert(['invoice_id' => $invoice->id, 'received_from' => 'PT Uji', 'amount_text' => LegacyTerbilang::text((float) $invoice->grand_total),
            'payment_for' => "Pelunasan 100%\n2 pcs", 'payment_method' => 'Transfer', 'amount' => $invoice->grand_total, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('invoices')->where('id', $invoice->id)->update(['status' => 'paid']);
    }

    private function storedProof(Invoice $invoice, string $column, string $name): string
    {
        Storage::disk('public')->put("payment_proofs/$name", 'pdf');
        DB::table('invoices')->where('id', $invoice->id)->update([$column => "payment_proofs/$name"]);

        return "payment_proofs/$name";
    }

    public function test_a_valid_settlement_and_dp_uploads_store_the_proof_and_status(): void
    {
        $plain = $this->invoice();
        $this->pay($plain)->assertSessionHas('status', 'Konfirmasi pembayaran berhasil dikirim dan menunggu verifikasi Finance.');
        $plain->refresh();
        $this->assertSame('pending_verification', $plain->status);
        $this->assertSame([$plain->payment_proof_path], Storage::disk('public')->allFiles());

        $dp = $this->invoice('unpaid', 400000);
        $this->pay($dp)->assertSessionHas('status', 'Konfirmasi pembayaran Uang Muka (DP) berhasil dikirim dan menunggu verifikasi Finance.');
        $dp->refresh();
        $this->assertSame(['pending_dp_verification', null], [$dp->status, $dp->payment_proof_path]);
        Storage::disk('public')->assertExists($dp->dp_proof_path);
    }

    public function test_b_c_o_dp_verification_settlement_and_receipt_keep_the_legacy_amounts(): void
    {
        $invoice = $this->invoice('unpaid', 400000);
        $money = fn () => DB::table('invoices')->where('id', $invoice->id)->first(['sub_total', 'down_payment', 'discount', 'dpp', 'tax_ppn', 'shipping_cost', 'grand_total', 'amount']);
        $before = $money();
        $calc = LegacyInvoiceCalculator::calculate($invoice->products, 400000, 0, 0);
        $fixed = fn ($v) => sprintf('%.2f', $v); // SQLite returns numbers, PostgreSQL strings
        $this->assertSame([$calc['dpp'], $calc['tax_ppn'], $calc['grand_total']], array_map($fixed, [$before->dpp, $before->tax_ppn, $before->grand_total]));

        $this->pay($invoice);
        $this->actingAs($this->finance)->post(route('finance.receipts.approve-dp', $invoice))->assertSessionHas('status');
        $this->assertSame('dp_paid', $invoice->fresh()->status);
        $dpProof = $invoice->fresh()->dp_proof_path;

        $this->pay($invoice)->assertSessionHas('status', 'Konfirmasi pembayaran berhasil dikirim dan menunggu verifikasi Finance.');
        $settlement = $invoice->fresh()->payment_proof_path;
        $this->assertSame(['pending_verification', $dpProof], [$invoice->fresh()->status, $invoice->fresh()->dp_proof_path]);

        $this->actingAs($this->finance)->post(route('finance.receipts.store', $invoice), $this->receiptPayload($invoice->fresh()))
            ->assertSessionHas('status', 'Kuitansi berhasil diterbitkan dan Invoice dinyatakan Lunas.');
        $paid = $invoice->fresh();
        $this->assertSame(['paid', $dpProof, $settlement], [$paid->status, $paid->dp_proof_path, $paid->payment_proof_path]);
        $this->assertEquals($before, $money());
        $this->assertSame([$calc['grand_total'], LegacyTerbilang::text((float) $calc['grand_total'])], [$fixed($paid->receipt->amount), $paid->receipt->amount_text]);
        $this->assertEqualsCanonicalizing([$dpProof, $settlement], Storage::disk('public')->allFiles());
    }

    public function test_d_l_m_upload_to_a_paid_invoice_changes_nothing_and_stores_nothing(): void
    {
        $invoice = $this->invoice('pending_verification');
        $verified = $this->storedProof($invoice, 'payment_proof_path', 'terverifikasi.pdf');
        $this->issueReceiptDirectly($invoice);
        $before = $this->snapshot($invoice);

        $this->pay($invoice)->assertRedirect('/customer/invoices')->assertSessionHas('error', 'Tagihan ini sudah lunas.');
        $this->pay($invoice, ['payment_method_preference' => 'COD', 'payment_proof' => null])->assertSessionHas('error', 'Tagihan ini sudah lunas.');
        $this->assertSame($before, $this->snapshot($invoice));
        $this->assertSame($verified, $invoice->fresh()->payment_proof_path);
    }

    public function test_e_l_m_receipt_exists_but_status_is_not_paid_is_treated_as_final_and_not_repaired(): void
    {
        // Inconsistent historical state (as produced by the old E5 race): a receipt, status still pending.
        $invoice = $this->invoice('pending_verification');
        $this->storedProof($invoice, 'payment_proof_path', 'terverifikasi.pdf');
        $this->issueReceiptDirectly($invoice);
        DB::table('invoices')->where('id', $invoice->id)->update(['status' => 'pending_verification']);
        $before = $this->snapshot($invoice);

        $this->pay($invoice)->assertSessionHas('error', 'Pembayaran sudah diverifikasi dan tidak dapat diubah.');
        $this->assertSame($before, $this->snapshot($invoice));
    }

    public function test_f_i_l_m_receipt_issued_after_binding_refuses_the_stale_upload(): void
    {
        $invoice = $this->invoice('pending_verification');
        $verified = $this->storedProof($invoice, 'payment_proof_path', 'terverifikasi.pdf');
        $this->afterBinding(fn (Invoice $bound) => $this->issueReceiptDirectly($bound)); // the bound model still says pending

        $this->pay($invoice)->assertSessionHas('error', 'Tagihan ini sudah lunas.')->assertSessionMissing('status');
        $after = $invoice->fresh();
        $this->assertSame(['paid', $verified, 1], [$after->status, $after->payment_proof_path, DB::table('receipts')->where('invoice_id', $invoice->id)->count()]);
        $this->assertSame([$verified], Storage::disk('public')->allFiles());
    }

    public function test_i_e5_two_tabs_with_the_receipt_in_between_keep_the_verified_proof(): void
    {
        $invoice = $this->invoice('unpaid');
        $this->afterBinding(function (Invoice $bound) { // tab B commits, then Finance issues the receipt, while tab A is in flight
            $this->storedProof($bound, 'payment_proof_path', 'tab-b.pdf');
            DB::table('invoices')->where('id', $bound->id)->update(['status' => 'pending_verification']);
            $this->issueReceiptDirectly($bound);
        });

        $this->pay($invoice, ['payment_proof' => $this->proof('tab-a.pdf')])->assertSessionHas('error', 'Tagihan ini sudah lunas.');
        $after = $invoice->fresh();
        $this->assertSame(['paid', 'payment_proofs/tab-b.pdf'], [$after->status, $after->payment_proof_path]);
        $this->assertSame(['payment_proofs/tab-b.pdf'], Storage::disk('public')->allFiles());
    }

    public function test_g_second_upload_sees_the_first_and_leaves_no_orphan(): void
    {
        $invoice = $this->invoice('unpaid');
        $this->afterBinding(function (Invoice $bound) { // the first upload commits while the second is in flight
            $this->storedProof($bound, 'payment_proof_path', 'pertama.pdf');
            DB::table('invoices')->where('id', $bound->id)->update(['status' => 'pending_verification']);
        });

        $this->pay($invoice)->assertSessionHas('status', 'Konfirmasi pembayaran berhasil dikirim dan menunggu verifikasi Finance.');
        $after = $invoice->fresh();
        $this->assertSame('pending_verification', $after->status);
        $this->assertNotSame('payment_proofs/pertama.pdf', $after->payment_proof_path);
        $this->assertSame([$after->payment_proof_path], Storage::disk('public')->allFiles()); // replaced proof removed after commit, as before
    }

    public function test_h_dp_verified_after_binding_is_not_reverted_and_the_upload_follows_the_locked_stage(): void
    {
        $invoice = $this->invoice('unpaid', 400000);
        $dpProof = $this->storedProof($invoice, 'dp_proof_path', 'dp.pdf');
        $this->afterBinding(fn (Invoice $bound) => DB::table('invoices')->where('id', $bound->id)->update(['status' => 'dp_paid'])); // Finance approved the DP

        $this->pay($invoice)->assertSessionHas('status', 'Konfirmasi pembayaran berhasil dikirim dan menunggu verifikasi Finance.');
        $after = $invoice->fresh();
        $this->assertSame(['pending_verification', $dpProof], [$after->status, $after->dp_proof_path]); // DP approval kept, DP proof kept
        $this->assertEqualsCanonicalizing([$dpProof, $after->payment_proof_path], Storage::disk('public')->allFiles());
    }

    public function test_j_only_the_owning_customer_may_upload(): void
    {
        $invoice = $this->invoice();
        $before = $this->snapshot($invoice);
        $this->pay($invoice, [], User::factory()->create(['role' => User::ROLE_CUSTOMER]))->assertForbidden();
        foreach ([User::ROLE_STAFF_FINANCE, User::ROLE_KETUA_FINANCE, User::ROLE_STAFF_DPB, User::ROLE_STAFF_LOGISTIK] as $role) {
            $this->pay($invoice, [], User::factory()->create(['role' => $role]))->assertForbidden();
        }
        $this->app['auth']->forgetGuards();
        $this->post(route('customer.invoices.pay', $invoice), ['payment_proof' => $this->proof()])->assertRedirect(route('login'));
        $this->assertSame($before, $this->snapshot($invoice));
    }

    public function test_k_file_and_amount_validation_are_unchanged(): void
    {
        $invoice = $this->invoice();
        $before = $this->snapshot($invoice);
        $this->pay($invoice, ['payment_proof' => null])->assertSessionHasErrors(['payment_proof' => 'Bukti transfer wajib diunggah untuk metode pembayaran Transfer Bank.']);
        $this->pay($invoice, ['payment_proof' => $this->proof('skrip.exe', 5, 'application/octet-stream')])->assertSessionHasErrors('payment_proof');
        $this->pay($invoice, ['payment_proof' => $this->proof('besar.pdf', 10241)])->assertSessionHasErrors('payment_proof');
        $this->assertSame($before, $this->snapshot($invoice));

        $cod = $this->invoice('unpaid', 0, 'COD');
        $this->pay($cod, ['payment_proof' => null])->assertSessionHas('status');
        $this->assertSame(['pending_verification', null, 'COD'], [$cod->fresh()->status, $cod->fresh()->payment_proof_path, $cod->fresh()->payment_method_preference]);

        $this->pay($invoice);
        $this->actingAs($this->finance)->post(route('finance.receipts.store', $invoice), $this->receiptPayload($invoice->fresh(), ['amount' => '1.00']))->assertSessionHasErrors('amount');
        $this->assertSame(['pending_verification', 0], [$invoice->fresh()->status, DB::table('receipts')->count()]);
    }

    public function test_n_unrelated_database_errors_surface_roll_back_and_remove_only_the_new_file(): void
    {
        $invoice = $this->invoice('payment_failed');
        $old = $this->storedProof($invoice, 'payment_proof_path', 'lama.pdf');
        $before = $this->snapshot($invoice);
        Invoice::updating(function (Invoice $i) {
            $i->job_sheet_id = null; // real NOT NULL violation after the new file was written
        });
        $this->withoutExceptionHandling();

        try {
            $this->pay($invoice);
            $this->fail('Expected the NOT NULL constraint to reject the update');
        } catch (QueryException $e) {
            $this->assertSame('23000', $e->errorInfo[0]);
        }
        $this->assertSame($before, $this->snapshot($invoice));
        $this->assertSame([$old], Storage::disk('public')->allFiles());
    }
}
