<?php

namespace Tests\Feature;

use App\Models\JobSheet;
use App\Models\OutboundPo;
use App\Models\User;
use App\Models\Vendor;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** Phase 9 · Checkpoint 3B — Logistik vendor PO ↔ outhouse Job Sheet status integrity. */
class LogistikTransitionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(E2EBaselineSeeder::class);
    }

    private function staff(): User
    {
        return User::where('email', 'staff.logistik@polman.com')->firstOrFail();
    }

    private function complete(OutboundPo $po, array $payload = ['status' => 'completed'], ?User $user = null)
    {
        return $this->actingAs($user ?? $this->staff())->from('/logistik/outbound-pos')->patch(route('logistik.outbound-pos.status', $po), $payload);
    }

    private function pendingPo(): OutboundPo
    {
        return OutboundPo::where('status', 'pending')->firstOrFail();
    }

    private function snapshot(OutboundPo $po): array
    {
        return [$po->fresh()->status, $po->jobSheet->fresh()->status];
    }

    public function test_completing_a_pending_vendor_po_completes_the_outhouse_job_sheet(): void
    {
        $po = $this->pendingPo();
        $this->assertSame(['pending', 'in_progress'], $this->snapshot($po));

        $this->complete($po)->assertSessionHasNoErrors()->assertSessionHas('status');

        $this->assertSame(['completed', 'completed'], $this->snapshot($po));
    }

    #[DataProvider('rejectedPayloads')]
    public function test_vendor_po_cannot_be_reopened_or_set_back_to_pending(array $payload, bool $completeFirst): void
    {
        $po = $this->pendingPo();
        if ($completeFirst) {
            $this->complete($po)->assertSessionHasNoErrors();
        }
        $before = $this->snapshot($po);

        $this->complete($po, $payload)->assertSessionHasErrors('status');

        $this->assertSame($before, $this->snapshot($po));
    }

    public static function rejectedPayloads(): array
    {
        return [
            'pending → pending' => [['status' => 'pending'], false],
            'completed → pending (buka ulang)' => [['status' => 'pending'], true],
            'completed → completed (berulang)' => [['status' => 'completed'], true],
            'status tidak dikenal' => [['status' => 'in_progress'], false],
            'tanpa status' => [[], false],
        ];
    }

    public function test_vendor_po_attached_to_an_inhouse_job_sheet_is_rejected(): void
    {
        $po = $this->pendingPo();
        $inhouse = JobSheet::where('execution_type', 'inhouse')->where('status', 'in_progress')->firstOrFail();
        $po->forceFill(['job_sheet_id' => $inhouse->id])->save();

        $this->complete($po)->assertSessionHasErrors('status');

        $this->assertSame('pending', $po->fresh()->status);
        $this->assertSame('in_progress', $inhouse->fresh()->status);
    }

    public function test_completion_is_rejected_when_the_job_sheet_is_not_in_progress_and_nothing_partial_is_saved(): void
    {
        $po = $this->pendingPo();
        $po->jobSheet->update(['status' => 'completed']);

        $this->complete($po)->assertSessionHasErrors('status');

        $this->assertSame(['pending', 'completed'], $this->snapshot($po), 'PO vendor tidak ikut berubah (rollback)');
    }

    #[DataProvider('unauthorised')]
    public function test_roles_without_permission_are_forbidden(string $email): void
    {
        $po = $this->pendingPo();

        $this->complete($po, ['status' => 'completed'], User::where('email', $email)->firstOrFail())->assertForbidden();

        $this->assertSame(['pending', 'in_progress'], $this->snapshot($po));
    }

    public static function unauthorised(): array
    {
        return ['ketua logistik' => ['ketua.logistik@polman.com'], 'staff ppc' => ['staff.ppc@polman.com'], 'customer' => ['customer@polman.com']];
    }

    // ── Vendor PO creation ──

    private function storePo(JobSheet $jobSheet, string $number = 'VPO-UJI-1')
    {
        return $this->actingAs($this->staff())->post(route('logistik.outbound-pos.store', $jobSheet), [
            'vendor_id' => Vendor::firstOrFail()->id, 'po_number' => $number, 'amount' => 1000000,
        ]);
    }

    public function test_vendor_po_creation_moves_a_pending_outhouse_job_sheet_to_in_progress_once(): void
    {
        $jobSheet = JobSheet::where('execution_type', 'outhouse')->where('status', 'pending')->whereDoesntHave('outboundPo')->firstOrFail();

        $this->storePo($jobSheet)->assertSessionHas('status');
        $this->assertSame('in_progress', $jobSheet->fresh()->status);

        $this->storePo($jobSheet, 'VPO-UJI-2')->assertSessionHas('error');
        $this->assertSame(1, OutboundPo::where('job_sheet_id', $jobSheet->id)->count());
    }

    public function test_vendor_po_cannot_be_created_for_inhouse_or_completed_job_sheets(): void
    {
        $inhouse = JobSheet::where('execution_type', 'inhouse')->where('status', 'pending')->firstOrFail();
        $this->storePo($inhouse)->assertSessionHas('error', 'PO Vendor hanya dapat diterbitkan untuk Job Sheet outhouse.');
        $this->assertSame('pending', $inhouse->fresh()->status);

        $outhouse = JobSheet::where('execution_type', 'outhouse')->where('status', 'pending')->whereDoesntHave('outboundPo')->firstOrFail();
        $outhouse->update(['status' => 'completed']);
        $this->storePo($outhouse)->assertSessionHas('error', 'Job Sheet yang sudah selesai tidak dapat diproses ulang.');

        $this->assertSame(0, OutboundPo::whereIn('job_sheet_id', [$inhouse->id, $outhouse->id])->count());
    }

    // ── Checkpoint 3C: verified exceptions ──

    public function test_anomalous_in_progress_outhouse_job_sheet_without_vendor_po_can_be_recovered_without_status_change(): void
    {
        $jobSheet = JobSheet::where('execution_type', 'outhouse')->where('status', 'pending')->whereDoesntHave('outboundPo')->firstOrFail();
        $jobSheet->update(['status' => 'in_progress']); // legacy anomaly (e.g. pre-CP3 PPC direct request)

        $this->storePo($jobSheet)->assertSessionHas('status');
        $this->storePo($jobSheet, 'VPO-UJI-2')->assertSessionHas('error');

        $this->assertSame('in_progress', $jobSheet->fresh()->status, 'status tidak berubah secara tidak sah');
        $this->assertSame(1, OutboundPo::where('job_sheet_id', $jobSheet->id)->count());
    }

    #[DataProvider('invalidVendors')]
    public function test_invalid_vendor_ids_are_rejected_without_writing(mixed $vendorId): void
    {
        $jobSheet = JobSheet::where('execution_type', 'outhouse')->where('status', 'pending')->whereDoesntHave('outboundPo')->firstOrFail();

        $this->actingAs($this->staff())->post(route('logistik.outbound-pos.store', $jobSheet), ['vendor_id' => $vendorId, 'po_number' => 'VPO-UJI-X', 'amount' => 1])
            ->assertSessionHasErrors('vendor_id');

        $this->assertSame(0, OutboundPo::where('job_sheet_id', $jobSheet->id)->count());
        $this->assertSame('pending', $jobSheet->fresh()->status);
    }

    public static function invalidVendors(): array
    {
        return ['tidak ada' => [999999], 'bukan angka' => ['abc'], 'kosong' => [null]];
    }

    public function test_logistik_may_choose_a_vendor_other_than_the_dpb_recommendation_without_changing_it(): void
    {
        $jobSheet = JobSheet::where('execution_type', 'outhouse')->where('status', 'pending')->whereDoesntHave('outboundPo')->with('purchaseOrder.quotation')->firstOrFail();
        $inquiryId = $jobSheet->purchaseOrder->quotation->inquiry_id;
        $recommended = \App\Models\VendorQuotation::where('inquiry_id', $inquiryId)->get(['id', 'vendor_id', 'amount'])->toArray();
        $other = Vendor::whereNotIn('id', array_column($recommended, 'vendor_id'))->first() ?? Vendor::create(['name' => 'Vendor Alternatif Uji']);

        $this->actingAs($this->staff())->post(route('logistik.outbound-pos.store', $jobSheet), ['vendor_id' => $other->id, 'po_number' => 'VPO-UJI-ALT', 'amount' => 1500000])
            ->assertSessionHas('status');

        $po = OutboundPo::where('job_sheet_id', $jobSheet->id)->firstOrFail();
        $this->assertSame([$other->id, 'VPO-UJI-ALT', 'pending'], [(int) $po->vendor_id, $po->po_number, $po->status]);
        $this->assertSame($recommended, \App\Models\VendorQuotation::where('inquiry_id', $inquiryId)->get(['id', 'vendor_id', 'amount'])->toArray(), 'rekomendasi DPB tidak berubah');
    }
}
