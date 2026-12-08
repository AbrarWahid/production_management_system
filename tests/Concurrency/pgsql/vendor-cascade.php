<?php

/*
 * Phase 9 · Checkpoint 7A (AUDIT-ONLY) — what a vendor deletion does on PostgreSQL. Runs ONLY on the
 * isolated `production_management_test` (guarded in bootstrap.php). Every deletion happens inside a
 * transaction that is rolled back; the rollback is verified.
 *
 * Run: php tests/Concurrency/pgsql/vendor-cascade.php → docs/redesign/evidence/phase-9/pgsql-vendor-cascade.json
 */

use App\Http\Controllers\DpbInquiryController;
use App\Http\Controllers\DpbJobSheetController;
use App\Http\Controllers\FinanceVendorPaymentController;
use App\Http\Controllers\LogistikOutboundPoController;
use App\Models\Inquiry;
use App\Models\JobSheet;
use App\Models\User;
use App\Models\Vendor;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

$app = require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';

$tables = ['vendors', 'vendor_quotations', 'outbound_pos', 'job_sheets', 'delivery_orders', 'invoices', 'receipts', 'inquiries', 'quotations', 'purchase_orders'];
$counts = fn () => collect($tables)->mapWithKeys(fn ($t) => [$t => DB::table($t)->count()])->all();

$render = function (string $label, callable $call) use ($app): array {
    $r = Request::create('/', 'GET');
    $r->headers->set('X-Inertia', 'true');
    $r->setLaravelSession($app['session']->driver('array'));
    $app->instance('request', $r);
    try {
        $res = $call();
        $res = method_exists($res, 'toResponse') ? $res->toResponse($r) : $res;
        $page = json_decode($res->getContent(), true);

        return ['page' => $label, 'status' => $res->getStatusCode(), 'component' => $page['component'] ?? null, 'props' => $page['props'] ?? null];
    } catch (Throwable $e) {
        return ['page' => $label, 'status' => 'EXCEPTION', 'error' => class_basename($e).': '.mb_substr($e->getMessage(), 0, 160)];
    }
};

