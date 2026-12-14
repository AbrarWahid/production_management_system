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
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 11D — E1: a customer PO number taken after validation becomes the existing `po_number`
 * validation error, the request's new PO file is removed, nothing partial remains. E7: vendor PO amounts above
 * numeric(15,2) are rejected by validation before any write. Real races: tests/Concurrency/pgsql/po-number-race.php.
 */
class PoConflictVendorOverflowTest extends TestCase
{
    use RefreshDatabase;

    private const MAX = '9999999999999.99';

    private User $customer;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        // Phase 11: new uploads go to the private 'secure' disk; sharing the root keeps these lifecycle assertions
        // (no orphan, old file removed after commit) over both disks. Disk separation: SecureFileAccessTest.
        Storage::set('secure', Storage::disk('public'));
        $this->customer = User::factory()->create(['role' => User::ROLE_CUSTOMER]);
        Storage::disk('public')->put('po-documents/historis.pdf', 'pdf'); // referenced by an existing PO
        Storage::disk('public')->put('po-documents/lain.pdf', 'pdf');     // unrelated file that was there before
    }

    private function quotation(string $status = 'pending_customer_approval'): Quotation
    {
        $inquiry = Inquiry::create(['customer_id' => $this->customer->id, 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji 11D', 'details' => [], 'feasibility_status' => 'feasible_inhouse']);

        return Quotation::create(['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-11D-'.uniqid(), 'total_amount' => 1000000, 'status' => $status,
            'products' => [['name' => 'Poros', 'quantity' => 1, 'material' => null, 'unit_price' => 1000000, 'total_price' => 1000000]]]);
    }

    private function approve(Quotation $q, string $poNumber, bool $withFile = true)
    {
        return $this->actingAs($this->customer)->from(route('quotations.show', $q))->post(route('quotations.status', $q), ['status' => 'approved', 'po_number' => $poNumber]
            + ($withFile ? ['document' => UploadedFile::fake()->create('po.pdf', 20, 'application/pdf')] : []));
    }

    private function historicalPo(string $number): PurchaseOrder
    {
        return PurchaseOrder::create(['quotation_id' => $this->quotation('approved')->id, 'po_number' => $number, 'document_path' => 'po-documents/historis.pdf', 'issued_date' => '2026-12-13']);
    }

    /** Commits $number for another, already approved quotation right after this request's `unique` validation query. */
    private function takeNumberAfterValidation(string $number): void
    {
        $done = false;
        DB::listen(function (QueryExecuted $q) use (&$done, $number) {
            if (! $done && str_starts_with($q->sql, 'select count(*) as "aggregate" from "purchase_orders"')) {
                $done = true;
                $this->historicalPo($number);
            }
        });
    }

    private function fileState(): array
    {
        return Storage::disk('public')->allFiles();
    }

    public function test_a_normal_approval_creates_the_po_with_its_document(): void
    {
        $q = $this->quotation();
        $this->approve($q, 'PO/11D/A')->assertRedirect(route('purchase-orders.index'))->assertSessionHas('status');
        $po = PurchaseOrder::where('quotation_id', $q->id)->sole();
        $this->assertSame(['approved', 'PO/11D/A'], [$q->fresh()->status, $po->po_number]);
        Storage::disk('public')->assertExists($po->document_path);
        $this->assertCount(3, $this->fileState());
    }

    public function test_b_number_already_taken_before_the_request_is_the_existing_validation_error(): void
    {
        $this->historicalPo('PO/11D/B');
        $q = $this->quotation();
        $this->approve($q, 'PO/11D/B')->assertRedirect(route('quotations.show', $q))->assertSessionHasErrors(['po_number' => 'The po number has already been taken.']);
        $this->assertSame(['pending_customer_approval', 0], [$q->fresh()->status, PurchaseOrder::where('quotation_id', $q->id)->count()]);
        $this->assertEqualsCanonicalizing(['po-documents/historis.pdf', 'po-documents/lain.pdf'], $this->fileState());
    }

    public function test_c_d_f_g_h_number_taken_after_validation_is_the_same_validation_error_without_partial_data_or_new_file(): void
    {
        $q = $this->quotation();
        $this->takeNumberAfterValidation('PO/11D/C');

        $this->approve($q, 'PO/11D/C')->assertRedirect(route('quotations.show', $q))->assertSessionHasErrors(['po_number' => 'The po number has already been taken.']);
        $this->assertSame(['pending_customer_approval', null, 0], [$q->fresh()->status, $q->fresh()->rejection_reason, PurchaseOrder::where('quotation_id', $q->id)->count()]);
        $this->assertSame(1, PurchaseOrder::where('po_number', 'PO/11D/C')->count());
        $this->assertEqualsCanonicalizing(['po-documents/historis.pdf', 'po-documents/lain.pdf'], $this->fileState()); // new file removed, older files kept

        $this->approve($q, 'PO/11D/C-2')->assertSessionHas('status'); // the customer can retry with another number
        $this->assertSame('approved', $q->fresh()->status);
    }

    public function test_e_another_unique_violation_surfaces_unchanged_and_still_cleans_the_new_file(): void
    {
        $q = $this->quotation();
        $taken = $this->quotation()->quotation_number;
        PurchaseOrder::creating(fn () => DB::table('quotations')->where('id', $q->id)->update(['quotation_number' => $taken]));
        $this->withoutExceptionHandling();

        try {
            $this->approve($q, 'PO/11D/E');
            $this->fail('Expected the quotations unique violation to surface');
        } catch (QueryException $e) {
            $this->assertStringContainsString('quotations.quotation_number', $e->getMessage());
        }
        $this->assertSame(['pending_customer_approval', 0], [$q->fresh()->status, PurchaseOrder::count()]);
        $this->assertEqualsCanonicalizing(['po-documents/historis.pdf', 'po-documents/lain.pdf'], $this->fileState());
    }

    public function test_e_unrelated_database_errors_surface_and_clean_the_new_file(): void
    {
        $q = $this->quotation();
        PurchaseOrder::creating(function (PurchaseOrder $po) {
            $po->quotation_id = null; // real NOT NULL violation
        });
        $this->withoutExceptionHandling();

        try {
            $this->approve($q, 'PO/11D/N');
            $this->fail('Expected the NOT NULL constraint to reject the insert');
        } catch (QueryException $e) {
            $this->assertSame('23000', $e->errorInfo[0]);
            $this->assertStringContainsString('purchase_orders.quotation_id', $e->getMessage());
        }
        $this->assertSame('pending_customer_approval', $q->fresh()->status);
        $this->assertEqualsCanonicalizing(['po-documents/historis.pdf', 'po-documents/lain.pdf'], $this->fileState());
    }

    public function test_rejection_and_approval_without_document_are_unchanged(): void
    {
        $q = $this->quotation();
        $this->approve($q, 'PO/11D/NODOC', false)->assertSessionHas('status');
        $this->assertNull(PurchaseOrder::where('quotation_id', $q->id)->sole()->document_path);

        $r = $this->quotation();
        $this->actingAs($this->customer)->post(route('quotations.status', $r), ['status' => 'rejected', 'rejection_reason' => 'Terlalu mahal'])->assertSessionHas('status', 'Penawaran telah ditolak.');
        $this->assertSame('rejected', $r->fresh()->status);
    }

    // ── E7: vendor PO amount capacity ──

    private function outhouseJobSheet(): JobSheet
    {
        $po = PurchaseOrder::create(['quotation_id' => $this->quotation('approved')->id, 'po_number' => 'PO-11D-'.uniqid(), 'issued_date' => '2026-12-13']);

        return JobSheet::create(['po_id' => $po->id, 'job_sheet_number' => 'JS-11D-'.uniqid(), 'execution_type' => 'outhouse', 'status' => 'pending', 'delivery_date' => '2026-12-13']);
    }

    private function logistik(string $role = User::ROLE_STAFF_LOGISTIK): User
    {
        return User::factory()->create(['role' => $role]);
    }

    private function storeVendorPo(JobSheet $js, string $amount, ?User $as = null, array $overrides = [])
    {
        return $this->actingAs($as ?? $this->logistik())->from('/logistik/outbound-pos')->post(route('logistik.outbound-pos.store', $js),
            $overrides + ['vendor_id' => Vendor::firstOrCreate(['name' => 'Vendor 11D'])->id, 'po_number' => 'VPO-11D-'.uniqid(), 'amount' => $amount]);
    }

    private function stored(OutboundPo $po): string
    {
        return sprintf('%.2f', DB::table('outbound_pos')->where('id', $po->id)->value('amount')); // SQLite REAL vs PostgreSQL numeric text; (string) on a float keeps only 14 digits
    }

    public function test_i_j_normal_and_maximum_amounts_are_accepted_on_create(): void
    {
        foreach (['1500000.50', self::MAX] as $amount) {
            $js = $this->outhouseJobSheet();
            $this->storeVendorPo($js, $amount)->assertSessionHasNoErrors()->assertSessionHas('status');
            $po = OutboundPo::where('job_sheet_id', $js->id)->sole();
            $this->assertSame([$amount, 'in_progress'], [$this->stored($po), $js->fresh()->status]);
        }
    }

    public function test_k_amounts_above_the_column_capacity_are_rejected_before_any_write(): void
    {
        $js = $this->outhouseJobSheet();
        foreach (['10000000000000', '9999999999999.995', '1e14', '99999999999999999999'] as $amount) {
            $this->storeVendorPo($js, $amount)->assertSessionHasErrors(['amount' => 'The amount field must not be greater than 9999999999999.99.']);
        }
        $this->assertSame([0, 'pending'], [OutboundPo::count(), $js->fresh()->status]);
    }

    public function test_l_update_accepts_the_maximum_and_rejects_above_it_unchanged(): void
    {
        $js = $this->outhouseJobSheet();
        $this->storeVendorPo($js, '1000.00', null, ['po_number' => 'VPO-11D-L']);
        $po = OutboundPo::sole();
        $staff = $this->logistik();
        $update = fn (string $amount) => $this->actingAs($staff)->from('/logistik/outbound-pos')->patch(route('logistik.outbound-pos.update', $po), ['po_number' => 'VPO-11D-L', 'amount' => $amount]);

        $update(self::MAX)->assertSessionHasNoErrors()->assertSessionHas('status', 'Outbound PO berhasil diperbarui.');
        $this->assertSame(self::MAX, $this->stored($po));
        $update('10000000000000.00')->assertSessionHasErrors('amount');
        $this->assertSame(self::MAX, $this->stored($po));
    }

    public function test_m_authorization_and_existing_validation_are_unchanged(): void
    {
        $js = $this->outhouseJobSheet();
        foreach ([User::ROLE_KETUA_LOGISTIK, User::ROLE_STAFF_FINANCE, User::ROLE_CUSTOMER] as $role) {
            $this->storeVendorPo($js, '1000', $this->logistik($role))->assertForbidden();
        }
        $staff = $this->logistik();
        $this->storeVendorPo($js, '-1', $staff)->assertSessionHasErrors('amount');
        $this->storeVendorPo($js, 'abc', $staff)->assertSessionHasErrors('amount');
        $this->storeVendorPo($js, '', $staff)->assertSessionHasErrors('amount');
        $this->storeVendorPo($js, '1000', $staff, ['vendor_id' => 999999])->assertSessionHasErrors('vendor_id');
        OutboundPo::create(['job_sheet_id' => $this->outhouseJobSheet()->id, 'vendor_id' => Vendor::firstOrCreate(['name' => 'Vendor 11D'])->id, 'po_number' => 'VPO-TAKEN', 'amount' => 1, 'status' => 'pending']);
        $this->storeVendorPo($js, '1000', $staff, ['po_number' => 'VPO-TAKEN'])->assertSessionHasErrors('po_number');
        $this->assertSame([0, 'pending'], [OutboundPo::where('job_sheet_id', $js->id)->count(), $js->fresh()->status]);
    }

    public function test_n_finance_vendor_payment_keeps_the_amount_at_the_column_limit(): void
    {
        $js = $this->outhouseJobSheet();
        $this->storeVendorPo($js, self::MAX);
        $po = OutboundPo::sole();
        $po->update(['status' => 'completed']);

        $this->actingAs(User::factory()->create(['role' => User::ROLE_STAFF_FINANCE]))->patch(route('finance.vendor-payments.pay', $po))->assertSessionHas('status', 'Tagihan Vendor berhasil dibayar.');
        $this->assertSame(['paid', self::MAX], [$po->fresh()->payment_status, $this->stored($po)]);
    }
}
