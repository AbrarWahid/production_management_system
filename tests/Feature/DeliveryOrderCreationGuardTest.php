<?php

namespace Tests\Feature;

use App\Http\Controllers\LogistikDeliveryOrderController;
use App\Models\DeliveryOrder;
use App\Models\Inquiry;
use App\Models\JobSheet;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\User;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 8C — Delivery Order creation decides on the locked current Job Sheet, never on the
 * route-bound snapshot. Real lock races: tests/Concurrency/pgsql/do-race.php.
 */
class DeliveryOrderCreationGuardTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(E2EBaselineSeeder::class);
    }

    private function logistik(): User
    {
        return User::where('email', 'staff.logistik@polman.com')->firstOrFail();
    }

    private function jobSheet(string $status): JobSheet
    {
        $inquiry = Inquiry::create(['customer_id' => User::where('role', User::ROLE_CUSTOMER)->value('id'), 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji 8C', 'details' => [], 'feasibility_status' => 'feasible_inhouse']);
        $quotation = Quotation::create(['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-8C-'.uniqid(), 'products' => [], 'total_amount' => 10, 'status' => 'approved']);
        $po = PurchaseOrder::create(['quotation_id' => $quotation->id, 'po_number' => 'PO-8C-'.uniqid(), 'issued_date' => now()]);

        return JobSheet::create(['po_id' => $po->id, 'job_sheet_number' => 'JS-8C-'.uniqid(), 'execution_type' => 'inhouse', 'status' => $status, 'delivery_date' => now()->addWeek()]);
    }

    private function payload(array $overrides = []): array
    {
        return array_merge(['do_number' => 'DO-8C-'.uniqid(), 'delivery_date' => '2026-12-10', 'quantity' => '1 lot', 'description' => 'Uji', 'forwarding_instructions' => null], $overrides);
    }

    /** Calls store() with a route-bound model that is stale by the time the request runs. */
    private function storeWithStaleModel(JobSheet $stale): array
    {
        $request = Request::create('/', 'POST', $this->payload());
        $request->setLaravelSession($session = $this->app['session']->driver('array'));
        $session->flush();
        $this->app->instance('request', $request);
        $this->actingAs($this->logistik());
        app(LogistikDeliveryOrderController::class)->store($request, $stale);

        return [$session->get('status'), $session->get('error')];
    }

    public function test_completed_job_sheet_gets_a_delivery_order_and_keeps_its_status(): void
    {
        $jobSheet = $this->jobSheet('completed');

        $this->actingAs($this->logistik())->post(route('logistik.delivery-orders.store', $jobSheet), $this->payload())
            ->assertRedirect(route('logistik.delivery-orders.index'))->assertSessionHas('status', 'Delivery Order berhasil diterbitkan.');
        $this->assertSame(1, DeliveryOrder::where('job_sheet_id', $jobSheet->id)->count());
        $this->assertSame('completed', $jobSheet->fresh()->status);
    }

    public function test_job_sheet_not_completed_is_rejected_without_writing(): void
    {
        $jobSheet = $this->jobSheet('in_progress');

        $this->actingAs($this->logistik())->post(route('logistik.delivery-orders.store', $jobSheet), $this->payload())
            ->assertSessionHas('error', 'Delivery Order hanya dapat dibuat untuk Job Sheet yang sudah selesai diproduksi.');
        $this->assertSame(0, DeliveryOrder::where('job_sheet_id', $jobSheet->id)->count());
        $this->assertSame('in_progress', $jobSheet->fresh()->status);
    }

    public function test_second_delivery_order_is_rejected(): void
    {
        $jobSheet = $this->jobSheet('completed');
        $this->actingAs($this->logistik())->post(route('logistik.delivery-orders.store', $jobSheet), $this->payload());

        $this->actingAs($this->logistik())->post(route('logistik.delivery-orders.store', $jobSheet), $this->payload())
            ->assertSessionHas('error', 'Delivery Order untuk Job Sheet ini sudah ada.');
        $this->assertSame(1, DeliveryOrder::where('job_sheet_id', $jobSheet->id)->count());
    }

    public function test_invalid_input_is_rejected_without_partial_data(): void
    {
        $jobSheet = $this->jobSheet('completed');

        $this->actingAs($this->logistik())->post(route('logistik.delivery-orders.store', $jobSheet), $this->payload(['do_number' => '', 'description' => '']))
            ->assertSessionHasErrors(['do_number', 'description']);
        $this->assertSame(0, DeliveryOrder::where('job_sheet_id', $jobSheet->id)->count());
    }

    public function test_status_check_order_is_kept_status_before_input_validation(): void
    {
        $jobSheet = $this->jobSheet('pending');

        $this->actingAs($this->logistik())->post(route('logistik.delivery-orders.store', $jobSheet), ['do_number' => ''])
            ->assertSessionHas('error', 'Delivery Order hanya dapat dibuat untuk Job Sheet yang sudah selesai diproduksi.')->assertSessionDoesntHaveErrors('do_number');
    }

    public function test_stale_in_progress_snapshot_uses_the_latest_completed_status(): void
    {
        $jobSheet = $this->jobSheet('in_progress');
        $stale = JobSheet::findOrFail($jobSheet->id);
        $jobSheet->update(['status' => 'completed']);

        [$status, $error] = $this->storeWithStaleModel($stale);

        $this->assertSame('Delivery Order berhasil diterbitkan.', $status);
        $this->assertNull($error);
        $this->assertSame(1, DeliveryOrder::where('job_sheet_id', $jobSheet->id)->count());
    }

    public function test_stale_snapshot_of_a_deleted_job_sheet_is_rejected_without_error(): void
    {
        $jobSheet = $this->jobSheet('completed');
        $stale = JobSheet::findOrFail($jobSheet->id);
        DB::table('job_sheets')->where('id', $jobSheet->id)->delete();

        [$status, $error] = $this->storeWithStaleModel($stale);

        $this->assertNull($status);
        $this->assertSame('Job Sheet sudah tidak tersedia.', $error);
        $this->assertSame(0, DeliveryOrder::where('job_sheet_id', $jobSheet->id)->count());
    }

    public function test_only_logistik_may_create(): void
    {
        $jobSheet = $this->jobSheet('completed');
        foreach (['staff.dpb@polman.com', 'staff.finance@polman.com', 'customer@polman.com'] as $email) {
            $this->actingAs(User::where('email', $email)->firstOrFail())->post(route('logistik.delivery-orders.store', $jobSheet), $this->payload())->assertForbidden();
        }
        $this->assertSame(0, DeliveryOrder::where('job_sheet_id', $jobSheet->id)->count());
    }
}
