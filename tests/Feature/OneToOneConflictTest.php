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
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use PDOException;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 12J — the five one-to-one unique constraints (migration 2026_12_12_000000, also active on
 * SQLite) answer a violation that slips past the parent lock with the endpoint's existing "already created" response;
 * the transaction rolls back completely and nothing else is masked. A competitor child is inserted in the request's own
 * transaction right before the application's insert, so the real constraint fires. PostgreSQL proof (real 23505 with
 * the exact constraint name, lock waits, direct inserts): tests/Concurrency/pgsql/one-to-one-constraint-race.php.
 */
class OneToOneConflictTest extends TestCase
{
    use RefreshDatabase;

    private function user(string $role): User
    {
        return User::factory()->create(['role' => $role]);
    }

    private function inquiry(string $feasibility = 'feasible_outhouse'): Inquiry
    {
        return Inquiry::create(['customer_id' => $this->user(User::ROLE_CUSTOMER)->id, 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji 12J', 'details' => [], 'feasibility_status' => $feasibility]);
    }

    private function quotation(string $status = 'approved', ?Inquiry $inquiry = null): Quotation
    {
        return Quotation::create(['inquiry_id' => ($inquiry ?? $this->inquiry())->id, 'quotation_number' => 'Q-12J-'.uniqid(), 'total_amount' => 1000, 'status' => $status,
            'products' => [['name' => 'Poros', 'quantity' => 1, 'material' => null, 'unit_price' => 1000, 'total_price' => 1000]]]);
    }

    private function jobSheet(string $execution, string $status): JobSheet
    {
        $po = PurchaseOrder::create(['quotation_id' => $this->quotation()->id, 'po_number' => 'PO-12J-'.uniqid(), 'issued_date' => '2026-12-13']);

        return JobSheet::create(['po_id' => $po->id, 'job_sheet_number' => 'JS-12J-'.uniqid(), 'execution_type' => $execution, 'status' => $status, 'delivery_date' => '2026-12-13']);
    }

    /** Insert a competing child for the same parent right before the application's own insert. */
    private function competitor(string $model, string $table, callable $values): void
    {
        $done = false;
        $model::creating(function () use (&$done, $table, $values) {
            if (! $done) {
                $done = true;
                DB::table($table)->insert($values() + ['created_at' => now(), 'updated_at' => now()]);
            }
        });
    }

    private function fail23000(string $message): QueryException
    {
        $pdo = new PDOException("SQLSTATE[23000]: Integrity constraint violation: 19 $message");
        $pdo->errorInfo = ['23000', 19, $message];

        return new QueryException('sqlite', 'insert', [], $pdo);
    }

    public function test_quotation_for_inquiry(): void
    {
        $inquiry = $this->inquiry();
        $this->competitor(Quotation::class, 'quotations', fn () => ['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-LAIN', 'products' => '[]', 'total_amount' => 1, 'status' => 'pending_customer_approval']);
        $this->actingAs($this->user(User::ROLE_STAFF_DPB))->post(route('dpb.quotations.store', $inquiry), ['quotation_number' => 'Q26.0001',
            'products' => [['name' => 'Poros', 'quantity' => 1, 'material' => null, 'unit_price' => 1000, 'total_price' => 1000]]])
            ->assertRedirect(route('dpb.quotations.index'))->assertSessionHas('error', 'Quotation untuk Inquiry ini sudah dibuat.')->assertSessionMissing('status');
        $this->assertSame([0, 'feasible_outhouse'], [Quotation::count(), $inquiry->fresh()->feasibility_status]); // whole transaction rolled back
    }

    public function test_customer_po_for_quotation_removes_only_the_new_document(): void
    {
        Storage::fake('public');
        // Phase 11: new uploads go to the private 'secure' disk; sharing the root keeps these lifecycle assertions
        // (no orphan, old file removed after commit) over both disks. Disk separation: SecureFileAccessTest.
        Storage::set('secure', Storage::disk('public'));
        Storage::disk('public')->put('purchase_orders/lama.pdf', 'pdf');
        $customer = $this->user(User::ROLE_CUSTOMER);
        $quotation = $this->quotation('pending_customer_approval', Inquiry::create(['customer_id' => $customer->id, 'request_type' => 'Produksi Rekayasa', 'description' => 'x', 'details' => [], 'feasibility_status' => 'feasible_outhouse']));
        $this->competitor(PurchaseOrder::class, 'purchase_orders', fn () => ['quotation_id' => $quotation->id, 'po_number' => 'PO-LAIN', 'issued_date' => '2026-12-13']);
        $this->actingAs($customer)->post(route('quotations.status', $quotation), ['status' => 'approved', 'po_number' => 'PO-12J-BARU', 'document' => UploadedFile::fake()->create('po.pdf', 10, 'application/pdf')])
            ->assertSessionHas('error', 'Penawaran ini sudah diproses sebelumnya.')->assertSessionMissing('status');
        $this->assertSame([0, 'pending_customer_approval'], [PurchaseOrder::count(), $quotation->fresh()->status]);
        $this->assertSame(['purchase_orders/lama.pdf'], Storage::disk('public')->allFiles()); // new file removed, existing file kept
    }

    public function test_job_sheet_for_purchase_order(): void
    {
        $po = PurchaseOrder::create(['quotation_id' => $this->quotation()->id, 'po_number' => 'PO-12J-A', 'issued_date' => '2026-12-13']);
        $this->competitor(JobSheet::class, 'job_sheets', fn () => ['po_id' => $po->id, 'job_sheet_number' => 'JS-LAIN', 'execution_type' => 'outhouse', 'status' => 'pending', 'delivery_date' => '2026-12-13']);
        $this->actingAs($this->user(User::ROLE_STAFF_DPB))->post(route('dpb.job-sheets.store', $po), ['job_sheet_number' => 'PO26.0.0001', 'pic' => 'Uji', 'delivery_date' => '2026-12-20'])
            ->assertSessionHas('error', 'Job Sheet untuk Purchase Order ini sudah dibuat.')->assertSessionMissing('status');
        $this->assertSame(0, JobSheet::count());
    }

    public function test_delivery_order_for_job_sheet(): void
    {
        $js = $this->jobSheet('inhouse', 'completed');
        $this->competitor(DeliveryOrder::class, 'delivery_orders', fn () => ['job_sheet_id' => $js->id, 'do_number' => 'DO-LAIN', 'delivery_date' => '2026-12-13', 'status' => 'delivered']);
        $this->actingAs($this->user(User::ROLE_STAFF_LOGISTIK))->post(route('logistik.delivery-orders.store', $js), ['do_number' => 'DO26.0001', 'delivery_date' => '2026-12-20', 'quantity' => '1', 'description' => 'Poros'])
            ->assertSessionHas('error', 'Delivery Order untuk Job Sheet ini sudah ada.')->assertSessionMissing('status');
        $this->assertSame([0, 'completed'], [DeliveryOrder::count(), $js->fresh()->status]);
    }

    public function test_vendor_po_for_job_sheet_keeps_the_job_sheet_status(): void
    {
        $js = $this->jobSheet('outhouse', 'pending');
        $vendor = Vendor::create(['name' => 'Vendor 12J']);
        $this->competitor(OutboundPo::class, 'outbound_pos', fn () => ['job_sheet_id' => $js->id, 'vendor_id' => $vendor->id, 'po_number' => 'VPO-LAIN', 'amount' => 1, 'status' => 'pending']);
        $this->actingAs($this->user(User::ROLE_STAFF_LOGISTIK))->post(route('logistik.outbound-pos.store', $js), ['vendor_id' => $vendor->id, 'po_number' => 'VPO-12J', 'amount' => '1000'])
            ->assertSessionHas('error', 'Outbound PO untuk Job Sheet ini sudah diterbitkan.')->assertSessionMissing('status');
        $this->assertSame([0, 'pending'], [OutboundPo::count(), $js->fresh()->status]);
    }

    public function test_second_child_through_the_application_is_still_refused_by_the_existing_guard(): void
    {
        $po = PurchaseOrder::create(['quotation_id' => $this->quotation()->id, 'po_number' => 'PO-12J-G', 'issued_date' => '2026-12-13']);
        $dpb = $this->user(User::ROLE_STAFF_DPB);
        $this->actingAs($dpb)->post(route('dpb.job-sheets.store', $po), ['job_sheet_number' => 'PO26.0.0001', 'pic' => 'Uji', 'delivery_date' => '2026-12-20'])->assertSessionHas('status');
        $this->actingAs($dpb)->post(route('dpb.job-sheets.store', $po), ['job_sheet_number' => 'PO26.0.0002', 'pic' => 'Uji', 'delivery_date' => '2026-12-20'])
            ->assertSessionHas('error', 'Job Sheet untuk Purchase Order ini sudah dibuat.');
        $this->assertSame(['PO26.0.0001'], JobSheet::pluck('job_sheet_number')->all()); // number unchanged, one child
        $this->actingAs($this->user(User::ROLE_KETUA_DPB))->post(route('dpb.job-sheets.store', $po), ['job_sheet_number' => 'X', 'pic' => 'Uji', 'delivery_date' => '2026-12-20'])->assertForbidden();
    }

    public function test_other_unique_fk_and_check_failures_are_not_masked(): void
    {
        $inquiry = $this->inquiry();
        $po = PurchaseOrder::create(['quotation_id' => $this->quotation()->id, 'po_number' => 'PO-12J-O', 'issued_date' => '2026-12-13']);
        $this->withoutExceptionHandling();
        foreach (['UNIQUE constraint failed: quotations.notes', 'FOREIGN KEY constraint failed', 'CHECK constraint failed: total_amount'] as $message) {
            Quotation::flushEventListeners();
            JobSheet::flushEventListeners();
            Quotation::creating(fn () => throw $this->fail23000($message));
            JobSheet::creating(fn () => throw $this->fail23000(str_replace('quotations.notes', 'job_sheets.pic', $message)));
            foreach ([fn () => $this->actingAs($this->user(User::ROLE_STAFF_DPB))->post(route('dpb.quotations.store', $inquiry), ['quotation_number' => 'Q26.0002',
                'products' => [['name' => 'Poros', 'quantity' => 1, 'material' => null, 'unit_price' => 1000, 'total_price' => 1000]]]),
                fn () => $this->actingAs($this->user(User::ROLE_STAFF_DPB))->post(route('dpb.job-sheets.store', $po), ['job_sheet_number' => 'PO26.0.0009', 'pic' => 'Uji', 'delivery_date' => '2026-12-20'])] as $i => $call) {
                try {
                    $call();
                    $this->fail("$message ($i) must surface");
                } catch (QueryException $e) {
                    $this->assertStringContainsString(explode(':', $message)[0], $e->getMessage());
                }
            }
        }
        $this->assertSame([0, 0], [Quotation::where('inquiry_id', $inquiry->id)->count(), JobSheet::count()]);
    }
}