$scenario = function (string $name, string $jobStatus, string $poStatus, string $paymentStatus, bool $downstream, string $via) use ($counts, $render): array {
    fixture(true);
    DB::table('vendors')->where('name', 'like', 'Vendor CP7A%')->delete(); // test DB only; leftovers from earlier runs
    $jobSheet = JobSheet::query()->firstOrFail();
    $inquiry = Inquiry::query()->firstOrFail();
    $vendor = Vendor::create(['name' => 'Vendor CP7A '.$name, 'email' => 'v@cp7a.test']);
    $other = Vendor::create(['name' => 'Vendor CP7A lain '.$name]);
    DB::table('inquiries')->where('id', $inquiry->id)->update(['feasibility_status' => 'feasible_outhouse']);
    DB::table('vendor_quotations')->insert(['inquiry_id' => $inquiry->id, 'vendor_id' => $vendor->id, 'amount' => 500000, 'status' => 'pending', 'created_at' => now(), 'updated_at' => now()]);
    DB::table('job_sheets')->where('id', $jobSheet->id)->update(['execution_type' => 'outhouse', 'status' => $jobStatus]);
    DB::table('outbound_pos')->insert(['job_sheet_id' => $jobSheet->id, 'vendor_id' => $vendor->id, 'po_number' => 'POV-CP7A-1', 'status' => $poStatus, 'amount' => 500000, 'payment_status' => $paymentStatus, 'created_at' => now(), 'updated_at' => now()]);
    if (! $downstream) {
        DB::table('invoices')->delete();
        DB::table('delivery_orders')->delete();
    }

    $staff = fn (string $role) => User::firstOrCreate(['email' => "$role@cp7a.test"], ['name' => $role, 'password' => bcrypt('x'), 'role' => $role]);
    $pages = function () use ($render, $inquiry, $jobSheet, $staff) {
        Auth::login($staff(User::ROLE_STAFF_LOGISTIK));
        $out = [$render('Logistik · PO Vendor (index)', fn () => app(LogistikOutboundPoController::class)->index())];
        $out[] = $render('Logistik · Buat PO Vendor untuk Job Sheet', fn () => app(LogistikOutboundPoController::class)->create(JobSheet::findOrFail($jobSheet->id)));
        Auth::login($staff(User::ROLE_STAFF_FINANCE));
        $out[] = $render('Finance · Pembayaran Vendor (index)', fn () => app(FinanceVendorPaymentController::class)->index());
        Auth::login($staff(User::ROLE_STAFF_DPB));
        $out[] = $render('DPB · Detail Inquiry', fn () => app(DpbInquiryController::class)->show(Inquiry::findOrFail($inquiry->id)));
        $out[] = $render('DPB · Daftar Job Sheet', fn () => app(DpbJobSheetController::class)->index());

        return $out;
    };

    $before = $counts();
    $pagesBefore = $pages();
    $jobBefore = (array) DB::table('job_sheets')->where('id', $jobSheet->id)->first();

    DB::beginTransaction();
    $error = null;
    try {
        $via === 'eloquent' ? Vendor::findOrFail($vendor->id)->delete() : DB::delete('delete from vendors where id = ?', [$vendor->id]);
    } catch (Throwable $e) {
        $error = class_basename($e).' '.($e->errorInfo[0] ?? '');
    }
    $after = $counts();
    $jobAfter = (array) DB::table('job_sheets')->where('id', $jobSheet->id)->first();
    $pagesAfter = $pages();
    DB::rollBack();
    $restored = $counts();

    $summarise = fn (array $p) => array_map(fn ($x) => ['page' => $x['page'], 'status' => $x['status'], 'detail' => $x['error'] ?? match ($x['page']) {
        'Logistik · PO Vendor (index)' => 'baris PO: '.count($x['props']['outboundPos']['data'] ?? $x['props']['outboundPos'] ?? []),
        'Finance · Pembayaran Vendor (index)' => 'baris pembayaran: '.count($x['props']['vendorPayments']['data'] ?? $x['props']['vendorPayments'] ?? []),
        'Logistik · Buat PO Vendor untuk Job Sheet' => 'vendor terpilih: '.json_encode($x['props']['selectedVendor']['name'] ?? null).', vendor tersedia: '.count($x['props']['vendors'] ?? []),
        default => 'komponen '.$x['component'],
    }], $p);

    return [
        'scenario' => $name, 'delete_via' => $via, 'job_sheet_status' => $jobStatus, 'po_status' => $poStatus, 'po_payment_status' => $paymentStatus,
        'delete_error' => $error, 'counts_before' => $before, 'counts_after_delete' => $after, 'counts_after_rollback' => $restored,
        'rollback_ok' => $restored === $before, 'job_sheet_unchanged' => $jobBefore == $jobAfter,
        'job_sheet_after' => ['exists' => $jobAfter !== [], 'status' => $jobAfter['status'] ?? null, 'execution_type' => $jobAfter['execution_type'] ?? null],
        'pages_before' => $summarise($pagesBefore), 'pages_after' => $summarise($pagesAfter),
    ];
};

$report = [
    $scenario('selesai & dibayar', 'completed', 'completed', 'paid', true, 'sql'),
    $scenario('sedang dikerjakan vendor', 'in_progress', 'pending', 'unpaid', false, 'eloquent'),
];
fixture(false);
DB::table('vendors')->where('name', 'like', 'Vendor CP7A%')->delete();

file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-vendor-cascade.json', json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
foreach ($report as $s) {
    echo "== {$s['scenario']} (hapus via {$s['delete_via']}) error=".json_encode($s['delete_error'])." rollback_ok=".json_encode($s['rollback_ok'])." job_sheet_unchanged=".json_encode($s['job_sheet_unchanged'])."\n";
    foreach ($s['counts_before'] as $t => $n) {
        if ($n !== $s['counts_after_delete'][$t]) {
            echo "   $t: $n → {$s['counts_after_delete'][$t]}\n";
        }
    }
    echo '   job sheet: '.json_encode($s['job_sheet_after'])."\n";
    foreach ($s['pages_after'] as $i => $p) {
        echo "   {$p['page']}: sebelum {$s['pages_before'][$i]['status']} ({$s['pages_before'][$i]['detail']}) → sesudah {$p['status']} ({$p['detail']})\n";
    }
}
