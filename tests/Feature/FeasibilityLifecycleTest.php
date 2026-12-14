<?php

namespace Tests\Feature;

use App\Http\Controllers\DpbInquiryController;
use App\Models\Inquiry;
use App\Models\JobSheet;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\User;
use App\Models\Vendor;
use App\Models\VendorQuotation;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia;
use PDOException;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 11H (E6) — feasibility is locked once a DPB quotation exists; quotations need a feasible Inquiry;
 * Job Sheets need execution_type inhouse/outhouse. Real races: tests/Concurrency/pgsql/feasibility-lifecycle-race.php.
 */
class FeasibilityLifecycleTest extends TestCase
{
    use RefreshDatabase;

    private User $dpb;

    protected function setUp(): void
    {
        parent::setUp();
        $this->dpb = User::factory()->create(['role' => User::ROLE_STAFF_DPB]);
    }

    /** Chain up to a stage: A inquiry | B pending quotation | C/D approved quotation + PO | E/F/G job sheet pending/in_progress/completed. */
    private function chain(string $stage, string $feasibility = 'feasible_inhouse'): array
    {
        $c['inquiry'] = Inquiry::create(['customer_id' => User::factory()->create(['role' => User::ROLE_CUSTOMER])->id, 'request_type' => 'Produksi Rekayasa',
            'description' => 'Uji 11H', 'details' => [], 'feasibility_status' => $feasibility]);
        if ($stage === 'A') {
            return $c;
        }
        $c['quotation'] = Quotation::create(['inquiry_id' => $c['inquiry']->id, 'quotation_number' => 'Q-11H-'.uniqid(), 'products' => [], 'total_amount' => 1000,
            'status' => $stage === 'B' ? 'pending_customer_approval' : 'approved']);
        if ($stage === 'B') {
            return $c;
        }
        $c['po'] = PurchaseOrder::create(['quotation_id' => $c['quotation']->id, 'po_number' => 'PO-11H-'.uniqid(), 'issued_date' => '2026-12-13']);
        if (in_array($stage, ['C', 'D'], true)) {
            return $c;
        }
        $c['job_sheet'] = JobSheet::create(['po_id' => $c['po']->id, 'job_sheet_number' => 'JS-11H-'.uniqid(), 'execution_type' => str_replace('feasible_', '', $feasibility),
            'status' => ['E' => 'pending', 'F' => 'in_progress', 'G' => 'completed'][$stage], 'delivery_date' => '2026-12-13']);

        return $c;
    }

    private function feasibility(Inquiry $inquiry, string $to, ?User $as = null)
    {
        return $this->actingAs($as ?? $this->dpb)->patch(route('dpb.inquiries.feasibility', $inquiry), ['feasibility_status' => $to,
            'vendor_id' => $to === 'feasible_outhouse' ? 'Vendor 11H' : null, 'sifat_pesanan' => 'Pekerjaan Normal', 'jenis_pesanan' => 'Pesanan baru', 'dasar_pesanan' => 'Lainnya']);
    }

    private function quote(Inquiry $inquiry, string $number = 'Q26.0901')
    {
        return $this->actingAs($this->dpb)->post(route('dpb.quotations.store', $inquiry), ['quotation_number' => $number,
            'products' => [['name' => 'Poros', 'quantity' => 2, 'material' => null, 'unit_price' => 500, 'total_price' => 1000]]]);
    }

    private function jobSheet(PurchaseOrder $po, string $number = 'JS-11H-NEW')
    {
        return $this->actingAs($this->dpb)->post(route('dpb.job-sheets.store', $po), ['job_sheet_number' => $number, 'pic' => 'Uji', 'delivery_date' => '2026-12-20']);
    }

    /** Everything a refused request must leave untouched. */
    private function snapshot(): array
    {
        return collect(['inquiries', 'quotations', 'purchase_orders', 'job_sheets', 'vendors', 'vendor_quotations', 'outbound_pos'])
            ->mapWithKeys(fn ($t) => [$t => DB::table($t)->orderBy('id')->get()->map(fn ($r) => (array) $r)->all()])->all();
    }

    public function test_a_feasibility_can_change_before_a_quotation_exists(): void
    {
        $c = $this->chain('A', 'pending');
        $this->feasibility($c['inquiry'], 'feasible_outhouse')->assertSessionHas('status', 'Status kelayakan Inquiry berhasil diperbarui.');
        $this->feasibility($c['inquiry'], 'rejected')->assertSessionHas('status');
        $this->assertSame(['rejected', 1], [$c['inquiry']->fresh()->feasibility_status, VendorQuotation::count()]);
    }

    public function test_b_to_g_o_q_feasibility_is_locked_at_every_stage_after_a_quotation_without_side_effects(): void
    {
        foreach (['B', 'C', 'D', 'E', 'F', 'G'] as $stage) {
            $c = $this->chain($stage);
            Vendor::firstOrCreate(['name' => 'Vendor lama']);
            VendorQuotation::create(['inquiry_id' => $c['inquiry']->id, 'vendor_id' => Vendor::where('name', 'Vendor lama')->value('id')]);
            $before = $this->snapshot();
            foreach (['rejected', 'feasible_outhouse', 'feasible_inhouse'] as $to) {
                $this->feasibility($c['inquiry'], $to)->assertRedirect(route('dpb.inquiries.show', $c['inquiry']))
                    ->assertSessionHas('error', DpbInquiryController::FEASIBILITY_LOCKED_MESSAGE)->assertSessionMissing('status');
            }
            $this->assertSame($before, $this->snapshot(), "stage $stage: no change, no vendor / vendor quotation created");
        }
    }

