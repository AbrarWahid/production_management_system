<?php

/*
 * Phase 9 · Checkpoint 8A (AUDIT-ONLY) — what each deletion removes, on the isolated PostgreSQL database
 * `production_management_test` (guarded in bootstrap.php). Everything runs in ONE outer transaction
 * that is rolled back; each scenario runs in its own savepoint. The test DB's vendor FKs are switched to
 * RESTRICT inside that transaction only, to mirror the development database after CP7F.
 *
 * Run: php tests/Concurrency/pgsql/cascade-audit.php → docs/redesign/evidence/phase-9/pgsql-cascade-audit.json
 */

use App\Http\Controllers\DpbJobSheetController;
use App\Http\Controllers\DpbQuotationController;
use App\Models\Invoice;
use App\Models\JobSheet;
use App\Models\Quotation;
use App\Models\User;
use Illuminate\Contracts\Http\Kernel as HttpKernel;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

$app = require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';
config(['session.driver' => 'array', 'cache.default' => 'array']);

$TABLES = ['users', 'inquiries', 'vendor_quotations', 'quotations', 'purchase_orders', 'job_sheets', 'outbound_pos', 'delivery_orders', 'invoices', 'receipts', 'payments', 'vendors'];
$counts = fn () => collect($TABLES)->mapWithKeys(fn ($t) => [$t => DB::table($t)->count()])->all();
$diff = fn (array $a, array $b) => collect($a)->map(fn ($n, $t) => $b[$t] - $n)->filter()->all();

// CP8E/CP9B: this script characterises the historical CASCADE behaviour (CP8A), including the upstream chain
// (S4–S7). The RESTRICT behaviour is covered by finance-restrict-migration.php (8E) and
// upstream-restrict-migration.php (9B); refuse to run rather than report a misleading matrix.
$cascadeRules = array_map(fn ($r) => substr($r->d, strrpos($r->d, ' ') + 1), DB::select("select pg_get_constraintdef(oid) d from pg_constraint where conname in ('receipts_invoice_id_foreign', 'invoices_job_sheet_id_foreign', 'outbound_pos_job_sheet_id_foreign', 'delivery_orders_job_sheet_id_foreign', 'inquiries_customer_id_foreign', 'quotations_inquiry_id_foreign', 'vendor_quotations_inquiry_id_foreign', 'purchase_orders_quotation_id_foreign', 'job_sheets_po_id_foreign')"));
if ($cascadeRules !== array_fill(0, 9, 'CASCADE')) {
    fwrite(STDERR, "cascade-audit.php membutuhkan baseline CASCADE pada FK dokumen (4) dan hulu (5); gunakan harness migration 8E/9B untuk RESTRICT.\n");
    exit(1);
}

