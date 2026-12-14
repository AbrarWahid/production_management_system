<?php

namespace Tests\Feature;

use App\Http\Controllers\CustomerQuotationController;
use App\Models\Inquiry;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 10B — customer quotation approval decides on the locked current row; a quotation
 * deleted after route binding yields a controlled response instead of a 500. Real lock races:
 * tests/Concurrency/pgsql/approval-race.php.
 */
class CustomerQuotationApprovalRaceTest extends TestCase
{
    use RefreshDatabase;

    private const TABLES = ['quotations', 'purchase_orders', 'inquiries'];

    private function customer(): User
    {
        return User::create(['name' => 'Customer 10B', 'email' => 'c10b.'.uniqid().'@polman.test', 'password' => bcrypt('x'), 'role' => User::ROLE_CUSTOMER]);
    }

    private function quotation(User $owner, string $status = 'pending_customer_approval'): Quotation
    {
        $inquiry = Inquiry::create(['customer_id' => $owner->id, 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji 10B', 'details' => [], 'feasibility_status' => 'feasible_inhouse']);

        return Quotation::create(['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-10B-'.uniqid(), 'products' => [], 'total_amount' => 10, 'status' => $status]);
    }

    private function approve(User $as, Quotation $q, array $overrides = [])
    {
        return $this->actingAs($as)->post(route('quotations.status', $q), array_merge(['status' => 'approved', 'po_number' => 'PO-10B-'.uniqid()], $overrides));
    }

    private function snapshot(): array
    {
        return collect(self::TABLES)->mapWithKeys(fn ($t) => [$t => DB::table($t)->orderBy('id')->get()->map(fn ($r) => (array) $r)->all()])->all();
    }

    /** Runs the controller with a route-bound model that is stale by the time the request runs. */
    private function approveWithStaleModel(User $as, Quotation $stale): array
    {
        $request = Request::create('/', 'POST', ['status' => 'approved', 'po_number' => 'PO-10B-'.uniqid()]);
        $request->setLaravelSession($session = $this->app['session']->driver('array'));
        $session->flush();
        $request->setUserResolver(fn () => $as);
        $this->app->instance('request', $request);
        $this->actingAs($as);
        $response = app(CustomerQuotationController::class)->updateStatus($request, $stale);

        return [$response->getStatusCode(), $response->headers->get('Location'), $session->get('status'), $session->get('error')];
    }

    public function test_a_valid_approval_creates_one_purchase_order(): void
    {
        $owner = $this->customer();
        $q = $this->quotation($owner);

        $this->approve($owner, $q, ['po_number' => 'PO-10B-A'])
            ->assertRedirect(route('purchase-orders.index'))
            ->assertSessionHas('status', 'Penawaran disetujui! Purchase Order (PO) Anda telah berhasil dikirim ke sistem POLMAN.');
        $this->assertSame('approved', $q->fresh()->status);
        $this->assertSame(['PO-10B-A'], PurchaseOrder::where('quotation_id', $q->id)->pluck('po_number')->all());
    }

    public function test_a2_valid_rejection_keeps_existing_behaviour(): void
    {
        $owner = $this->customer();
        $q = $this->quotation($owner);

        $this->actingAs($owner)->post(route('quotations.status', $q), ['status' => 'rejected', 'rejection_reason' => 'Harga'])
            ->assertRedirect(route('quotations.index'))->assertSessionHas('status', 'Penawaran telah ditolak.');
        $this->assertSame(['rejected', 'Harga'], [$q->fresh()->status, $q->fresh()->rejection_reason]);
        $this->assertSame(0, PurchaseOrder::count());
    }

    public function test_b_quotation_deleted_before_the_request_is_a_404(): void
    {
        $owner = $this->customer();
        $q = $this->quotation($owner);
        DB::table('quotations')->where('id', $q->id)->delete();

        $this->approve($owner, $q)->assertNotFound();
        $this->assertSame(0, PurchaseOrder::count());
    }

    public function test_c_h_i_stale_model_of_a_deleted_quotation_is_a_controlled_redirect_without_changes(): void
    {
        $owner = $this->customer();
        $q = $this->quotation($owner);
        $stale = Quotation::with('inquiry')->findOrFail($q->id);
        DB::table('quotations')->where('id', $q->id)->delete(); // legitimate delete between binding and lock
        $before = $this->snapshot();

        [$code, $location, $status, $error] = $this->approveWithStaleModel($owner, $stale);

        $this->assertSame(302, $code);
        $this->assertSame(route('quotations.index'), $location);
        $this->assertNull($status);
        $this->assertSame('Penawaran sudah tidak tersedia.', $error);
        $this->assertSame($before, $this->snapshot());
        $this->assertSame(0, PurchaseOrder::count());
    }

    public function test_c2_stale_pending_model_of_an_already_approved_quotation_uses_the_locked_status(): void
    {
        $owner = $this->customer();
        $q = $this->quotation($owner);
        $stale = Quotation::with('inquiry')->findOrFail($q->id);
        $q->update(['status' => 'approved']);
        PurchaseOrder::create(['quotation_id' => $q->id, 'po_number' => 'PO-10B-FIRST', 'issued_date' => now()]);

        [$code, $location, $status, $error] = $this->approveWithStaleModel($owner, $stale);

        $this->assertSame([302, route('quotations.show', $q->id), null, 'Penawaran ini sudah diproses sebelumnya.'], [$code, $location, $status, $error]);
        $this->assertSame(['PO-10B-FIRST'], PurchaseOrder::where('quotation_id', $q->id)->pluck('po_number')->all());
    }

    public function test_d_quotation_of_another_customer_is_forbidden(): void
    {
        $owner = $this->customer();
        $q = $this->quotation($owner);

        $this->approve($this->customer(), $q)->assertForbidden();
        $this->assertSame('pending_customer_approval', $q->fresh()->status);
        $this->assertSame(0, PurchaseOrder::count());
    }

    public function test_e_status_that_does_not_allow_approval_is_rejected(): void
    {
        $owner = $this->customer();
        foreach (['approved', 'rejected'] as $status) {
            $q = $this->quotation($owner, $status);
            $this->approve($owner, $q)->assertRedirect(route('quotations.show', $q->id))
                ->assertSessionHas('error', 'Penawaran ini sudah diproses sebelumnya dan tidak dapat diubah kembali.');
            $this->assertSame($status, $q->fresh()->status);
        }
        $this->assertSame(0, PurchaseOrder::count());
    }

    public function test_f_repeated_approval_creates_no_second_purchase_order(): void
    {
        $owner = $this->customer();
        $q = $this->quotation($owner);
        $this->approve($owner, $q, ['po_number' => 'PO-10B-F1']);

        $this->approve($owner, $q, ['po_number' => 'PO-10B-F2'])
            ->assertSessionHas('error', 'Penawaran ini sudah diproses sebelumnya dan tidak dapat diubah kembali.');
        $this->assertSame(['PO-10B-F1'], PurchaseOrder::where('quotation_id', $q->id)->pluck('po_number')->all());
    }

    public function test_g_existing_purchase_order_blocks_approval_even_if_status_is_still_pending(): void
    {
        $owner = $this->customer();
        $q = $this->quotation($owner);
        PurchaseOrder::create(['quotation_id' => $q->id, 'po_number' => 'PO-10B-G', 'issued_date' => now()]);

        $this->approve($owner, $q)->assertRedirect(route('quotations.show', $q->id))->assertSessionHas('error', 'Penawaran ini sudah diproses sebelumnya.');
        $this->assertSame('pending_customer_approval', $q->fresh()->status);
        $this->assertSame(1, PurchaseOrder::where('quotation_id', $q->id)->count());
    }

    public function test_validation_and_unique_po_number_rules_are_unchanged(): void
    {
        $owner = $this->customer();
        $q = $this->quotation($owner);
        PurchaseOrder::create(['quotation_id' => $this->quotation($owner, 'approved')->id, 'po_number' => 'PO-10B-TAKEN', 'issued_date' => now()]);

        $this->approve($owner, $q, ['po_number' => ''])->assertSessionHasErrors('po_number');
        $this->approve($owner, $q, ['po_number' => 'PO-10B-TAKEN'])->assertSessionHasErrors('po_number');
        $this->actingAs($owner)->post(route('quotations.status', $q), ['status' => 'rejected'])->assertSessionHasErrors('rejection_reason');
        $this->assertSame('pending_customer_approval', $q->fresh()->status);
    }
}
