<?php

namespace Tests\Feature;

use App\Models\JobSheet;
use App\Models\OutboundPo;
use App\Models\User;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Group;
use Tests\TestCase;

/** Phase 9 · Checkpoint 3 (R3) — PPC Job Sheet status integrity. */
class PpcStatusTransitionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(E2EBaselineSeeder::class);
    }

    private function staff(): User
    {
        return User::where('email', 'staff.ppc@polman.com')->firstOrFail();
    }

    private function inhouse(string $status): JobSheet
    {
        return JobSheet::where('execution_type', 'inhouse')->where('status', $status)->firstOrFail();
    }

    private function patchStatus(JobSheet $jobSheet, array $payload, ?User $user = null)
    {
        return $this->actingAs($user ?? $this->staff())->from('/ppc/job-sheets')->patch(route('ppc.job-sheets.status', $jobSheet), $payload);
    }

    // ── Workflow offered by the Kanban (must keep working) ──

    public function test_kanban_forward_transitions_work_with_the_expected_status(): void
    {
        $jobSheet = $this->inhouse('pending');

        $this->patchStatus($jobSheet, ['status' => 'in_progress', 'from' => 'pending'])->assertSessionHasNoErrors()->assertSessionHas('status');
        $this->assertSame('in_progress', $jobSheet->fresh()->status);

        $this->patchStatus($jobSheet, ['status' => 'completed', 'from' => 'in_progress'])->assertSessionHasNoErrors();
        $this->assertSame('completed', $jobSheet->fresh()->status);
    }

    public function test_kanban_lists_only_inhouse_job_sheets(): void
    {
        $this->actingAs($this->staff())->get(route('ppc.job-sheets.index'))
            ->assertInertia(fn ($page) => $page->where('jobSheets', fn ($rows) => collect($rows)->every(fn ($r) => $r['execution_type'] === 'inhouse')));
    }

    // ── Category A fixes ──

    public function test_stale_request_is_rejected_without_change(): void
    {
        $jobSheet = $this->inhouse('in_progress');

        $this->patchStatus($jobSheet, ['status' => 'in_progress', 'from' => 'pending'])->assertSessionHasErrors('status');
        $this->patchStatus($jobSheet, ['status' => 'completed', 'from' => 'pending'])->assertSessionHasErrors('status');

        $this->assertSame('in_progress', $jobSheet->fresh()->status);
    }

    public function test_repeated_kanban_request_after_success_is_rejected(): void
    {
        $jobSheet = $this->inhouse('pending');

        $this->patchStatus($jobSheet, ['status' => 'in_progress', 'from' => 'pending'])->assertSessionHasNoErrors();
        $this->patchStatus($jobSheet, ['status' => 'in_progress', 'from' => 'pending'])->assertSessionHasErrors('status');

        $this->assertSame('in_progress', $jobSheet->fresh()->status);
    }

    public function test_outhouse_job_sheet_cannot_be_changed_through_ppc(): void
    {
        $jobSheet = JobSheet::where('execution_type', 'outhouse')->firstOrFail();
        $before = $jobSheet->status;

        foreach (['pending', 'in_progress', 'completed'] as $target) {
            $this->patchStatus($jobSheet, ['status' => $target])->assertSessionHasErrors('status');
        }

        $this->assertSame($before, $jobSheet->fresh()->status);
    }

    #[DataProvider('invalidPayloads')]
    public function test_unknown_or_missing_status_is_rejected(array $payload): void
    {
        $jobSheet = $this->inhouse('pending');

        $this->patchStatus($jobSheet, $payload)->assertSessionHasErrors();

        $this->assertSame('pending', $jobSheet->fresh()->status);
    }

    public static function invalidPayloads(): array
    {
        return [
            'tanpa status' => [[]],
            'status tidak dikenal' => [['status' => 'delivered']],
            'status kosong' => [['status' => '']],
            'from tidak dikenal' => [['status' => 'in_progress', 'from' => 'shipped']],
        ];
    }

    #[DataProvider('unauthorised')]
    public function test_roles_without_permission_are_forbidden(string $email): void
    {
        $jobSheet = $this->inhouse('pending');

        $this->patchStatus($jobSheet, ['status' => 'in_progress'], User::where('email', $email)->firstOrFail())->assertForbidden();

        $this->assertSame('pending', $jobSheet->fresh()->status);
    }

    public static function unauthorised(): array
    {
        return ['ketua ppc' => ['ketua.ppc@polman.com'], 'staff logistik' => ['staff.logistik@polman.com'], 'staff dpb' => ['staff.dpb@polman.com'],
            'staff finance' => ['staff.finance@polman.com'], 'customer' => ['customer@polman.com']];
    }

    public function test_missing_job_sheet_returns_404(): void
    {
        $this->actingAs($this->staff())->patch('/ppc/job-sheets/999999/status', ['status' => 'in_progress'])->assertNotFound();
    }

    // ── Integration with Logistik (unchanged) ──

    public function test_logistik_receiving_still_completes_the_outhouse_job_sheet(): void
    {
        $outboundPo = OutboundPo::where('status', 'pending')->firstOrFail();

        $this->actingAs(User::where('email', 'staff.logistik@polman.com')->firstOrFail())
            ->patch(route('logistik.outbound-pos.status', $outboundPo), ['status' => 'completed'])->assertSessionHasNoErrors();

        $this->assertSame('completed', $outboundPo->fresh()->status);
        $this->assertSame('completed', $outboundPo->jobSheet->fresh()->status);
    }

    // ── CURRENT matrix, kept only as a record (Category B decision pending) ──

    /**
     * Without a `from` token the backend still accepts any target status for an inhouse Job Sheet
     * (skip, backward, re-open after Surat Jalan/invoice). NOT a requirement: see
     * docs/redesign/phase-9-checkpoint-3-r3-ppc.md for the recommended matrix awaiting approval.
     */
    #[Group('known-gap')]
    #[DataProvider('currentMatrix')]
    public function test_currently_any_inhouse_transition_is_accepted_without_from(string $from, string $to): void
    {
        $jobSheet = $this->inhouse($from);

        $this->patchStatus($jobSheet, ['status' => $to])->assertSessionHasNoErrors();

        $this->assertSame($to, $jobSheet->fresh()->status);
    }

    public static function currentMatrix(): array
    {
        $rows = [];
        foreach (['pending', 'in_progress', 'completed'] as $from) {
            foreach (['pending', 'in_progress', 'completed'] as $to) {
                $rows["$from → $to"] = [$from, $to];
            }
        }

        return $rows;
    }
}
