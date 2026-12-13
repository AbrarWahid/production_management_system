<?php

namespace Tests\Feature;

use App\Models\DeliveryOrder;
use App\Models\Inquiry;
use App\Models\JobSheet;
use App\Models\OutboundPo;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\User;
use App\Models\Vendor;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 12G — vendor PO edits only while pending and unpaid, decided on the locked rows
 * (Job Sheet → vendor PO); Delivery Order `forwarding_instructions` stays optional (absent key → NULL).
 * Real races: tests/Concurrency/pgsql/vendor-po-lifecycle-race.php.
 */
class VendorPoLifecycleDoOptionalFieldTest extends TestCase
{
    use RefreshDatabase;

    private const PROCESSED = 'Purchase Order Vendor yang sudah diproses tidak dapat diubah.';

    private Vendor $vendor;

    protected function setUp(): void
    {
        parent::setUp();
        $this->vendor = Vendor::create(['name' => 'Vendor 12G']);
    }

    private function user(string $role): User
    {
        return User::factory()->create(['role' => $role]);
    }

    private function jobSheet(string $execution = 'outhouse', string $status = 'in_progress'): JobSheet
    {
        $inquiry = Inquiry::create(['customer_id' => $this->user(User::ROLE_CUSTOMER)->id, 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji 12G', 'details' => [], 'feasibility_status' => "feasible_$execution"]);
        $q = Quotation::create(['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-12G-'.uniqid(), 'products' => [], 'total_amount' => 1000, 'status' => 'approved']);
        $po = PurchaseOrder::create(['quotation_id' => $q->id, 'po_number' => 'PO-12G-'.uniqid(), 'issued_date' => '2026-12-13']);

        return JobSheet::create(['po_id' => $po->id, 'job_sheet_number' => 'JS-12G-'.uniqid(), 'execution_type' => $execution, 'status' => $status, 'delivery_date' => '2026-12-13']);
    }

    private function vendorPo(string $status = 'pending', string $payment = 'unpaid', ?string $number = null): OutboundPo
    {
        $js = $this->jobSheet('outhouse', $status === 'completed' ? 'completed' : 'in_progress');

        return OutboundPo::create(['job_sheet_id' => $js->id, 'vendor_id' => $this->vendor->id, 'po_number' => $number ?? 'VPO-12G-'.uniqid(), 'amount' => 1000, 'status' => $status, 'payment_status' => $payment]);
    }

    private function edit(OutboundPo $po, array $data = [], ?User $as = null)
    {
        return $this->actingAs($as ?? $this->user(User::ROLE_STAFF_LOGISTIK))->from('/logistik/outbound-pos')
            ->patch(route('logistik.outbound-pos.update', $po), $data + ['po_number' => 'VPO-12G-BARU', 'amount' => '2500.50']);
    }

    private function row(OutboundPo $po): array
    {
        return (array) DB::table('outbound_pos')->where('id', $po->id)->first();
    }

    // ── Vendor PO ──

    public function test_pending_edit_succeeds_and_keeps_status_and_payment(): void
    {
        $po = $this->vendorPo();
        $this->edit($po)->assertRedirect(route('logistik.outbound-pos.index'))->assertSessionHas('status', 'Outbound PO berhasil diperbarui.');
        $after = $po->fresh();
        $this->assertSame(['VPO-12G-BARU', '2500.50', 'pending', 'unpaid'], [$after->po_number, sprintf('%.2f', $after->amount), $after->status, $after->payment_status]);
    }

    public function test_completed_paid_and_inconsistent_paid_vendor_pos_are_refused_without_change(): void
    {
        foreach ([['completed', 'unpaid'], ['completed', 'paid'], ['pending', 'paid']] as [$status, $payment]) { // the last one cannot arise via the app
            $po = $this->vendorPo($status, $payment);
            $before = $this->row($po);
            $this->edit($po)->assertRedirect(route('logistik.outbound-pos.index'))->assertSessionHas('error', self::PROCESSED)->assertSessionMissing('status');
            $this->assertSame($before, $this->row($po), "$status/$payment unchanged");
        }
    }

    public function test_completion_after_route_binding_refuses_the_stale_edit(): void
    {
        $po = $this->vendorPo();
        $done = false;
        OutboundPo::retrieved(function (OutboundPo $bound) use ($po, &$done) { // completed (and paid) between binding and the locked re-read
            if (! $done && $bound->id === $po->id) {
                $done = true;
                DB::table('outbound_pos')->where('id', $po->id)->update(['status' => 'completed', 'payment_status' => 'paid']);
            }
        });
        $this->edit($po)->assertSessionHas('error', self::PROCESSED);
        $after = $po->fresh();
        $this->assertSame([$po->po_number, '1000.00', 'completed', 'paid'], [$after->po_number, sprintf('%.2f', $after->amount), $after->status, $after->payment_status]);
    }

    public function test_missing_vendor_po_is_a_controlled_response(): void
    {
        $po = $this->vendorPo();
        $other = $this->vendorPo();
        $before = $this->row($other);
        OutboundPo::retrieved(function (OutboundPo $bound) use ($po) {
            if ($bound->id === $po->id) {
                DB::table('outbound_pos')->where('id', $po->id)->delete();
            }
        });
        $this->edit($po)->assertRedirect(route('logistik.outbound-pos.index'))->assertSessionHas('error', 'Purchase Order Vendor sudah tidak tersedia.');
        $this->assertSame($before, $this->row($other));
    }

    public function test_authorization_validation_overflow_and_duplicate_numbers_are_unchanged(): void
    {
        $po = $this->vendorPo();
        $taken = $this->vendorPo(number: 'VPO-12G-TAKEN');
        $before = $this->row($po);
        foreach ([User::ROLE_KETUA_LOGISTIK, User::ROLE_STAFF_FINANCE, User::ROLE_CUSTOMER] as $role) {
            $this->edit($po, [], $this->user($role))->assertForbidden();
        }
        $this->edit($po, ['amount' => '10000000000000'])->assertSessionHasErrors(['amount' => 'The amount field must not be greater than 9999999999999.99.']);
        $this->edit($po, ['amount' => '-1', 'po_number' => ''])->assertSessionHasErrors(['amount', 'po_number']);
        $this->edit($po, ['po_number' => 'VPO-12G-TAKEN'])->assertSessionHasErrors(['po_number' => 'The po number has already been taken.']);
        $this->assertSame($before, $this->row($po));
        $this->assertSame('VPO-12G-TAKEN', $taken->fresh()->po_number);
    }

    public function test_number_taken_after_validation_is_still_the_12e_validation_error_without_partial_change(): void
    {
        $po = $this->vendorPo();
        $other = $this->vendorPo();
        $before = $this->row($po);
        $done = false;
        DB::listen(function (QueryExecuted $q) use (&$done, $other) {
            if (! $done && str_starts_with($q->sql, 'select count(*) as "aggregate" from "outbound_pos"')) {
                $done = true;
                DB::table('outbound_pos')->where('id', $other->id)->update(['po_number' => 'VPO-12G-SAMA']);
            }
        });
        $this->edit($po, ['po_number' => 'VPO-12G-SAMA'])->assertSessionHasErrors(['po_number' => 'The po number has already been taken.'])->assertSessionHasInput('po_number', 'VPO-12G-SAMA');
        $this->assertSame($before, $this->row($po));
    }

    // ── Delivery Order forwarding_instructions ──

    private function doPayload(array $field): array
    {
        return $field + ['do_number' => 'DO'.date('y').'.'.random_int(1000, 9999), 'delivery_date' => '2026-12-20', 'quantity' => '1 unit', 'description' => 'Poros'];
    }

    public function test_delivery_order_create_matrix(): void
    {
        $logistik = $this->user(User::ROLE_STAFF_LOGISTIK);
        $cases = ['valid' => [['forwarding_instructions' => 'Kirim pagi hari'], 'Kirim pagi hari'], 'empty' => [['forwarding_instructions' => ''], null],
            'null' => [['forwarding_instructions' => null], null], 'missing' => [[], null]];
        foreach ($cases as $label => [$field, $expected]) {
            $js = $this->jobSheet('inhouse', 'completed');
            $this->actingAs($logistik)->post(route('logistik.delivery-orders.store', $js), $this->doPayload($field))
                ->assertRedirect(route('logistik.delivery-orders.index'))->assertSessionHas('status', 'Delivery Order berhasil diterbitkan.');
            $this->assertSame($expected, DeliveryOrder::where('job_sheet_id', $js->id)->sole()->forwarding_instructions, $label);
        }
        $js = $this->jobSheet('inhouse', 'completed');
        $this->actingAs($logistik)->post(route('logistik.delivery-orders.store', $js), $this->doPayload(['forwarding_instructions' => ['x']]))
            ->assertSessionHasErrors(['forwarding_instructions' => 'The forwarding instructions field must be a string.']);
        $this->assertSame([0, 'completed'], [DeliveryOrder::where('job_sheet_id', $js->id)->count(), $js->fresh()->status]);
    }

    public function test_delivery_order_update_matrix(): void
    {
        $logistik = $this->user(User::ROLE_STAFF_LOGISTIK);
        $do = DeliveryOrder::create(['job_sheet_id' => $this->jobSheet('inhouse', 'completed')->id, 'do_number' => 'DO-12G-U', 'delivery_date' => '2026-12-13', 'status' => 'delivered',
            'quantity' => '1', 'description' => 'Uji', 'forwarding_instructions' => 'Lama']);
        $cases = ['valid' => [['forwarding_instructions' => 'Baru'], 'Baru'], 'empty' => [['forwarding_instructions' => ''], null],
            'null' => [['forwarding_instructions' => null], null], 'missing' => [[], null]];
        foreach ($cases as $label => [$field, $expected]) {
            DB::table('delivery_orders')->where('id', $do->id)->update(['forwarding_instructions' => 'Lama']);
            $this->actingAs($logistik)->patch(route('logistik.delivery-orders.update', $do), $field + ['delivery_date' => '2026-12-21'])
                ->assertSessionHas('status', 'Delivery Order berhasil diperbarui.');
            $this->assertSame([$expected, 'DO-12G-U'], [$do->fresh()->forwarding_instructions, $do->fresh()->do_number], $label);
        }
        DB::table('delivery_orders')->where('id', $do->id)->update(['forwarding_instructions' => 'Lama']);
        $this->actingAs($logistik)->from('/logistik/delivery-orders')->patch(route('logistik.delivery-orders.update', $do), ['forwarding_instructions' => ['x'], 'delivery_date' => '2026-12-21'])
            ->assertSessionHasErrors('forwarding_instructions');
        $this->assertSame('Lama', $do->fresh()->forwarding_instructions);
    }
}