fixture(true); // isolated test DB: fixture rows only (customer, inquiry, quotation, PO, completed job sheet, DO, invoice)
DB::beginTransaction();
$report = ['mirror' => 'vendor FKs RESTRICT (as development after CP7F), inside the rolled-back transaction'];
try {
    DB::unprepared("ALTER TABLE outbound_pos DROP CONSTRAINT outbound_pos_vendor_id_foreign, ADD CONSTRAINT outbound_pos_vendor_id_foreign FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT;
        ALTER TABLE vendor_quotations DROP CONSTRAINT vendor_quotations_vendor_id_foreign, ADD CONSTRAINT vendor_quotations_vendor_id_foreign FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT;");

    // ── Full chain: customer → inquiry (+VQ) → quotation → PO → job sheet (completed, outhouse) → vendor PO (paid), DO, invoice (paid) → receipt; + payment row ──
    $now = now();
    $customer = User::where('role', User::ROLE_CUSTOMER)->firstOrFail();
    $inquiryId = DB::table('inquiries')->value('id');
    $quotationId = DB::table('quotations')->value('id');
    $poId = DB::table('purchase_orders')->value('id');
    $jsId = DB::table('job_sheets')->value('id');
    $invoiceId = DB::table('invoices')->value('id');
    DB::table('inquiries')->where('id', $inquiryId)->update(['feasibility_status' => 'feasible_outhouse']);
    DB::table('job_sheets')->where('id', $jsId)->update(['execution_type' => 'outhouse', 'status' => 'completed']);
    DB::table('invoices')->where('id', $invoiceId)->update(['status' => 'paid']);
    $vendorId = DB::table('vendors')->insertGetId(['name' => 'Vendor CP8A', 'created_at' => $now, 'updated_at' => $now]);
    DB::table('vendor_quotations')->insert(['inquiry_id' => $inquiryId, 'vendor_id' => $vendorId, 'amount' => 500000, 'status' => 'accepted', 'created_at' => $now, 'updated_at' => $now]);
    DB::table('outbound_pos')->insert(['job_sheet_id' => $jsId, 'vendor_id' => $vendorId, 'po_number' => 'POV-CP8A', 'status' => 'completed', 'amount' => 750000, 'payment_status' => 'paid', 'created_at' => $now, 'updated_at' => $now]);
    $receiptId = DB::table('receipts')->insertGetId(['invoice_id' => $invoiceId, 'received_from' => 'PT Uji', 'amount' => '1110000.00', 'amount_text' => 'Satu Juta Seratus Sepuluh Ribu Rupiah', 'payment_for' => 'Pelunasan', 'payment_method' => 'Transfer', 'created_at' => $now, 'updated_at' => $now]);
    DB::table('payments')->insert(['reference_id' => $invoiceId, 'reference_type' => Invoice::class, 'amount_paid' => '1110000.00', 'created_at' => $now, 'updated_at' => $now]);
    $staff = fn (string $role) => User::firstOrCreate(['email' => "$role@cp8a.test"], ['name' => $role, 'password' => bcrypt('x'), 'role' => $role]);
    foreach ([User::ROLE_STAFF_FINANCE, User::ROLE_STAFF_LOGISTIK, User::ROLE_STAFF_PPC, User::ROLE_STAFF_DPB] as $role) {
        $staff($role);
    }
    $base = $counts();
    $report['chain'] = $base;

    $http = $app->make(HttpKernel::class);
    $pages = function () use ($http, $staff, $customer) {
        $out = [];
        foreach ([
            ['Finance · Invoice', User::ROLE_STAFF_FINANCE, '/finance/invoices'], ['Finance · Kuitansi', User::ROLE_STAFF_FINANCE, '/finance/receipts'],
            ['Finance · Pembayaran Vendor', User::ROLE_STAFF_FINANCE, '/finance/vendor-payments'], ['Logistik · Delivery Order', User::ROLE_STAFF_LOGISTIK, '/logistik/delivery-orders'],
            ['Logistik · PO Vendor', User::ROLE_STAFF_LOGISTIK, '/logistik/outbound-pos'], ['PPC · Kanban', User::ROLE_STAFF_PPC, '/ppc/job-sheets'],
            ['DPB · Job Sheet', User::ROLE_STAFF_DPB, '/dpb/job-sheets'], ['Customer · Invoice', null, '/customer/invoices'],
        ] as [$label, $role, $uri]) {
            Auth::forgetGuards();
            Auth::guard('web')->setUser($role ? $staff($role) : $customer);
            $out[$label] = $http->handle(Request::create($uri, 'GET'))->getStatusCode();
        }
        Auth::forgetGuards();

        return $out;
    };
    $report['pages_before'] = $pages();

    $scenario = function (string $name, callable $action, bool $renderPages = false) use ($counts, $diff, $pages, &$report) {
        DB::statement('savepoint s');
        $before = $counts();
        $sqlstate = null;
        try {
            $note = $action();
        } catch (QueryException $e) {
            $sqlstate = $e->errorInfo[0] ?? 'unknown';
            DB::statement('rollback to savepoint s');
            DB::statement('savepoint s');
        }
        $row = ['scenario' => $name, 'sqlstate' => $sqlstate, 'removed' => array_map(fn ($n) => -$n, $diff($before, $counts())), 'note' => $note ?? null];
        if ($renderPages && $sqlstate === null) {
            $row['pages_after'] = $pages();
        }
        DB::statement('rollback to savepoint s');
        $row['restored'] = $counts() === $before;
        $report['scenarios'][] = $row;
    };

    $jobSheetStatus = fn () => DB::table('job_sheets')->value('status');
    $scenario('S1 hapus kuitansi (SQL)', function () use ($receiptId, $invoiceId) {
        DB::delete('delete from receipts where id = ?', [$receiptId]);

        return ['invoice_status_tersisa' => DB::table('invoices')->where('id', $invoiceId)->value('status')];
    });
    $scenario('S2 hapus invoice (SQL)', function () use ($invoiceId, $jobSheetStatus) {
        DB::delete('delete from invoices where id = ?', [$invoiceId]);

        return ['payments_yatim' => DB::table('payments')->where('reference_type', Invoice::class)->whereNotIn('reference_id', DB::table('invoices')->select('id'))->count(), 'job_sheet_status' => $jobSheetStatus()];
    }, true);
    $scenario('S3 hapus Job Sheet completed (SQL)', fn () => DB::delete('delete from job_sheets where id = ?', [$jsId]), true);
    $scenario('S3b hapus Job Sheet completed (Eloquent)', fn () => JobSheet::findOrFail($jsId)->delete());
    $scenario('S4 hapus Purchase Order customer (SQL)', fn () => DB::delete('delete from purchase_orders where id = ?', [$poId]));
    $scenario('S5 hapus Quotation approved (SQL)', fn () => DB::delete('delete from quotations where id = ?', [$quotationId]));
    $scenario('S5b hapus Quotation approved (Eloquent)', fn () => Quotation::findOrFail($quotationId)->delete());
    $scenario('S6 hapus Inquiry (SQL)', fn () => DB::delete('delete from inquiries where id = ?', [$inquiryId]));
    $scenario('S7 hapus akun Customer (SQL)', fn () => DB::delete('delete from users where id = ?', [$customer->id]));
    $scenario('S7b hapus akun Customer (Eloquent)', fn () => User::findOrFail($customer->id)->delete());
    $scenario('S8 hapus Vendor (SQL; RESTRICT seperti development)', fn () => DB::delete('delete from vendors where id = ?', [$vendorId]));
    $scenario('S9 hapus Delivery Order saja (SQL)', function () use ($jobSheetStatus) {
        DB::delete('delete from delivery_orders');

        return ['job_sheet_status' => $jobSheetStatus()];
    });
    $scenario('S10 hapus PO Vendor saja (SQL)', function () use ($jobSheetStatus) {
        DB::delete('delete from outbound_pos');

        return ['job_sheet_status' => $jobSheetStatus()];
    });
    $scenario('S11 hapus Vendor Quotation saja (SQL)', fn () => DB::delete('delete from vendor_quotations'));

    // ── Application guards: fresh state → blocked; stale route-bound model → ? ──
    $call = function (callable $fn) use ($app) {
        $r = Request::create('/', 'DELETE');
        $r->setLaravelSession($session = $app['session']->driver('array'));
        $session->flush();
        $app->instance('request', $r);
        $fn();

        return $session->get('status') ? 'status: '.$session->get('status') : 'error: '.$session->get('error');
    };
    $scenario('A1 DpbQuotationController::destroy, quotation approved (state segar)', fn () => ['respons' => $call(fn () => app(DpbQuotationController::class)->destroy(Quotation::findOrFail($quotationId)))]);
    $scenario('A2 DpbJobSheetController::destroy, Job Sheet completed (state segar)', fn () => ['respons' => $call(fn () => app(DpbJobSheetController::class)->destroy(JobSheet::findOrFail($jsId)))]);
    $scenario('A3 Quotation destroy dengan model basi: dimuat saat pending, lalu customer menyetujui + PO terbit sebelum destroy', function () use ($call, $inquiryId, $now) {
        $q = Quotation::create(['inquiry_id' => $inquiryId, 'quotation_number' => 'Q-CP8A-STALE', 'products' => [], 'total_amount' => 10, 'status' => 'pending_customer_approval']);
        $stale = Quotation::findOrFail($q->id); // route-model binding snapshot
        DB::table('quotations')->where('id', $q->id)->update(['status' => 'approved']); // concurrent approval (committed first)
        DB::table('purchase_orders')->insert(['quotation_id' => $q->id, 'po_number' => 'PO-CP8A-STALE', 'issued_date' => '2026-12-09', 'created_at' => $now, 'updated_at' => $now]);
        $resp = $call(fn () => app(DpbQuotationController::class)->destroy($stale));

        return ['respons' => $resp, 'quotation_approved_masih_ada' => DB::table('quotations')->where('id', $q->id)->exists(), 'po_customer_masih_ada' => DB::table('purchase_orders')->where('po_number', 'PO-CP8A-STALE')->exists()];
    });
    $scenario('A4 Job Sheet destroy dengan model basi: dimuat saat pending, lalu Logistik menerbitkan PO Vendor sebelum destroy', function () use ($call, $poId, $vendorId, $now) {
        $js = JobSheet::create(['po_id' => $poId, 'job_sheet_number' => 'JS-CP8A-STALE', 'execution_type' => 'outhouse', 'status' => 'pending', 'delivery_date' => '2026-12-09']);
        $stale = JobSheet::findOrFail($js->id);
        DB::table('outbound_pos')->insert(['job_sheet_id' => $js->id, 'vendor_id' => $vendorId, 'po_number' => 'POV-CP8A-STALE', 'status' => 'pending', 'amount' => 1, 'payment_status' => 'unpaid', 'created_at' => $now, 'updated_at' => $now]);
        DB::table('job_sheets')->where('id', $js->id)->update(['status' => 'in_progress']); // LogistikOutboundPoController::store effect
        $resp = $call(fn () => app(DpbJobSheetController::class)->destroy($stale));

        return ['respons' => $resp, 'job_sheet_masih_ada' => DB::table('job_sheets')->where('id', $js->id)->exists(), 'po_vendor_masih_ada' => DB::table('outbound_pos')->where('po_number', 'POV-CP8A-STALE')->exists()];
    });
    $report['all_restored'] = collect($report['scenarios'])->every(fn ($s) => $s['restored']) && $counts() === $base;
} finally {
    DB::rollBack();
}
fixture(false);
DB::table('vendors')->where('name', 'Vendor CP8A')->delete();
$fkAfter = array_map(fn ($r) => substr($r->d, strrpos($r->d, ' ') + 1), DB::select("select pg_get_constraintdef(oid) d from pg_constraint where conname in ('outbound_pos_vendor_id_foreign', 'vendor_quotations_vendor_id_foreign') order by conname"));
$report['test_db_after'] = ['vendor_fks' => $fkAfter, 'payments' => DB::table('payments')->count(), 'users_cp8a' => DB::table('users')->where('email', 'like', '%@cp8a.test')->count()];

file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-cascade-audit.json', json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
echo 'chain: '.json_encode($report['chain'])."\npages before: ".json_encode($report['pages_before'], JSON_UNESCAPED_UNICODE)."\n";
foreach ($report['scenarios'] as $s) {
    echo str_pad($s['scenario'], 100).' | '.($s['sqlstate'] ? "DITOLAK {$s['sqlstate']}" : 'hapus: '.json_encode($s['removed'])).($s['note'] ? ' | '.json_encode($s['note'], JSON_UNESCAPED_UNICODE) : '').(isset($s['pages_after']) ? ' | pages: '.json_encode($s['pages_after'], JSON_UNESCAPED_UNICODE) : '').' | restored='.json_encode($s['restored'])."\n";
}
echo 'all_restored: '.json_encode($report['all_restored']).' | test DB after: '.json_encode($report['test_db_after'])."\n";
