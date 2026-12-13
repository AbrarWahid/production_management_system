<?php

namespace Tests\Feature;

use App\Models\Inquiry;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 11B — DPB quotation edit (E4) locks the quotation and decides on the locked row, so a stale
 * edit form cannot rewrite a quotation the customer has meanwhile approved. Real lock races:
 * tests/Concurrency/pgsql/quotation-edit-race.php.
 */
class DpbQuotationEditRaceTest extends TestCase
{
    use RefreshDatabase;

    private const BLOCKED = 'Quotation yang sudah disetujui tidak dapat diubah.';

    private function user(string $role): User
    {
        return User::factory()->create(['role' => $role]);
    }

    private function quotation(string $status = 'pending_customer_approval', ?User $customer = null): Quotation
    {
        $inquiry = Inquiry::create(['customer_id' => ($customer ?? $this->user(User::ROLE_CUSTOMER))->id, 'request_type' => 'Produksi Rekayasa',
            'description' => 'Uji 11B', 'details' => [], 'feasibility_status' => 'feasible_inhouse']);

        return Quotation::create(['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-11B-'.uniqid(), 'notes' => 'awal', 'payment_terms' => 'DP 30%',
            'products' => [['name' => 'Poros', 'quantity' => 1, 'material' => 'S45C', 'unit_price' => 1000000, 'total_price' => 1000000]],
            'total_amount' => 1000000, 'status' => $status, 'rejection_reason' => $status === 'rejected' ? 'Terlalu mahal' : null]);
    }

    private function payload(Quotation $q, array $overrides = []): array
    {
        return array_merge(['quotation_number' => $q->quotation_number, 'notes' => 'revisi', 'payment_terms' => 'Lunas',
            'products' => [['name' => 'Poros revisi', 'quantity' => 2, 'material' => null, 'unit_price' => 750000, 'total_price' => 1500000]]], $overrides);
    }

    private function edit(User $as, Quotation $q, array $overrides = [])
    {
        return $this->actingAs($as)->patch(route('dpb.quotations.update', $q), $this->payload($q, $overrides));
    }

    /** Full quotation row plus its customer POs: what must not change when an edit is refused. */
    private function snapshot(Quotation $q): array
    {
        return [(array) DB::table('quotations')->where('id', $q->id)->first(), DB::table('purchase_orders')->where('quotation_id', $q->id)->get()->map(fn ($r) => (array) $r)->all()];
    }

    /** Runs $mutate once, right after route-model binding loaded the quotation (before the locked re-read). */
    private function afterBinding(callable $mutate): void
    {
        $done = false;
        Quotation::retrieved(function (Quotation $bound) use (&$done, $mutate) {
            if (! $done) {
                $done = true;
                $mutate($bound);
            }
        });
    }

    private function approveDirectly(Quotation $q): void
    {
        DB::table('quotations')->where('id', $q->id)->update(['status' => 'approved']);
        DB::table('purchase_orders')->insert(['quotation_id' => $q->id, 'po_number' => 'PO-11B-'.$q->id, 'issued_date' => '2026-12-13', 'created_at' => now(), 'updated_at' => now()]);
    }

    public function test_a_i_pending_edit_saves_all_fields_and_the_same_total_formula(): void
    {
        $q = $this->quotation();
        $this->edit($this->user(User::ROLE_STAFF_DPB), $q, ['quotation_number' => 'Q-11B-BARU', 'products' => [
            ['name' => 'Flange', 'quantity' => 3, 'material' => 'SS304', 'unit_price' => 3333.33, 'total_price' => 9999.99],
            ['name' => 'Baut', 'quantity' => 10, 'material' => null, 'unit_price' => 1250.5, 'total_price' => 12505],
        ]])->assertRedirect(route('dpb.quotations.index'))->assertSessionHas('status', 'Quotation berhasil diperbarui.');

        $after = $q->fresh();
        $this->assertSame(['Q-11B-BARU', 'pending_customer_approval', '22504.99', 'revisi', 'Lunas', null], [$after->quotation_number, $after->status, (string) $after->total_amount, $after->notes, $after->payment_terms, $after->rejection_reason]);
        $this->assertSame(['Flange', 'Baut'], array_column($after->products, 'name'));
    }

    public function test_rejected_quotation_revision_is_resubmitted_as_before(): void
    {
        $q = $this->quotation('rejected');
        $this->edit($this->user(User::ROLE_STAFF_DPB), $q)->assertSessionHas('status', 'Revisi Quotation berhasil disimpan dan dikirim ulang ke Customer.');
        $this->assertSame(['pending_customer_approval', null, '1500000.00'], [$q->fresh()->status, $q->fresh()->rejection_reason, (string) $q->fresh()->total_amount]);
    }

    public function test_b_j_quotation_approved_before_the_request_is_refused_and_unchanged(): void
    {
        $q = $this->quotation();
        $this->approveDirectly($q);
        $before = $this->snapshot($q);

        $this->edit($this->user(User::ROLE_STAFF_DPB), $q)->assertRedirect(route('dpb.quotations.index'))->assertSessionHas('error', self::BLOCKED);
        $this->assertSame($before, $this->snapshot($q));
    }