    public function test_correction_path_delete_pending_quotation_then_reassess(): void
    {
        $c = $this->chain('B');
        $this->actingAs($this->dpb)->delete(route('dpb.quotations.destroy', $c['quotation']))->assertSessionHas('status');
        $this->feasibility($c['inquiry'], 'rejected')->assertSessionHas('status');
        $this->assertSame('rejected', $c['inquiry']->fresh()->feasibility_status);
    }

    public function test_h_i_j_o_quotations_only_for_feasible_inquiries_without_allocating_a_number(): void
    {
        foreach (['feasible_inhouse', 'feasible_outhouse'] as $i => $f) {
            $c = $this->chain('A', $f);
            $this->quote($c['inquiry'], 'Q26.090'.$i)->assertSessionHas('status', 'Quotation berhasil dikirim ke Customer.');
        }
        foreach (['pending', 'rejected'] as $f) {
            $c = $this->chain('A', $f);
            $before = $this->snapshot();
            $this->quote($c['inquiry'], 'Q26.0950')->assertRedirect(route('dpb.quotations.index'))
                ->assertSessionHas('error', 'Quotation hanya dapat dibuat untuk Inquiry yang dinyatakan layak (inhouse atau outhouse).');
            $this->assertSame($before, $this->snapshot());
        }
        $this->assertSame(0, Quotation::where('quotation_number', 'Q26.0950')->count());
    }

    public function test_k_l_m_n_o_job_sheets_only_for_inhouse_or_outhouse(): void
    {
        foreach (['feasible_inhouse' => 'inhouse', 'feasible_outhouse' => 'outhouse'] as $f => $type) {
            $c = $this->chain('D', $f);
            $this->jobSheet($c['po'], "JS-11H-$type")->assertSessionHas('status', 'Job Sheet berhasil diregistrasi.');
            $this->assertSame([$type, 'pending'], [$c['po']->jobSheet->execution_type, $c['po']->jobSheet->status]);
        }
        foreach (['rejected', 'pending'] as $f) { // historical / direct-SQL inconsistency: PO for a non-feasible Inquiry
            $c = $this->chain('D', $f);
            $before = $this->snapshot();
            $this->jobSheet($c['po'], 'JS-11H-BAD')->assertRedirect(route('dpb.job-sheets.index'))
                ->assertSessionHas('error', 'Job Sheet tidak dapat dibuat karena feasibility Inquiry bukan inhouse atau outhouse.');
            $this->assertSame($before, $this->snapshot());
        }
        $this->assertSame(0, JobSheet::whereNotIn('execution_type', ['inhouse', 'outhouse'])->count());
    }

    public function test_d_e6_reproduction_rejected_change_refused_and_job_sheet_reaches_the_ppc_queue(): void
    {
        $c = $this->chain('D');
        $this->feasibility($c['inquiry'], 'rejected')->assertSessionHas('error', DpbInquiryController::FEASIBILITY_LOCKED_MESSAGE);
        $this->jobSheet($c['po'])->assertSessionHas('status');
        $ppc = User::factory()->create(['role' => User::ROLE_STAFF_PPC]);
        $this->actingAs($ppc)->get(route('ppc.job-sheets.index'))->assertInertia(fn (AssertableInertia $page) => $page->where('jobSheets.0.job_sheet_number', 'JS-11H-NEW'));
    }

    public function test_p_authorization_is_unchanged(): void
    {
        $c = $this->chain('A', 'pending');
        foreach ([User::ROLE_KETUA_DPB, User::ROLE_STAFF_PPC, User::ROLE_CUSTOMER] as $role) {
            $this->feasibility($c['inquiry'], 'rejected', User::factory()->create(['role' => $role]))->assertForbidden();
        }
        $this->assertSame('pending', $c['inquiry']->fresh()->feasibility_status);
    }

    public function test_r_quotation_number_retry_still_works_for_feasible_inquiries(): void
    {
        $attempts = 0;
        Quotation::creating(function () use (&$attempts) {
            if (++$attempts === 1) {
                $pdo = new PDOException('UNIQUE constraint failed: quotations.quotation_number');
                $pdo->errorInfo = ['23000', 19, 'UNIQUE constraint failed: quotations.quotation_number'];
                throw new QueryException('sqlite', 'insert into "quotations"', [], $pdo);
            }
        });
        $c = $this->chain('A');
        $this->quote($c['inquiry'])->assertSessionHas('status');
        $this->assertSame([2, 1], [$attempts, Quotation::count()]);
    }

    public function test_s_job_sheet_lock_rules_still_hold(): void
    {
        $c = $this->chain('E');
        $this->jobSheet($c['po'], 'JS-11H-DUP')->assertSessionHas('error', 'Job Sheet untuk Purchase Order ini sudah dibuat.');
        $this->assertSame(1, JobSheet::where('po_id', $c['po']->id)->count());
    }

    public function test_t_ui_shows_feasibility_read_only_once_a_quotation_exists(): void
    {
        $open = $this->chain('A', 'pending');
        $this->actingAs($this->dpb)->get(route('dpb.inquiries.show', $open['inquiry']))->assertInertia(fn (AssertableInertia $p) => $p->component('DPB/Inquiries/Show')->where('feasibilityLocked', false));
        $locked = $this->chain('B');
        $this->actingAs($this->dpb)->get(route('dpb.inquiries.show', $locked['inquiry']))->assertInertia(fn (AssertableInertia $p) => $p->where('feasibilityLocked', true)->where('inquiry.feasibility_status', 'feasible_inhouse'));
    }
}
