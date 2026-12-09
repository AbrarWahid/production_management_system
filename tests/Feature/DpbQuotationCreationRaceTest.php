<?php

namespace Tests\Feature;

use App\Http\Controllers\DpbQuotationController;
use App\Models\Inquiry;
use App\Models\Quotation;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 10C — DPB quotation creation locks the parent Inquiry and decides on the locked row.
 * A deleted Inquiry yields a controlled response; concurrent creations produce one Quotation. Real lock races:
 * tests/Concurrency/pgsql/quotation-creation-race.php.
 */
class DpbQuotationCreationRaceTest extends TestCase
{
    use RefreshDatabase;

    private function user(string $role): User
    {
        return User::create(['name' => $role, 'email' => "$role.".uniqid().'@polman.test', 'password' => bcrypt('x'), 'role' => $role]);
    }

    private function inquiry(string $status = 'feasible_inhouse'): Inquiry
    {
        return Inquiry::create(['customer_id' => $this->user(User::ROLE_CUSTOMER)->id, 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji 10C', 'details' => [], 'feasibility_status' => $status]);
    }

    private function payload(array $overrides = []): array
    {
        return array_merge(['quotation_number' => 'Q-10C-'.uniqid(), 'products' => [['name' => 'Poros', 'quantity' => 2, 'material' => 'S45C', 'unit_price' => 5000, 'total_price' => 10000]], 'notes' => null, 'payment_terms' => null], $overrides);
    }

    private function store(User $as, Inquiry $inquiry, array $overrides = [])
    {
        return $this->actingAs($as)->post(route('dpb.quotations.store', $inquiry), $this->payload($overrides));
    }

    /** Runs the controller with a route-bound Inquiry that is stale by the time the request runs. */
    private function storeWithStaleModel(User $as, Inquiry $stale): array
    {
        $request = Request::create('/', 'POST', $this->payload());
        $request->setLaravelSession($session = $this->app['session']->driver('array'));
        $session->flush();
        $request->setUserResolver(fn () => $as);
        $this->app->instance('request', $request);
        $this->actingAs($as);
        $response = app(DpbQuotationController::class)->store($request, $stale);

        return [$response->getStatusCode(), $response->headers->get('Location'), $session->get('status'), $session->get('error')];
    }

    public function test_a_valid_creation_makes_one_pending_quotation(): void
    {
        $inquiry = $this->inquiry();

        $this->store($this->user(User::ROLE_STAFF_DPB), $inquiry, ['quotation_number' => 'Q-10C-A'])
            ->assertRedirect(route('dpb.quotations.index'))->assertSessionHas('status', 'Quotation berhasil dikirim ke Customer.');
        $q = Quotation::where('inquiry_id', $inquiry->id)->sole();
        $this->assertSame(['Q-10C-A', 'pending_customer_approval', '10000.00'], [$q->quotation_number, $q->status, (string) $q->total_amount]);
    }

    public function test_b_inquiry_deleted_before_route_binding_is_a_404(): void
    {
        $inquiry = $this->inquiry();
        DB::table('inquiries')->where('id', $inquiry->id)->delete();

        $this->store($this->user(User::ROLE_STAFF_DPB), $inquiry)->assertNotFound();
        $this->assertSame(0, Quotation::count());
    }

    public function test_c_i_inquiry_deleted_after_binding_is_a_controlled_redirect_and_creates_nothing(): void
    {
        $inquiry = $this->inquiry();
        $stale = Inquiry::findOrFail($inquiry->id);
        DB::table('inquiries')->where('id', $inquiry->id)->delete(); // legitimate R2 delete between binding and lock

        [$code, $location, $status, $error] = $this->storeWithStaleModel($this->user(User::ROLE_STAFF_DPB), $stale);

        $this->assertSame([302, route('dpb.quotations.index'), null, 'Inquiry sudah tidak tersedia.'], [$code, $location, $status, $error]);
        $this->assertSame(0, Quotation::count());
    }

    public function test_d_store_has_no_feasibility_status_rule_today_and_keeps_that_behaviour(): void
    {
        // Characterisation (CP10C finding): store() never checked feasibility_status (only index() lists
        // feasible inquiries). The fix keeps business rules identical, so a rejected Inquiry is still accepted.
        $inquiry = $this->inquiry('rejected');

        $this->store($this->user(User::ROLE_STAFF_DPB), $inquiry)->assertSessionHas('status', 'Quotation berhasil dikirim ke Customer.');
        $this->assertSame(1, Quotation::where('inquiry_id', $inquiry->id)->count());
    }

    public function test_e_f_existing_or_repeated_creation_is_rejected_and_stays_one(): void
    {
        $dpb = $this->user(User::ROLE_STAFF_DPB);
        $inquiry = $this->inquiry();
        $this->store($dpb, $inquiry);

        $this->store($dpb, $inquiry)->assertRedirect(route('dpb.quotations.index'))->assertSessionHas('error', 'Quotation untuk Inquiry ini sudah dibuat.');
        [$code, , , $error] = $this->storeWithStaleModel($dpb, Inquiry::findOrFail($inquiry->id));
        $this->assertSame([302, 'Quotation untuk Inquiry ini sudah dibuat.'], [$code, $error]);
        $this->assertSame(1, Quotation::where('inquiry_id', $inquiry->id)->count());
    }

    public function test_g_only_staff_dpb_may_create(): void
    {
        $inquiry = $this->inquiry();
        foreach ([User::ROLE_KETUA_DPB, User::ROLE_STAFF_FINANCE, User::ROLE_STAFF_LOGISTIK, User::ROLE_CUSTOMER] as $role) {
            $this->store($this->user($role), $inquiry)->assertForbidden();
        }
        $this->app['auth']->forgetGuards(); // guest request: drop the user acted as above
        $this->post(route('dpb.quotations.store', $inquiry), $this->payload())->assertRedirect(route('login'));
        $this->assertSame(0, Quotation::count());
    }

    public function test_h_input_validation_is_unchanged(): void
    {
        $dpb = $this->user(User::ROLE_STAFF_DPB);
        $inquiry = $this->inquiry();

        $this->store($dpb, $inquiry, ['products' => []])->assertSessionHasErrors('products');
        $this->store($dpb, $inquiry, ['quotation_number' => ''])->assertSessionHasErrors('quotation_number');
        $this->store($dpb, $inquiry, ['products' => [['name' => 'X', 'quantity' => 0, 'unit_price' => 1, 'total_price' => 0]]])->assertSessionHasErrors('products.0.quantity');
        $this->assertSame(0, Quotation::count());
    }

    public function test_j_unrelated_database_errors_are_not_hidden(): void
    {
        Quotation::creating(function () {
            throw new QueryException('sqlite', 'insert into quotations', [], new \PDOException('simulated unrelated failure'));
        });
        $this->withoutExceptionHandling();

        $this->expectException(QueryException::class);
        $this->store($this->user(User::ROLE_STAFF_DPB), $this->inquiry());
    }
}