    public function test_c_j_approved_after_binding_is_refused_on_the_locked_row_and_unchanged(): void
    {
        $q = $this->quotation();
        $this->afterBinding(fn (Quotation $bound) => $this->approveDirectly($bound)); // bound model still says pending

        $this->edit($this->user(User::ROLE_STAFF_DPB), $q)->assertRedirect(route('dpb.quotations.index'))->assertSessionHas('error', self::BLOCKED)->assertSessionMissing('status');

        $after = $q->fresh();
        $this->assertSame(['approved', '1000000.00', 'Poros', 'awal', 'DP 30%'], [$after->status, (string) $after->total_amount, $after->products[0]['name'], $after->notes, $after->payment_terms]);
        $this->assertSame(1, PurchaseOrder::where('quotation_id', $q->id)->count());
    }

    public function test_d_j_pending_quotation_that_already_has_a_po_is_refused_and_unchanged(): void
    {
        // Same rule as customer approval (10B) and destroy (8B): a PO means the quotation was processed.
        $q = $this->quotation();
        DB::table('purchase_orders')->insert(['quotation_id' => $q->id, 'po_number' => 'PO-11B-D', 'issued_date' => '2026-12-13', 'created_at' => now(), 'updated_at' => now()]);
        $before = $this->snapshot($q);

        $this->edit($this->user(User::ROLE_STAFF_DPB), $q)->assertSessionHas('error', self::BLOCKED);
        $this->assertSame($before, $this->snapshot($q));
    }

    public function test_e_deleted_before_binding_is_404_and_after_binding_is_a_controlled_redirect(): void
    {
        $dpb = $this->user(User::ROLE_STAFF_DPB);
        $gone = $this->quotation();
        DB::table('quotations')->where('id', $gone->id)->delete();
        $this->edit($dpb, $gone)->assertNotFound();

        $q = $this->quotation();
        $this->afterBinding(fn (Quotation $bound) => DB::table('quotations')->where('id', $bound->id)->delete());
        $this->edit($dpb, $q)->assertRedirect(route('dpb.quotations.index'))->assertSessionHas('error', 'Quotation sudah tidak tersedia.');
        $this->assertSame(0, Quotation::count());
    }

    public function test_f_only_staff_dpb_may_edit(): void
    {
        $q = $this->quotation();
        $before = $this->snapshot($q);
        foreach ([User::ROLE_KETUA_DPB, User::ROLE_STAFF_FINANCE, User::ROLE_STAFF_PPC, User::ROLE_STAFF_LOGISTIK, User::ROLE_CUSTOMER] as $role) {
            $this->edit($this->user($role), $q)->assertForbidden();
        }
        $this->app['auth']->forgetGuards();
        $this->patch(route('dpb.quotations.update', $q), $this->payload($q))->assertRedirect(route('login'));
        $this->assertSame($before, $this->snapshot($q));
    }

    public function test_g_h_validation_and_product_verification_are_unchanged(): void
    {
        $dpb = $this->user(User::ROLE_STAFF_DPB);
        $q = $this->quotation();
        $taken = $this->quotation()->quotation_number;
        $before = $this->snapshot($q);

        $this->edit($dpb, $q, ['quotation_number' => ''])->assertSessionHasErrors('quotation_number');
        $this->edit($dpb, $q, ['quotation_number' => $taken])->assertSessionHasErrors('quotation_number');
        $this->edit($dpb, $q, ['products' => []])->assertSessionHasErrors('products');
        $this->edit($dpb, $q, ['products' => [['name' => 'X', 'quantity' => 0, 'unit_price' => 1, 'total_price' => 0]]])->assertSessionHasErrors('products.0.quantity');
        $this->edit($dpb, $q, ['products' => [['name' => 'X', 'quantity' => 2, 'unit_price' => 750000, 'total_price' => 1000000]]])
            ->assertSessionHasErrors(['products.0.total_price' => 'Total baris harus sama dengan Qty × Harga Satuan. Muat ulang halaman.']);
        $this->assertSame($before, $this->snapshot($q));
    }

    public function test_k_unrelated_database_errors_are_not_hidden_and_roll_back(): void
    {
        $q = $this->quotation();
        $before = $this->snapshot($q);
        Quotation::updating(function (Quotation $quotation) {
            $quotation->status = null; // real NOT NULL violation, unrelated to the edit rules
        });
        $this->withoutExceptionHandling();

        try {
            $this->edit($this->user(User::ROLE_STAFF_DPB), $q);
            $this->fail('Expected the NOT NULL constraint to reject the update');
        } catch (QueryException $e) {
            $this->assertSame('23000', $e->errorInfo[0]);
        }
        $this->assertSame($before, $this->snapshot($q));
    }

    public function test_l_customer_approval_after_a_pending_edit_still_works_and_keeps_the_edited_lines(): void
    {
        $customer = $this->user(User::ROLE_CUSTOMER);
        $q = $this->quotation(customer: $customer);
        $this->edit($this->user(User::ROLE_STAFF_DPB), $q)->assertSessionHas('status', 'Quotation berhasil diperbarui.');

        $this->actingAs($customer)->post(route('quotations.status', $q), ['status' => 'approved', 'po_number' => 'PO-11B-L'])
            ->assertRedirect(route('purchase-orders.index'));
        $this->assertSame(['approved', '1500000.00', 'Poros revisi'], [$q->fresh()->status, (string) $q->fresh()->total_amount, $q->fresh()->products[0]['name']]);
        $this->assertSame(['PO-11B-L'], PurchaseOrder::where('quotation_id', $q->id)->pluck('po_number')->all());

        $this->edit($this->user(User::ROLE_STAFF_DPB), $q->fresh())->assertSessionHas('error', self::BLOCKED);
        $this->assertSame('1500000.00', (string) $q->fresh()->total_amount);
    }
}
