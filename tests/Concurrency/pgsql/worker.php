<?php

/*
 * One independent PostgreSQL connection per process.
 * Usage: php worker.php <invoice|receipt|ppc|vendor> <id> <mode> [start_at_ms] [hold_ms] [lock_timeout_ms] [status] [from]
 *   mode=request : run the real controller action
 *   mode=hold    : BEGIN, lock the parent row FOR UPDATE, sleep hold_ms, run the action, COMMIT
 *   mode=abort   : BEGIN, lock the parent row, sleep hold_ms, ROLLBACK (simulated failure before commit)
 */

use App\Http\Controllers\FinanceInvoiceController;
use App\Http\Controllers\FinanceReceiptController;
use App\Http\Controllers\PpcJobSheetController;
use App\Http\Controllers\LogistikOutboundPoController;
use App\Models\OutboundPo;
use App\Models\Invoice;
use App\Models\JobSheet;
use App\Support\LegacyInvoiceCalculator;
use App\Support\LegacyTerbilang;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

$app = require __DIR__.'/bootstrap.php';
// CP12H (test-only): PMS_GATE = advisory lock the parent holds; a hold/abort worker keeps its row lock until the parent
// releases the gate (deterministic, instead of sleeping hold_ms). PMS_LABEL = application_name for pg_stat_activity.
// PMS_HARNESS_FAULT injects harness faults: crash | throw | never_ready.
$gate = (int) getenv('PMS_GATE');
$fault = (string) getenv('PMS_HARNESS_FAULT');
if ($label = getenv('PMS_LABEL')) {
    DB::selectOne("select set_config('application_name', ?, false)", [$label]);
}
if ($fault === 'crash') {
    exit(9); // dies before any request, without output
}

[, $kind, $id, $mode] = $argv;
$startAt = (int) ($argv[4] ?? 0);
$holdMs = (int) ($argv[5] ?? 0);
$lockTimeout = (int) ($argv[6] ?? 0);
$target = $argv[7] ?? 'in_progress';
$from = $argv[8] ?? 'pending';

if ($lockTimeout > 0) {
    DB::statement("SET lock_timeout = '{$lockTimeout}ms'");
}

$action = function () use ($kind, $id, $app, $target, $from) {
    $request = Request::create('/', 'POST');
    $request->setLaravelSession($session = $app['session']->driver('array'));
    $app->instance('request', $request);

    if ($kind === 'vendor') {
        $request->merge(['status' => $target]);
        app(LogistikOutboundPoController::class)->updateStatus($request, OutboundPo::findOrFail($id));
    } elseif ($kind === 'ppc') {
        $request->merge(['status' => $target, 'from' => $from]);
        app(PpcJobSheetController::class)->updateStatus($request, JobSheet::findOrFail($id));
    } elseif ($kind === 'invoice') {
        $jobSheet = JobSheet::with('purchaseOrder.quotation')->findOrFail($id);
        $products = $jobSheet->purchaseOrder->quotation->products;
        $calc = LegacyInvoiceCalculator::calculate($products, 0, 0, 0);
        $request->merge(['address' => 'Jl. Uji', 'up' => null, 'remarks' => null, 'invoice_number' => 'Inv-CC-'.getmypid(), 'date' => '2026-12-07', 'down_payment' => 0, 'discount' => 0, 'shipping_cost' => 0,
            'products' => $products, 'sub_total' => $calc['sub_total'], 'dpp' => $calc['dpp'], 'tax_ppn' => $calc['tax_ppn'], 'grand_total' => $calc['grand_total']]);
        app(FinanceInvoiceController::class)->store($request, $jobSheet);
    } else {
        $invoice = Invoice::findOrFail($id);
        $request->merge(['received_from' => 'PT Uji', 'amount_text' => LegacyTerbilang::text((float) $invoice->grand_total), 'payment_for' => "Pelunasan 100%\n1 pcs",
            'payment_method' => 'Transfer', 'amount' => $invoice->grand_total]);
        app(FinanceReceiptController::class)->store($request, $invoice);
    }

    if ($GLOBALS['fault'] === 'throw') {
        throw new RuntimeException('injected non-query failure');
    }

    return $session->get('status') ? 'created' : 'rejected: '.$session->get('error');
};

if ($startAt > 0) {
    while ((int) (microtime(true) * 1000) < $startAt) {
        usleep(1000);
    }
}

$t0 = microtime(true);
try {
    if ($mode === 'request') {
        $result = $action();
    } else {
        if ($fault === 'never_ready') {
            sleep(60); // never reaches the lock within the harness bound
        }
        DB::beginTransaction();
        match ($kind) {
            'invoice', 'ppc' => JobSheet::whereKey($id)->lockForUpdate()->first(),
            // Same lock order as the controller: Job Sheet first, then the vendor PO.
            'vendor' => [JobSheet::whereKey(OutboundPo::findOrFail($id)->job_sheet_id)->lockForUpdate()->first(), OutboundPo::whereKey($id)->lockForUpdate()->first()],
            default => Invoice::whereKey($id)->lockForUpdate()->first(),
        };
        if ($gate > 0) {
            DB::selectOne('select pg_advisory_lock(?)', [$gate]);   // blocks until the parent releases the gate
            DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
        } else {
            usleep($holdMs * 1000);
        }
        if ($mode === 'abort') {
            DB::rollBack();
            $result = 'aborted';
        } else {
            $result = $action();
            DB::commit();
        }
    }
} catch (ValidationException $e) {
    $result = 'validation: '.json_encode($e->errors());
} catch (Throwable $e) {
    DB::rollBack();
    $result = 'exception: '.class_basename($e).' '.($e->getCode() ?: '').' '.substr($e->getMessage(), 0, 80);
}

echo json_encode(['pid' => getmypid(), 'mode' => $mode, 'result' => $result, 'ms' => (int) ((microtime(true) - $t0) * 1000)]), PHP_EOL;
