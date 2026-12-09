<?php

namespace Tests\Feature;

use App\Http\Controllers\DpbJobSheetController;
use App\Models\Inquiry;
use App\Models\JobSheet;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 10D — DPB job sheet creation locks the parent customer Purchase Order and decides on
 * the locked row. A deleted PO yields a controlled response; concurrent creations produce one Job Sheet.
 * Real lock races: tests/Concurrency/pgsql/job-sheet-creation-race.php.
 */
class DpbJobSheetCreationRaceTest extends TestCase
{
    use RefreshDatabase;

    private function user(string $role): User
    {
        return User::create(['name' => $role, 'email' => "$role.".uniqid().'@polman.test', 'password' => bcrypt('x'), 'role' => $role]);
    }

    private function po(string $feasibility = 'feasible_inhouse'): PurchaseOrder
    {
        $inquiry = Inquiry::create(['customer_id' => $this->user(User::ROLE_CUSTOMER)->id, 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji 10D', 'details' => [], 'feasibility_status' => $feasibility]);
        $quotation = Quotation::create(['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-10D-'.uniqid(), 'products' => [], 'total_amount' => 10, 'status' => 'approved']);

        return PurchaseOrder::create(['quotation_id' => $quotation->id, 'po_number' => 'PO-10D-'.uniqid(), 'issued_date' => now()]);
    }

    private function payload(array $overrides = []): array
    {
        return array_merge(['job_sheet_number' => 'JS-10D-'.uniqid(), 'pic' => 'Budi', 'delivery_date' => '2026-12-20', 'details' => 'Uji'], $overrides);
    }

    private function store(User $as, PurchaseOrder $po, array $overrides = [])
    {
        return $this->actingAs($as)->post(route('dpb.job-sheets.store', $po), $this->payload($overrides));
    }

    /** Runs the controller with a route-bound PO that is stale by the time the request runs. */
    private function storeWithStaleModel(User $as, PurchaseOrder $stale): array
    {
        $request = Request::create('/', 'POST', $this->payload());
        $request->setLaravelSession($session = $this->app['session']->driver('array'));
        $session->flush();
        $request->setUserResolver(fn () => $as);
        $this->app->instance('request', $request);
        $this->actingAs($as);
        $response = app(DpbJobSheetController::class)->store($request, $stale);

        return [$response->getStatusCode(), $response->headers->get('Location'), $session->get('status'), $session->get('error')];
    }

    public function test_a_k_valid_creation_makes_one_pending_job_sheet_with_the_inquiry_execution_type(): void
    {
        $dpb = $this->user(User::ROLE_STAFF_DPB);
        foreach (['feasible_inhouse' => 'inhouse', 'feasible_outhouse' => 'outhouse'] as $feasibility => $type) {
            $po = $this->po($feasibility);
            $this->store($dpb, $po, ['job_sheet_number' => "JS-10D-$type"])
                ->assertRedirect(route('dpb.job-sheets.index'))->assertSessionHas('status', 'Job Sheet berhasil diregistrasi.');
            $js = JobSheet::where('po_id', $po->id)->sole();
            $this->assertSame(["JS-10D-$type", $type, 'pending', 'Budi', 'Uji'], [$js->job_sheet_number, $js->execution_type, $js->status, $js->pic, $js->details]);
        }
    }

    public function test_b_po_deleted_before_route_binding_is_a_404(): void
    {
        $po = $this->po();
        DB::table('purchase_orders')->where('id', $po->id)->delete();

        $this->store($this->user(User::ROLE_STAFF_DPB), $po)->assertNotFound();
        $this->assertSame(0, JobSheet::count());
    }

    public function test_c_i_po_deleted_after_binding_is_a_controlled_redirect_and_creates_nothing(): void
    {
        $po = $this->po();
        $stale = PurchaseOrder::findOrFail($po->id);
        DB::table('purchase_orders')->where('id', $po->id)->delete(); // parent deleted between binding and lock

        [$code, $location, $status, $error] = $this->storeWithStaleModel($this->user(User::ROLE_STAFF_DPB), $stale);

        $this->assertSame([302, route('dpb.job-sheets.index'), null, 'Purchase Order sudah tidak tersedia.'], [$code, $location, $status, $error]);
        $this->assertSame(0, JobSheet::count());
    }

    public function test_d_purchase_orders_have_no_status_rule_and_none_is_added(): void
    {
        // Characterisation (CP10D audit): purchase_orders has no status column; the only eligibility rule is
        // "no Job Sheet yet" (index() uses doesntHave('jobSheet')). No new rule is introduced.
        $this->assertFalse(\Illuminate\Support\Facades\Schema::hasColumn('purchase_orders', 'status'));
        $po = $this->po();
        $this->store($this->user(User::ROLE_STAFF_DPB), $po)->assertSessionHas('status', 'Job Sheet berhasil diregistrasi.');
        $this->assertSame(1, JobSheet::where('po_id', $po->id)->count());
    }

    public function test_e_f_existing_or_repeated_creation_is_rejected_and_stays_one(): void
    {
        $dpb = $this->user(User::ROLE_STAFF_DPB);
        $po = $this->po();
        $this->store($dpb, $po, ['job_sheet_number' => 'JS-10D-FIRST']);

        $this->store($dpb, $po)->assertRedirect(route('dpb.job-sheets.index'))->assertSessionHas('error', 'Job Sheet untuk Purchase Order ini sudah dibuat.');
        [$code, , , $error] = $this->storeWithStaleModel($dpb, PurchaseOrder::findOrFail($po->id));
        $this->assertSame([302, 'Job Sheet untuk Purchase Order ini sudah dibuat.'], [$code, $error]);
        $this->assertSame(['JS-10D-FIRST'], JobSheet::where('po_id', $po->id)->pluck('job_sheet_number')->all());
    }

    public function test_g_only_staff_dpb_may_create(): void
    {
        $po = $this->po();
        foreach ([User::ROLE_KETUA_DPB, User::ROLE_STAFF_PPC, User::ROLE_STAFF_LOGISTIK, User::ROLE_STAFF_FINANCE, User::ROLE_CUSTOMER] as $role) {
            $this->store($this->user($role), $po)->assertForbidden();
        }
        $this->app['auth']->forgetGuards();
        $this->post(route('dpb.job-sheets.store', $po), $this->payload())->assertRedirect(route('login'));
        $this->assertSame(0, JobSheet::count());
    }

    public function test_h_input_validation_is_unchanged(): void
    {
        $dpb = $this->user(User::ROLE_STAFF_DPB);
        $po = $this->po();

        $this->store($dpb, $po, ['job_sheet_number' => ''])->assertSessionHasErrors('job_sheet_number');
        $this->store($dpb, $po, ['pic' => ''])->assertSessionHasErrors('pic');
        $this->store($dpb, $po, ['delivery_date' => 'bukan-tanggal'])->assertSessionHasErrors('delivery_date');
        $this->assertSame(0, JobSheet::count());
    }

    public function test_j_unrelated_database_errors_are_not_hidden(): void
    {
        JobSheet::creating(function () {
            throw new QueryException('sqlite', 'insert into job_sheets', [], new \PDOException('simulated unrelated failure'));
        });
        $this->withoutExceptionHandling();

        $this->expectException(QueryException::class);
        $this->store($this->user(User::ROLE_STAFF_DPB), $this->po());
    }

    public function test_l_created_job_sheet_keeps_the_ppc_workflow(): void
    {
        $po = $this->po();
        $this->store($this->user(User::ROLE_STAFF_DPB), $po);
        $js = JobSheet::where('po_id', $po->id)->sole();

        $this->actingAs($this->user(User::ROLE_STAFF_PPC))->patch(route('ppc.job-sheets.status', $js), ['status' => 'in_progress', 'from' => 'pending'])->assertSessionHasNoErrors();
        $this->assertSame('in_progress', $js->fresh()->status);
        $this->assertSame(0, DB::table('delivery_orders')->count() + DB::table('outbound_pos')->count() + DB::table('invoices')->count());
    }
}
