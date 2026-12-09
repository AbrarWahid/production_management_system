<?php

namespace Tests\Feature;

use App\Http\Controllers\DpbJobSheetController;
use App\Http\Controllers\DpbQuotationController;
use App\Models\DeliveryOrder;
use App\Models\Inquiry;
use App\Models\Invoice;
use App\Models\JobSheet;
use App\Models\OutboundPo;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\User;
use App\Models\Vendor;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 8B — DPB quotation / job sheet deletion decides on the locked current row and its
 * documents, never on the route-bound snapshot. Real lock races: tests/Concurrency/pgsql/delete-race.php.
 */
class DeleteRaceGuardTest extends TestCase
{
    use RefreshDatabase;

    private const SNAPSHOT_TABLES = ['quotations', 'purchase_orders', 'job_sheets', 'outbound_pos', 'delivery_orders', 'invoices', 'receipts'];

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(E2EBaselineSeeder::class);
    }

    private function dpb(): User
    {
        return User::where('email', 'staff.dpb@polman.com')->firstOrFail();
    }

    private function quotation(string $status): Quotation
    {
        $inquiry = Inquiry::create(['customer_id' => User::where('role', User::ROLE_CUSTOMER)->value('id'), 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji 8B', 'details' => [], 'feasibility_status' => 'feasible_inhouse']);

        return Quotation::create(['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-8B-'.uniqid(), 'products' => [], 'total_amount' => 10, 'status' => $status]);
    }

    private function po(Quotation $quotation): PurchaseOrder
    {
        return PurchaseOrder::create(['quotation_id' => $quotation->id, 'po_number' => 'PO-8B-'.uniqid(), 'issued_date' => now()]);
    }

    private function jobSheet(string $status): JobSheet
    {
        return JobSheet::create(['po_id' => $this->po($this->quotation('approved'))->id, 'job_sheet_number' => 'JS-8B-'.uniqid(), 'execution_type' => 'outhouse', 'status' => $status, 'delivery_date' => now()->addWeek()]);
    }

    private function snapshot(): array
    {
        return collect(self::SNAPSHOT_TABLES)->mapWithKeys(fn ($t) => [$t => DB::table($t)->count()])->all();
    }

    /** Calls destroy() with a route-bound model that is stale by the time the request runs. */
    private function destroyWithStaleModel(object $controller, object $stale): array
    {
        $request = Request::create('/', 'DELETE');
        $request->setLaravelSession($session = $this->app['session']->driver('array'));
        $session->flush();
        $this->app->instance('request', $request);
        $controller->destroy($stale);

        return [$session->get('status'), $session->get('error')];
    }

    // ── Quotation ──

    public static function deletableQuotations(): array
    {
        return ['pending_customer_approval' => ['pending_customer_approval'], 'rejected' => ['rejected']];
    }

    #[DataProvider('deletableQuotations')]
    public function test_quotation_without_po_in_a_deletable_status_is_deleted(string $status): void
    {
        $quotation = $this->quotation($status);

        $this->actingAs($this->dpb())->delete(route('dpb.quotations.destroy', $quotation))
            ->assertRedirect(route('dpb.quotations.index'))->assertSessionHas('status', 'Quotation berhasil dihapus secara permanen.');
        $this->assertModelMissing($quotation);
    }

    public function test_approved_quotation_is_not_deleted(): void
    {
        $quotation = $this->quotation('approved');
        $this->po($quotation);
        $before = $this->snapshot();

        $this->actingAs($this->dpb())->delete(route('dpb.quotations.destroy', $quotation))->assertSessionHas('error', 'Quotation yang sudah disetujui tidak dapat dihapus.');
        $this->assertSame($before, $this->snapshot());
    }

    public function test_pending_quotation_that_already_has_a_po_is_not_deleted(): void
    {
        $quotation = $this->quotation('pending_customer_approval');
        $this->po($quotation);
        $before = $this->snapshot();

        $this->actingAs($this->dpb())->delete(route('dpb.quotations.destroy', $quotation))->assertSessionHas('error', 'Quotation yang sudah disetujui tidak dapat dihapus.');
        $this->assertSame($before, $this->snapshot());
    }

    public function test_stale_pending_snapshot_of_a_quotation_approved_meanwhile_is_not_deleted(): void
    {
        $quotation = $this->quotation('pending_customer_approval');
        $stale = Quotation::findOrFail($quotation->id);
        $quotation->update(['status' => 'approved']);
        $po = $this->po($quotation);
        $this->actingAs($this->dpb());

        [$status, $error] = $this->destroyWithStaleModel(app(DpbQuotationController::class), $stale);

        $this->assertNull($status);
        $this->assertSame('Quotation yang sudah disetujui tidak dapat dihapus.', $error);
        $this->assertModelExists($quotation);
        $this->assertModelExists($po);
    }

    public function test_stale_snapshot_of_an_already_deleted_quotation_reports_unavailable(): void
    {
        $quotation = $this->quotation('pending_customer_approval');
        $stale = Quotation::findOrFail($quotation->id);
        $quotation->delete();
        $this->actingAs($this->dpb());

        [$status, $error] = $this->destroyWithStaleModel(app(DpbQuotationController::class), $stale);

        $this->assertNull($status);
        $this->assertSame('Quotation sudah tidak tersedia.', $error);
    }

    // ── Job Sheet ──

    public function test_pending_job_sheet_without_documents_is_deleted(): void
    {
        $jobSheet = $this->jobSheet('pending');

        $this->actingAs($this->dpb())->delete(route('dpb.job-sheets.destroy', $jobSheet))
            ->assertRedirect(route('dpb.job-sheets.index'))->assertSessionHas('status', 'Job Sheet berhasil dihapus secara permanen.');
        $this->assertModelMissing($jobSheet);
    }

    public static function nonPendingStatuses(): array
    {
        return ['in_progress' => ['in_progress'], 'completed' => ['completed']];
    }

    #[DataProvider('nonPendingStatuses')]
    public function test_non_pending_job_sheet_is_not_deleted(string $status): void
    {
        $jobSheet = $this->jobSheet($status);
        $before = $this->snapshot();

        $this->actingAs($this->dpb())->delete(route('dpb.job-sheets.destroy', $jobSheet))->assertSessionHas('error', 'Hanya Job Sheet dengan status Pending yang dapat dihapus.');
        $this->assertSame($before, $this->snapshot());
    }

    public static function documents(): array
    {
        return [
            'PO Vendor' => [fn (JobSheet $js) => OutboundPo::create(['job_sheet_id' => $js->id, 'vendor_id' => Vendor::create(['name' => 'Vendor 8B'])->id, 'po_number' => 'POV-8B-'.uniqid(), 'amount' => 1, 'status' => 'pending'])],
            'Delivery Order' => [fn (JobSheet $js) => DeliveryOrder::create(['job_sheet_id' => $js->id, 'do_number' => 'DO-8B-'.uniqid(), 'delivery_date' => now(), 'status' => 'delivered', 'quantity' => '1', 'description' => 'uji'])],
            'Invoice' => [fn (JobSheet $js) => Invoice::create(['job_sheet_id' => $js->id, 'invoice_number' => 'Inv-8B-'.uniqid(), 'date' => now(), 'products' => [], 'sub_total' => 0, 'down_payment' => 0, 'discount' => 0, 'dpp' => 0, 'tax_ppn' => 0, 'shipping_cost' => 0, 'grand_total' => 0, 'amount' => 0, 'status' => 'unpaid'])],
        ];
    }

    #[DataProvider('documents')]
    public function test_pending_job_sheet_with_a_downstream_document_is_not_deleted(callable $make): void
    {
        $jobSheet = $this->jobSheet('pending');
        $document = $make($jobSheet);
        $before = $this->snapshot();

        $this->actingAs($this->dpb())->delete(route('dpb.job-sheets.destroy', $jobSheet))
            ->assertSessionHas('error', 'Job Sheet yang sudah memiliki PO Vendor, Delivery Order, atau Invoice tidak dapat dihapus.');
        $this->assertSame($before, $this->snapshot());
        $this->assertModelExists($document);
    }

    public function test_stale_pending_snapshot_of_a_job_sheet_that_got_a_vendor_po_meanwhile_is_not_deleted(): void
    {
        $jobSheet = $this->jobSheet('pending');
        $stale = JobSheet::findOrFail($jobSheet->id);
        $po = OutboundPo::create(['job_sheet_id' => $jobSheet->id, 'vendor_id' => Vendor::create(['name' => 'Vendor 8B'])->id, 'po_number' => 'POV-8B-STALE', 'amount' => 1, 'status' => 'pending']);
        $jobSheet->update(['status' => 'in_progress']);
        $this->actingAs($this->dpb());

        [$status, $error] = $this->destroyWithStaleModel(app(DpbJobSheetController::class), $stale);

        $this->assertNull($status);
        $this->assertSame('Hanya Job Sheet dengan status Pending yang dapat dihapus.', $error);
        $this->assertModelExists($jobSheet);
        $this->assertModelExists($po);
    }

    public function test_stale_snapshot_of_an_already_deleted_job_sheet_reports_unavailable(): void
    {
        $jobSheet = $this->jobSheet('pending');
        $stale = JobSheet::findOrFail($jobSheet->id);
        $jobSheet->delete();
        $this->actingAs($this->dpb());

        [$status, $error] = $this->destroyWithStaleModel(app(DpbJobSheetController::class), $stale);

        $this->assertNull($status);
        $this->assertSame('Job Sheet sudah tidak tersedia.', $error);
    }

    public static function otherRoles(): array
    {
        return ['ketua DPB' => ['ketua.dpb@polman.com'], 'staff Logistik' => ['staff.logistik@polman.com'], 'customer' => ['customer@polman.com']];
    }

    #[DataProvider('otherRoles')]
    public function test_only_staff_dpb_may_delete(string $email): void
    {
        $quotation = $this->quotation('pending_customer_approval');
        $jobSheet = $this->jobSheet('pending');
        $user = User::where('email', $email)->firstOrFail();

        $this->actingAs($user)->delete(route('dpb.quotations.destroy', $quotation))->assertForbidden();
        $this->actingAs($user)->delete(route('dpb.job-sheets.destroy', $jobSheet))->assertForbidden();
        $this->assertModelExists($quotation);
        $this->assertModelExists($jobSheet);
    }
}
