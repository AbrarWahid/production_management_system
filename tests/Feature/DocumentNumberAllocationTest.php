<?php

namespace Tests\Feature;

use App\Models\DeliveryOrder;
use App\Models\Inquiry;
use App\Models\Invoice;
use App\Models\JobSheet;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\User;
use App\Support\DocumentNumberRetry;
use App\Support\LegacyInvoiceCalculator;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PDOException;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 12D — Job Sheet, Delivery Order and Invoice numbers: a number lost to a document committed
 * first is retried (bounded) in a savepoint; only that number's unique violation is retried. Format, sequence,
 * historical numbers and Finance values are unchanged. Real races: tests/Concurrency/pgsql/document-number-race.php.
 */
class DocumentNumberAllocationTest extends TestCase
{
    use RefreshDatabase;

    private const PRODUCTS = [['name' => 'Poros', 'quantity' => 2, 'material' => null, 'unit_price' => 500000, 'total_price' => 1000000]];

    private function user(string $role): User
    {
        return User::factory()->create(['role' => $role]);
    }

    /** po | completed (Job Sheet without DO) | delivered (Job Sheet + DO) */
    private function chain(string $stage): PurchaseOrder|JobSheet
    {
        $inquiry = Inquiry::create(['customer_id' => $this->user(User::ROLE_CUSTOMER)->id, 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji 12D', 'details' => [], 'feasibility_status' => 'feasible_inhouse']);
        $q = Quotation::create(['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-12D-'.uniqid(), 'products' => self::PRODUCTS, 'total_amount' => 1000000, 'status' => 'approved']);
        $po = PurchaseOrder::create(['quotation_id' => $q->id, 'po_number' => 'PO-12D-'.uniqid(), 'issued_date' => '2026-12-13']);
        if ($stage === 'po') {
            return $po;
        }
        $js = JobSheet::create(['po_id' => $po->id, 'job_sheet_number' => 'JS-12D-'.uniqid(), 'execution_type' => 'inhouse', 'status' => 'completed', 'delivery_date' => '2026-12-13']);
        if ($stage === 'delivered') {
            DeliveryOrder::create(['job_sheet_id' => $js->id, 'do_number' => 'DO-12D-'.uniqid(), 'delivery_date' => '2026-12-13', 'status' => 'delivered', 'quantity' => '2', 'description' => 'Uji']);
        }

        return $js;
    }

    private function conflict(string $target): QueryException
    {
        $pdo = new PDOException("SQLSTATE[23000]: Integrity constraint violation: 19 UNIQUE constraint failed: $target");
        $pdo->errorInfo = ['23000', 19, "UNIQUE constraint failed: $target"];

        return new QueryException('sqlite', 'insert', [], $pdo);
    }

    /** The first $times inserts of $model fail with a unique violation on $target; returns the attempt counter. */
    private function failInserts(string $model, string $target, int $times): \ArrayObject
    {
        $attempts = new \ArrayObject;
        $model::creating(function () use ($attempts, $target, $times) {
            $attempts[] = 1;
            if (count($attempts) <= $times) {
                throw $this->conflict($target);
            }
        });

        return $attempts;
    }

    private function prefix(string $kind): string
    {
        return ['job_sheet' => 'PO'.date('y').'.0.', 'do' => 'DO'.date('y').'.', 'invoice' => 'Inv-'.date('y').'.'.date('m').'.'][$kind];
    }

    private function postJobSheet(PurchaseOrder $po, string $number, ?User $as = null)
    {
        return $this->actingAs($as ?? $this->user(User::ROLE_STAFF_DPB))->post(route('dpb.job-sheets.store', $po), ['job_sheet_number' => $number, 'pic' => 'Uji', 'delivery_date' => '2026-12-20']);
    }

    private function postDo(JobSheet $js, string $number, ?User $as = null)
    {
        return $this->actingAs($as ?? $this->user(User::ROLE_STAFF_LOGISTIK))->post(route('logistik.delivery-orders.store', $js),
            ['do_number' => $number, 'delivery_date' => '2026-12-20', 'quantity' => '2 unit', 'description' => 'Poros', 'forwarding_instructions' => '']);
    }

    private function postInvoice(JobSheet $js, string $number, ?User $as = null)
    {
        return $this->actingAs($as ?? $this->user(User::ROLE_STAFF_FINANCE))->post(route('finance.invoices.store', $js),
            ['address' => 'Jl. Uji', 'invoice_number' => $number, 'date' => '2026-12-20', 'down_payment' => '100000', 'discount' => '0', 'shipping_cost' => '25000']);
    }

    // ── Job Sheet ──

    public function test_job_sheet_normal_stale_number_retry_and_format(): void
    {
        $p = $this->prefix('job_sheet');
        $this->postJobSheet($this->chain('po'), $p.'0001')->assertSessionHas('status', 'Job Sheet berhasil diregistrasi.');
        $this->postJobSheet($this->chain('po'), $p.'0001')->assertSessionHas('status'); // stale pre-generated number → next, as before
        $attempts = $this->failInserts(JobSheet::class, 'job_sheets.job_sheet_number', 2);
        $po = $this->chain('po');
        $this->postJobSheet($po, $p.'0003')->assertSessionHas('status');

        $this->assertCount(3, $attempts);
        $this->assertSame(1, JobSheet::where('po_id', $po->id)->count());
        $numbers = JobSheet::where('job_sheet_number', 'like', $p.'%')->orderBy('id')->pluck('job_sheet_number')->all();
        $this->assertSame([$p.'0001', $p.'0002', $p.'0003'], $numbers);
    }

    public function test_job_sheet_exhaustion_unrelated_violation_missing_parent_authorization_and_validation(): void
    {
        $p = $this->prefix('job_sheet');
        $po = $this->chain('po');
        $attempts = $this->failInserts(JobSheet::class, 'job_sheets.job_sheet_number', PHP_INT_MAX);
        $this->withoutExceptionHandling();
        try {
            $this->postJobSheet($po, $p.'0001');
            $this->fail('expected the conflict to surface');
        } catch (QueryException $e) {
            $this->assertStringContainsString('job_sheets.job_sheet_number', $e->getMessage());
        }
        $this->assertSame([DocumentNumberRetry::ATTEMPTS, 0], [count($attempts), JobSheet::where('po_id', $po->id)->count()]);
        JobSheet::flushEventListeners();

        // CP12J: job_sheets.po_id is now the approved one-to-one constraint (mapped); use a still-unrelated target.
        $other = $this->failInserts(JobSheet::class, 'job_sheets.pic', PHP_INT_MAX);
        try {
            $this->postJobSheet($po, $p.'0001');
            $this->fail('expected the unrelated violation to surface');
        } catch (QueryException $e) {
            $this->assertStringContainsString('job_sheets.pic', $e->getMessage());
        }
        $this->assertSame([1, 0], [count($other), JobSheet::where('po_id', $po->id)->count()]);
        JobSheet::flushEventListeners();
        $this->withExceptionHandling();

        $gone = $this->chain('po');
        PurchaseOrder::retrieved(function (PurchaseOrder $b) use ($gone) { // deleted right after route binding
            if ($b->id === $gone->id) {
                DB::table('purchase_orders')->where('id', $gone->id)->delete();
            }
        });
        $this->postJobSheet($gone, $p.'0001')->assertSessionHas('error', 'Purchase Order sudah tidak tersedia.');
        $this->postJobSheet($po, '', null)->assertSessionHasErrors('job_sheet_number');
        $this->postJobSheet($po, $p.'0001', $this->user(User::ROLE_KETUA_DPB))->assertForbidden();
        $this->assertSame(0, JobSheet::where('po_id', $po->id)->count());
    }

    // ── Delivery Order ──

    public function test_delivery_order_normal_stale_number_retry_and_format(): void
    {
        $p = $this->prefix('do');
        $this->postDo($this->chain('completed'), $p.'0001')->assertSessionHas('status', 'Delivery Order berhasil diterbitkan.');
        $this->postDo($this->chain('completed'), $p.'0001')->assertSessionHas('status');
        $attempts = $this->failInserts(DeliveryOrder::class, 'delivery_orders.do_number', 2);
        $js = $this->chain('completed');
        $this->postDo($js, $p.'0003')->assertSessionHas('status');

        $this->assertCount(3, $attempts);
        $this->assertSame([1, 'completed'], [DeliveryOrder::where('job_sheet_id', $js->id)->count(), $js->fresh()->status]);
        $this->assertSame([$p.'0001', $p.'0002', $p.'0003'], DeliveryOrder::where('do_number', 'like', $p.'%')->orderBy('id')->pluck('do_number')->all());
    }

    public function test_delivery_order_exhaustion_unrelated_violation_missing_parent_authorization_and_validation(): void
    {
        $p = $this->prefix('do');
        $js = $this->chain('completed');
        $attempts = $this->failInserts(DeliveryOrder::class, 'delivery_orders.do_number', PHP_INT_MAX);
        $this->withoutExceptionHandling();
        try {
            $this->postDo($js, $p.'0001');
            $this->fail('expected the conflict to surface');
        } catch (QueryException) {
        }
        $this->assertSame([DocumentNumberRetry::ATTEMPTS, 0], [count($attempts), DeliveryOrder::where('job_sheet_id', $js->id)->count()]);
        DeliveryOrder::flushEventListeners();

        // CP12J: delivery_orders.job_sheet_id is now the approved one-to-one constraint (mapped); use a still-unrelated target.
        $other = $this->failInserts(DeliveryOrder::class, 'delivery_orders.quantity', PHP_INT_MAX);
        try {
            $this->postDo($js, $p.'0001');
            $this->fail('expected the unrelated violation to surface');
        } catch (QueryException $e) {
            $this->assertStringContainsString('delivery_orders.quantity', $e->getMessage());
        }
        $this->assertSame(1, count($other));
        DeliveryOrder::flushEventListeners();
        $this->withExceptionHandling();

        $gone = $this->chain('completed');
        JobSheet::retrieved(function (JobSheet $b) use ($gone) {
            if ($b->id === $gone->id) {
                DB::table('job_sheets')->where('id', $gone->id)->delete();
            }
        });
        $this->postDo($gone, $p.'0001')->assertSessionHas('error', 'Job Sheet sudah tidak tersedia.');
        $this->postDo($js, $p.'0001', $this->user(User::ROLE_KETUA_LOGISTIK))->assertForbidden();
        $this->postDo($js, '')->assertSessionHasErrors('do_number');
        $this->assertSame(0, DeliveryOrder::where('job_sheet_id', $js->id)->count());
    }

    // ── Invoice ──

    public function test_invoice_normal_stale_number_retry_format_and_finance_values(): void
    {
        $p = $this->prefix('invoice');
        $calc = LegacyInvoiceCalculator::calculate(self::PRODUCTS, '100000', '0', '25000');
        $this->postInvoice($this->chain('delivered'), $p.'0001')->assertSessionHas('status', 'Invoice berhasil diterbitkan.');
        $this->postInvoice($this->chain('delivered'), $p.'0001')->assertSessionHas('status');
        $attempts = $this->failInserts(Invoice::class, 'invoices.invoice_number', 2);
        $js = $this->chain('delivered');
        $this->postInvoice($js, $p.'0003')->assertSessionHas('status');

        $this->assertCount(3, $attempts);
        $invoices = Invoice::where('invoice_number', 'like', $p.'%')->orderBy('id')->get();
        $this->assertSame([$p.'0001', $p.'0002', $p.'0003'], $invoices->pluck('invoice_number')->all());
        $money = fn ($v) => sprintf('%.2f', $v);
        foreach ($invoices as $invoice) { // GrandTotal = SubTotal − DP + Diskon + PPN + Ongkir; DPP = (SubTotal − DP) × 11/12; PPN = 12% DPP
            $this->assertSame([$money($calc['sub_total']), $calc['dpp'], $calc['tax_ppn'], $calc['grand_total'], $calc['grand_total'], 'unpaid'],
                [$money($invoice->sub_total), $money($invoice->dpp), $money($invoice->tax_ppn), $money($invoice->grand_total), $money($invoice->amount), $invoice->status]);
        }
        $this->assertSame(1, Invoice::where('job_sheet_id', $js->id)->count());
    }

    public function test_invoice_exhaustion_unrelated_violation_authorization_and_validation_leave_nothing_partial(): void
    {
        $p = $this->prefix('invoice');
        $js = $this->chain('delivered');
        $customer = $js->purchaseOrder->quotation->inquiry->customer;
        $attempts = $this->failInserts(Invoice::class, 'invoices.invoice_number', PHP_INT_MAX);
        $this->withoutExceptionHandling();
        try {
            $this->postInvoice($js, $p.'0001');
            $this->fail('expected the conflict to surface');
        } catch (QueryException) {
        }
        $this->assertSame([DocumentNumberRetry::ATTEMPTS, 0, null], [count($attempts), Invoice::count(), $customer->fresh()->address]); // address update rolled back too
        Invoice::flushEventListeners();

        $other = $this->failInserts(Invoice::class, 'invoices.job_sheet_id', PHP_INT_MAX); // the 5B unique: never retried
        try {
            $this->postInvoice($js, $p.'0001');
            $this->fail('expected the unrelated violation to surface');
        } catch (QueryException $e) {
            $this->assertStringContainsString('invoices.job_sheet_id', $e->getMessage());
        }
        $this->assertSame([1, 0], [count($other), Invoice::count()]);
        Invoice::flushEventListeners();
        $this->withExceptionHandling();

        $gone = $this->chain('delivered');
        JobSheet::retrieved(function (JobSheet $b) use ($gone) { // parent removed after binding: existing firstOrFail → 404
            if ($b->id === $gone->id) {
                DB::table('delivery_orders')->where('job_sheet_id', $gone->id)->delete();
                DB::table('job_sheets')->where('id', $gone->id)->delete();
            }
        });
        $this->postInvoice($gone, $p.'0001')->assertNotFound();
        $this->postInvoice($js, $p.'0001', $this->user(User::ROLE_KETUA_FINANCE))->assertForbidden();
        $this->postInvoice($js, '')->assertSessionHasErrors('invoice_number');
        $this->assertSame(0, Invoice::count());
    }

    public function test_existing_document_numbers_are_never_rewritten(): void
    {
        $js = $this->chain('delivered');
        $before = [JobSheet::orderBy('id')->pluck('job_sheet_number')->all(), DeliveryOrder::orderBy('id')->pluck('do_number')->all()];
        $this->postInvoice($js, $this->prefix('invoice').'0001')->assertSessionHas('status');
        $this->postJobSheet($this->chain('po'), $this->prefix('job_sheet').'0001')->assertSessionHas('status');
        $this->assertSame($before[0], array_slice(JobSheet::orderBy('id')->pluck('job_sheet_number')->all(), 0, count($before[0])));
        $this->assertSame($before[1], DeliveryOrder::orderBy('id')->pluck('do_number')->all());
    }
}
