<?php

namespace Tests\Feature;

use App\Models\Inquiry;
use App\Models\JobSheet;
use App\Models\OutboundPo;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\User;
use App\Models\Vendor;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PDOException;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 12E — a user-entered vendor PO number or edited quotation number taken by a concurrent request
 * after validation becomes the normal `unique` validation error (input kept, nothing changed, number never altered or
 * retried); other errors surface unchanged. Real races: tests/Concurrency/pgsql/manual-number-race.php.
 */
class ManualNumberConflictTest extends TestCase
{
    use RefreshDatabase;

    private Vendor $vendor;

    protected function setUp(): void
    {
        parent::setUp();
        $this->vendor = Vendor::create(['name' => 'Vendor 12E']);
    }

    private function user(string $role): User
    {
        return User::factory()->create(['role' => $role]);
    }

    private function quotation(string $status = 'pending_customer_approval'): Quotation
    {
        $inquiry = Inquiry::create(['customer_id' => $this->user(User::ROLE_CUSTOMER)->id, 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji 12E', 'details' => [], 'feasibility_status' => 'feasible_outhouse']);

        return Quotation::create(['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-12E-'.uniqid(), 'total_amount' => 1000, 'status' => $status,
            'products' => [['name' => 'Poros', 'quantity' => 1, 'material' => null, 'unit_price' => 1000, 'total_price' => 1000]]]);
    }

    private function jobSheet(): JobSheet
    {
        $po = PurchaseOrder::create(['quotation_id' => $this->quotation('approved')->id, 'po_number' => 'PO-12E-'.uniqid(), 'issued_date' => '2026-12-13']);

        return JobSheet::create(['po_id' => $po->id, 'job_sheet_number' => 'JS-12E-'.uniqid(), 'execution_type' => 'outhouse', 'status' => 'pending', 'delivery_date' => '2026-12-13']);
    }

    private function vendorPo(string $number): OutboundPo
    {
        $js = $this->jobSheet();
        $js->update(['status' => 'in_progress']);

        return OutboundPo::create(['job_sheet_id' => $js->id, 'vendor_id' => $this->vendor->id, 'po_number' => $number, 'amount' => 1000, 'status' => 'pending']);
    }

    /** Runs $commit once, right after this request's `unique` validation query on $table (a competitor committing). */
    private function afterUniqueCheck(string $table, callable $commit): void
    {
        $done = false;
        DB::listen(function (QueryExecuted $q) use (&$done, $table, $commit) {
            if (! $done && str_starts_with($q->sql, "select count(*) as \"aggregate\" from \"$table\"")) {
                $done = true;
                $commit();
            }
        });
    }

    private function otherConflict(string $target): QueryException
    {
        $pdo = new PDOException("SQLSTATE[23000]: Integrity constraint violation: 19 UNIQUE constraint failed: $target");
        $pdo->errorInfo = ['23000', 19, "UNIQUE constraint failed: $target"];

        return new QueryException('sqlite', 'write', [], $pdo);
    }

    private function storeVendorPo(JobSheet $js, string $number, ?User $as = null)
    {
        return $this->actingAs($as ?? $this->user(User::ROLE_STAFF_LOGISTIK))->from('/logistik/outbound-pos')
            ->post(route('logistik.outbound-pos.store', $js), ['vendor_id' => $this->vendor->id, 'po_number' => $number, 'amount' => '1500.50']);
    }

    private function updateVendorPo(OutboundPo $po, string $number, ?User $as = null)
    {
        return $this->actingAs($as ?? $this->user(User::ROLE_STAFF_LOGISTIK))->from('/logistik/outbound-pos')
            ->patch(route('logistik.outbound-pos.update', $po), ['po_number' => $number, 'amount' => '2500']);
    }

    private function updateQuotation(Quotation $q, string $number, ?User $as = null)
    {
        return $this->actingAs($as ?? $this->user(User::ROLE_STAFF_DPB))->from(route('dpb.quotations.edit', $q))->patch(route('dpb.quotations.update', $q), [
            'quotation_number' => $number, 'products' => [['name' => 'Flange', 'quantity' => 3, 'material' => null, 'unit_price' => 250, 'total_price' => 750]], 'notes' => 'baru']);
    }

    private function row(string $table, int $id): array
    {
        return (array) DB::table($table)->where('id', $id)->first();
    }

    public function test_a_b_e_normal_create_and_updates_are_unchanged(): void
    {
        $js = $this->jobSheet();
        $this->storeVendorPo($js, 'VPO-12E-A')->assertSessionHas('status');
        $this->assertSame(['VPO-12E-A', 'in_progress'], [$js->outboundPo->po_number, $js->fresh()->status]);

        $this->updateVendorPo($js->outboundPo, 'VPO-12E-B')->assertSessionHas('status', 'Outbound PO berhasil diperbarui.');
        $this->assertSame('VPO-12E-B', $js->outboundPo->fresh()->po_number);

        $q = $this->quotation();
        $this->updateQuotation($q, 'Q26.0777')->assertSessionHas('status', 'Quotation berhasil diperbarui.');
        $this->assertSame(['Q26.0777', '750.00'], [$q->fresh()->quotation_number, sprintf('%.2f', $q->fresh()->total_amount)]);
    }

    public function test_c_h_i_vendor_po_number_taken_after_validation_is_a_validation_error_without_partial_change(): void
    {
        $js = $this->jobSheet();
        $before = $this->row('job_sheets', $js->id);
        $this->afterUniqueCheck('outbound_pos', fn () => $this->vendorPo('VPO-12E-SAMA'));

        $this->storeVendorPo($js, 'VPO-12E-SAMA')->assertRedirect('/logistik/outbound-pos')
            ->assertSessionHasErrors(['po_number' => 'The po number has already been taken.'])->assertSessionHasInput('po_number', 'VPO-12E-SAMA');
        $this->assertSame($before, $this->row('job_sheets', $js->id)); // job sheet stays pending
        $this->assertSame([0, 1], [OutboundPo::where('job_sheet_id', $js->id)->count(), OutboundPo::where('po_number', 'VPO-12E-SAMA')->count()]);
    }

    public function test_d_h_i_vendor_po_update_to_a_number_taken_after_validation_is_a_validation_error(): void
    {
        $mine = $this->vendorPo('VPO-12E-MINE');
        $other = $this->vendorPo('VPO-12E-OTHER');
        $before = $this->row('outbound_pos', $mine->id);
        $this->afterUniqueCheck('outbound_pos', fn () => DB::table('outbound_pos')->where('id', $other->id)->update(['po_number' => 'VPO-12E-SAMA']));

        $this->updateVendorPo($mine, 'VPO-12E-SAMA')->assertSessionHasErrors(['po_number' => 'The po number has already been taken.'])->assertSessionHasInput('po_number', 'VPO-12E-SAMA');
        $this->assertSame($before, $this->row('outbound_pos', $mine->id));
    }

    public function test_f_h_i_quotation_edit_to_a_number_taken_after_validation_is_a_validation_error(): void
    {
        $mine = $this->quotation();
        $other = $this->quotation('rejected');
        $before = $this->row('quotations', $mine->id);
        $this->afterUniqueCheck('quotations', fn () => DB::table('quotations')->where('id', $other->id)->update(['quotation_number' => 'Q26.0888']));

        $this->updateQuotation($mine, 'Q26.0888')->assertRedirect(route('dpb.quotations.edit', $mine))
            ->assertSessionHasErrors(['quotation_number' => 'The quotation number has already been taken.'])->assertSessionHasInput('quotation_number', 'Q26.0888');
        $this->assertSame($before, $this->row('quotations', $mine->id)); // products, total, status unchanged
    }

    public function test_g_other_unique_violations_are_not_mapped(): void
    {
        $js = $this->jobSheet();
        $before = $this->row('job_sheets', $js->id);
        // CP12J: outbound_pos.job_sheet_id is now the approved one-to-one constraint (mapped); use a still-unrelated target.
        OutboundPo::creating(fn () => throw $this->otherConflict('outbound_pos.vendor_id'));
        $q = $this->quotation();
        $qBefore = $this->row('quotations', $q->id);
        Quotation::updating(fn () => throw $this->otherConflict('quotations.inquiry_id'));
        $this->withoutExceptionHandling();

        foreach ([fn () => $this->storeVendorPo($js, 'VPO-12E-G'), fn () => $this->updateQuotation($q, 'Q26.0999')] as $i => $call) {
            try {
                $call();
                $this->fail("call $i: expected the unrelated violation to surface");
            } catch (QueryException $e) {
                $this->assertStringContainsString($i === 0 ? 'outbound_pos.vendor_id' : 'quotations.inquiry_id', $e->getMessage());
            }
        }
        $this->assertSame([$before, $qBefore, 0], [$this->row('job_sheets', $js->id), $this->row('quotations', $q->id), OutboundPo::count()]);
    }

    public function test_k_l_approved_quotation_stays_immutable_and_guards_hold(): void
    {
        $approved = $this->quotation('approved');
        $before = $this->row('quotations', $approved->id);
        $this->updateQuotation($approved, 'Q26.0555')->assertSessionHas('error', 'Quotation yang sudah disetujui tidak dapat diubah.');
        $this->assertSame($before, $this->row('quotations', $approved->id));

        $js = $this->jobSheet();
        $this->storeVendorPo($js, 'VPO-12E-L', $this->user(User::ROLE_KETUA_LOGISTIK))->assertForbidden();
        $po = $this->vendorPo('VPO-12E-L2');
        $this->updateVendorPo($po, 'VPO-12E-L3', $this->user(User::ROLE_STAFF_FINANCE))->assertForbidden();
        $this->updateQuotation($this->quotation(), 'Q26.0556', $this->user(User::ROLE_KETUA_DPB))->assertForbidden();
        $this->storeVendorPo($js, 'VPO-12E-L2')->assertSessionHasErrors(['po_number' => 'The po number has already been taken.']); // normal rule still first
        $this->assertSame([0, 'VPO-12E-L2'], [OutboundPo::where('job_sheet_id', $js->id)->count(), $po->fresh()->po_number]);
    }
}
