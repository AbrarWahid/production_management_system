<?php

/*
 * Phase 9 · Checkpoint 6D (AUDIT-ONLY) — decimal precision matrix on the isolated PostgreSQL database
 * `production_management_test` (guarded in bootstrap.php). Characterises; changes no application code.
 *
 * Run: php tests/Concurrency/pgsql/decimal-matrix.php
 * Output: docs/redesign/evidence/phase-9/pgsql-decimal-matrix.json
 */

use App\Http\Controllers\FinanceInvoiceController;
use App\Http\Controllers\FinanceReceiptController;
use App\Models\Invoice;
use App\Models\JobSheet;
use App\Models\Quotation;
use App\Support\LegacyInvoiceCalculator;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

$app = require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';

$VALUES = ['0.00', '0.01', '0.50', '1.00', '1.50', '4110.89', '999999.99', '1000000000.01', '999999999999.99',
    '1000000000000.00', '1000000000000.01', '9999999999999.00', '9999999999999.99'];

$request = function (array $data = [], bool $inertia = false) use ($app) {
    $r = Request::create('/', 'POST', $data);
    if ($inertia) {
        $r->headers->set('X-Inertia', 'true');
    }
    $r->setLaravelSession($session = $app['session']->driver('array'));
    $app->instance('request', $r);

    return [$r, $session];
};

$rows = [];
foreach ($VALUES as $value) {
    [, $invoiceId] = fixture(true);
    DB::table('invoices')->where('id', $invoiceId)->update(['grand_total' => $value, 'amount' => $value]);

    $raw = DB::table('invoices')->where('id', $invoiceId)->value('grand_total');
    $model = Invoice::findOrFail($invoiceId);
    $cast = $model->grand_total;

    [$r] = $request([], true);
    $page = app(FinanceReceiptController::class)->create($model)->toResponse($r)->getData(true);
    $propsGrandTotal = $page['props']['invoice']['grand_total'] ?? null;
    $jsonText = json_encode(['grand_total' => $propsGrandTotal]);

    // Browser: amount = Number(invoice.grand_total) → JSON number → PHP json_decode → float.
    $requestFloat = json_decode(json_encode(['a' => (float) $propsGrandTotal]), true)['a'];
    $serverCheck = LegacyInvoiceCalculator::toFixed2(LegacyInvoiceCalculator::number($requestFloat)) === LegacyInvoiceCalculator::toFixed2((float) $cast);

    $stored = null;
    $outcome = 'ditahan: terbilang belum tersedia';
    if ($page['props']['terbilangAvailable']) {
        [$r, $session] = $request(['received_from' => 'PT Uji', 'amount_text' => $page['props']['amountText'], 'payment_for' => $page['props']['initialPaymentFor'],
            'payment_method' => 'Transfer', 'amount' => $requestFloat]);
        try {
            app(FinanceReceiptController::class)->store($r, $model);
            $outcome = $session->get('status') ? 'kuitansi terbit' : 'ditolak: '.$session->get('error');
        } catch (ValidationException $e) {
            $outcome = 'validasi: '.json_encode($e->errors(), JSON_UNESCAPED_UNICODE);
        }
        $stored = DB::table('receipts')->where('invoice_id', $invoiceId)->value('amount');
    }

    $rows[] = [
        'value' => $value, 'db_raw' => $raw, 'eloquent_cast' => $cast, 'float_of_cast' => sprintf('%.2F', (float) $cast),
        'inertia_prop' => $propsGrandTotal, 'json' => $jsonText, 'request_float' => sprintf('%.2F', $requestFloat),
        'terbilang_available' => $page['props']['terbilangAvailable'], 'amount_check_passes' => $serverCheck,
        'receipt_outcome' => $outcome, 'receipt_amount_stored' => $stored,
        'raw_equals_cast' => rtrim(rtrim((string) $raw, '0'), '.') === rtrim(rtrim((string) $cast, '0'), '.'),
    ];
}

// Write paths: a PHP float given to the decimal:2 cast (sub_total from LegacyInvoiceCalculator, quotation total_amount).
$write = [];
foreach (['1000000000.01', '999999999999.99', '1000000000000.01', '9999999999999.99'] as $value) {
    [$jobSheetId] = fixture(false);
    $jobSheet = JobSheet::with('purchaseOrder.quotation')->findOrFail($jobSheetId);
    $products = [['name' => 'Uji', 'quantity' => 1, 'material' => null, 'unit_price' => (float) $value, 'total_price' => (float) $value]];
    try {
        $jobSheet->purchaseOrder->quotation->update(['products' => $products, 'total_amount' => (float) $value]);
        $quotationRaw = DB::table('quotations')->where('id', $jobSheet->purchaseOrder->quotation->id)->value('total_amount');
    } catch (Throwable $e) {
        $quotationRaw = 'EXCEPTION '.class_basename($e).' '.($e->errorInfo[0] ?? $e->getCode()).' (float → decimal:2 cast → '.var_export((string) (float) $value, true).')';
        // Keep going with the exact string so the invoice path can still be observed.
        DB::table('quotations')->where('id', $jobSheet->purchaseOrder->quotation->id)->update(['products' => json_encode($products), 'total_amount' => $value]);
        $jobSheet->load('purchaseOrder.quotation');
    }

    $calc = LegacyInvoiceCalculator::calculate($products, 0, 0, 0);
    [$r, $session] = $request(['address' => 'Jl. Uji', 'invoice_number' => 'Inv-DM-'.str_replace('.', '', $value), 'date' => '2026-12-09', 'up' => null, 'remarks' => null,
        'down_payment' => 0, 'discount' => 0, 'shipping_cost' => 0, 'products' => $products,
        'sub_total' => $calc['sub_total'], 'dpp' => $calc['dpp'], 'tax_ppn' => $calc['tax_ppn'], 'grand_total' => $calc['grand_total']]);
    try {
        app(FinanceInvoiceController::class)->store($r, $jobSheet);
        $outcome = $session->get('status') ? 'invoice terbit' : 'ditolak: '.$session->get('error');
    } catch (ValidationException $e) {
        $outcome = 'validasi: '.json_encode($e->errors(), JSON_UNESCAPED_UNICODE);
    } catch (Throwable $e) {
        $outcome = 'EXCEPTION '.class_basename($e).' '.($e->errorInfo[0] ?? $e->getCode());
    }
    $inv = DB::table('invoices')->where('job_sheet_id', $jobSheetId)->first();
    $write[] = [
        'value' => $value, 'quotation_total_amount_stored' => $quotationRaw, 'calculator_sub_total' => sprintf('%.2F', $calc['sub_total']),
        'calculator_grand_total' => $calc['grand_total'], 'invoice_outcome' => $outcome,
        'invoice_sub_total_stored' => $inv->sub_total ?? null, 'invoice_dpp_stored' => $inv->dpp ?? null, 'invoice_tax_ppn_stored' => $inv->tax_ppn ?? null,
        'invoice_grand_total_stored' => $inv->grand_total ?? null, 'invoice_amount_stored' => $inv->amount ?? null,
    ];
}

fixture(false); // leave the isolated database with fixture rows only
$out = ['read_path' => $rows, 'write_path' => $write];
file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-decimal-matrix.json', json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), PHP_EOL;
