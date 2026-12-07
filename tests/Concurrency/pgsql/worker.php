<?php

/*
 * One independent PostgreSQL connection per process.
 * Usage: php worker.php <invoice|receipt|ppc> <id> <mode> [start_at_ms] [hold_ms] [lock_timeout_ms]
 *   mode=request : run the real controller action
 *   mode=hold    : BEGIN, lock the parent row FOR UPDATE, sleep hold_ms, run the action, COMMIT
 *   mode=abort   : BEGIN, lock the parent row, sleep hold_ms, ROLLBACK (simulated failure before commit)
 */

use App\Http\Controllers\FinanceInvoiceController;
use App\Http\Controllers\FinanceReceiptController;
use App\Http\Controllers\PpcJobSheetController;
use App\Models\Invoice;
use App\Models\JobSheet;
use App\Support\LegacyInvoiceCalculator;
use App\Support\LegacyTerbilang;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

$app = require __DIR__.'/bootstrap.php';

[, $kind, $id, $mode] = $argv;
$startAt = (int) ($argv[4] ?? 0);
$holdMs = (int) ($argv[5] ?? 0);
$lockTimeout = (int) ($argv[6] ?? 0);

if ($lockTimeout > 0) {
    DB::statement("SET lock_timeout = '{$lockTimeout}ms'");
}

$action = function () use ($kind, $id, $app) {
    $request = Request::create('/', 'POST');
    $request->setLaravelSession($session = $app['session']->driver('array'));
    $app->instance('request', $request);

    if ($kind === 'ppc') {
        $request->merge(['status' => 'in_progress', 'from' => 'pending']);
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
        DB::beginTransaction();
        in_array($kind, ['invoice', 'ppc'], true)
            ? JobSheet::whereKey($id)->lockForUpdate()->first()
            : Invoice::whereKey($id)->lockForUpdate()->first();
        usleep($holdMs * 1000);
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
