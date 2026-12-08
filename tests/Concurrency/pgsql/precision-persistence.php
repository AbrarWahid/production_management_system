<?php

/*
 * Phase 9 · Checkpoint 6E.2 — A2 verification through the real controllers on the isolated PostgreSQL
 * database `production_management_test` (guarded in bootstrap.php).
 *   - expected (< 1e12): what the legacy float binding stores (temp numeric(15,2) table) → must be identical
 *   - expected (≥ 1e12): PostgreSQL round(input-string::numeric, 2) (exact decimal reference)
 * Run: php tests/Concurrency/pgsql/precision-persistence.php → evidence/phase-9/pgsql-precision-persistence.json
 */

use App\Http\Controllers\DpbQuotationController;
use App\Http\Controllers\FinanceInvoiceController;
use App\Models\Inquiry;
use App\Models\JobSheet;
use App\Models\Quotation;
use App\Support\DecimalColumnParam;
use App\Support\LegacyInvoiceCalculator;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

$app = require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';

DB::statement('CREATE TEMP TABLE legacy_probe (id serial primary key, v numeric(15,2))');
$legacyStored = function (float $f): string {
    try {
        $id = DB::table('legacy_probe')->insertGetId(['v' => $f]);

        return (string) DB::table('legacy_probe')->where('id', $id)->value('v');
    } catch (Throwable $e) {
        return 'ERR '.($e->errorInfo[0] ?? $e->getCode());
    }
};
$reference = function (string $d): string {
    try {
        return DB::selectOne('select cast(round(cast(? as numeric), 2) as numeric(15,2))::text as r', [$d])->r;
    } catch (Throwable $e) {
        return 'ERR '.($e->errorInfo[0] ?? $e->getCode());
    }
};
$expected = fn (string $d) => abs((float) $d) < 1e12 ? $legacyStored((float) $d) : $reference($d);

$bound = null;
DB::listen(function ($q) use (&$bound) {
    if (preg_match('/^(insert into "quotations"|update "quotations"|insert into "invoices")/', $q->sql)) {
        $sql = $q->sql;
        $cols = str_starts_with($sql, 'update') ? [] : array_map(fn ($c) => trim($c, ' "'), explode(',', substr($sql, strpos($sql, '(') + 1, strpos($sql, ')') - strpos($sql, '(') - 1)));
        $bound = $cols ? array_combine($cols, $q->bindings) : $q->bindings;
    }
});
$call = function (callable $fn, array $data) use ($app) {
    $r = Request::create('/', 'POST', $data);
    $r->setLaravelSession($session = $app['session']->driver('array'));
    $session->flush(); // the array store is shared across calls
    $app->instance('request', $r);
    try {
        $fn($r);

        return $session->get('status') ? 'ok' : 'error: '.$session->get('error');
    } catch (ValidationException $e) {
        return '422 '.json_encode($e->errors(), JSON_UNESCAPED_UNICODE);
    } catch (Throwable $e) {
        return '500 '.class_basename($e).' '.($e->errorInfo[0] ?? $e->getCode());
    }
};
$line = fn (string $d) => [['name' => 'Uji', 'quantity' => 1, 'material' => null, 'unit_price' => (float) $d, 'total_price' => (float) $d]];

$fits = ['0.00', '0.01', '0.50', '1.00', '1.005', '2.675', '4110.89', '999999.99', '999999999999.99', '999999999999.995',
    '1000000000000.01', '1000000000000.02', '1000000000000.005', '1000000000000.015', '1000000000000.025',
    '1234567890123.45', '1234567890123.455', '9999999999999.98', '9999999999999.99', '9999999999999.994'];
$overflow = ['9999999999999.996', '10000000000000.00', '12345678901234.56'];

$report = ['quotation_store' => [], 'invoice_store' => [], 'overflow' => [], 'checks' => []];
$pass = 0;
$total = 0;
$check = function (string $name, bool $ok) use (&$report, &$pass, &$total) {
    $report['checks'][] = ['check' => $name, 'pass' => $ok];
    $total++;
    $pass += $ok ? 1 : 0;
};

foreach ($fits as $d) {
    fixture(false);
    $inquiry = Inquiry::create(['customer_id' => DB::table('users')->value('id'), 'document_number' => 'RFQ-PP-1', 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji', 'details' => [], 'feasibility_status' => 'feasible_inhouse']);
    $bound = null;
    $res = $call(fn ($r) => app(DpbQuotationController::class)->store($r, $inquiry), ['quotation_number' => 'Q-PP-1', 'products' => $line($d)]);
    $stored = (string) DB::table('quotations')->where('inquiry_id', $inquiry->id)->value('total_amount');
    $exp = $expected($d);
    $report['quotation_store'][] = ['input' => $d, 'float' => var_export((float) $d, true), 'pdo_param' => var_export($bound['total_amount'] ?? null, true), 'stored' => $stored, 'expected' => $exp, 'result' => $res];
    $check("quotation $d", $res === 'ok' && $stored === $exp);
}

foreach ($fits as $d) {
    [$jsId] = fixture(false);
    $js = JobSheet::with('purchaseOrder.quotation')->findOrFail($jsId);
    DB::table('quotations')->where('id', $js->purchaseOrder->quotation->id)->update(['products' => json_encode($line($d)), 'total_amount' => $expected($d) === 'ERR 22003' ? 0 : $expected($d)]);
    $js->load('purchaseOrder.quotation');
    $products = $js->purchaseOrder->quotation->products;
    $calc = LegacyInvoiceCalculator::calculate($products, 0, 0, 0);
    $bound = null;
    $res = $call(fn ($r) => app(FinanceInvoiceController::class)->store($r, $js), ['address' => 'Jl. Uji', 'invoice_number' => 'Inv-PP-1', 'date' => '2026-12-09', 'up' => null, 'remarks' => null,
        'down_payment' => 0, 'discount' => 0, 'shipping_cost' => 0, 'products' => $products, 'sub_total' => $calc['sub_total'], 'dpp' => $calc['dpp'], 'tax_ppn' => $calc['tax_ppn'], 'grand_total' => $calc['grand_total']]);
    $inv = DB::table('invoices')->where('job_sheet_id', $jsId)->first();
    $exp = $expected($d);
    $row = ['input' => $d, 'pdo_param_sub_total' => var_export($bound['sub_total'] ?? null, true), 'sub_total_stored' => $inv->sub_total ?? null, 'sub_total_expected' => $exp,
        'grand_total_stored' => $inv->grand_total ?? null, 'grand_total_calculator' => $calc['grand_total'], 'dpp_stored' => $inv->dpp ?? null, 'dpp_calculator' => $calc['dpp'],
        'tax_ppn_stored' => $inv->tax_ppn ?? null, 'tax_ppn_calculator' => $calc['tax_ppn'], 'amount_stored' => $inv->amount ?? null, 'result' => $res];
    $report['invoice_store'][] = $row;
    $gtFits = abs((float) $calc['grand_total']) <= 9999999999999.99;
    $check("invoice $d", $gtFits
        ? ($res === 'ok' && (string) $inv->sub_total === $exp && $inv->grand_total === $calc['grand_total'] && $inv->dpp === $calc['dpp'] && $inv->tax_ppn === $calc['tax_ppn'] && $inv->amount === $calc['grand_total'])
        : (str_starts_with($res, '422') && $inv === null)); // Grand Total over capacity: existing 422, unchanged
}

foreach ($overflow as $d) {
    fixture(false);
    $inquiry = Inquiry::create(['customer_id' => DB::table('users')->value('id'), 'document_number' => 'RFQ-PP-2', 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji', 'details' => [], 'feasibility_status' => 'feasible_inhouse']);
    $before = DB::table('quotations')->count();
    $res = $call(fn ($r) => app(DpbQuotationController::class)->store($r, $inquiry), ['quotation_number' => 'Q-PP-2', 'products' => $line($d)]);
    $after = DB::table('quotations')->count();

    $pendingInquiry = Inquiry::create(['customer_id' => DB::table('users')->value('id'), 'document_number' => 'RFQ-PP-4', 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji', 'details' => [], 'feasibility_status' => 'feasible_inhouse']);
    $existing = Quotation::create(['inquiry_id' => $pendingInquiry->id, 'quotation_number' => 'Q-PP-4', 'products' => $line('10.00'), 'total_amount' => 10, 'status' => 'pending_customer_approval']);
    $snapshot = DB::table('quotations')->where('id', $existing->id)->first();
    $upd = $call(fn ($r) => app(DpbQuotationController::class)->update($r, $existing), ['quotation_number' => $existing->quotation_number, 'products' => $line($d)]);
    $unchanged = DB::table('quotations')->where('id', $existing->id)->first() == $snapshot;

    $report['overflow'][] = ['input' => $d, 'param' => DecimalColumnParam::fromFloat((float) $d), 'store' => $res, 'rows_before' => $before, 'rows_after' => $after, 'update' => $upd, 'update_row_unchanged' => $unchanged];
    $msg = '422 {"products":["Total quotation melebihi batas yang dapat disimpan."]}';
    $check("overflow store $d", $res === $msg && $after === $before);
    $check("overflow update $d", $upd === $msg && $unchanged);
}

// Non-overflow database errors are not swallowed: a duplicate quotation number on update still raises 23505.
fixture(false);
$q1 = Quotation::query()->firstOrFail();
$inquiry = Inquiry::create(['customer_id' => DB::table('users')->value('id'), 'document_number' => 'RFQ-PP-3', 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji', 'details' => [], 'feasibility_status' => 'feasible_inhouse']);
$q2 = Quotation::create(['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-PP-3', 'products' => $line('10.00'), 'total_amount' => 10, 'status' => 'pending_customer_approval']);
$dup = $call(fn ($r) => app(DpbQuotationController::class)->update($r, $q2), ['quotation_number' => $q1->quotation_number, 'products' => $line('10.00')]);
$report['other_db_error'] = $dup;
$check('error database lain tidak diubah menjadi 422', ! str_starts_with($dup, '422 {"products":["Total quotation'));

// Regression reference: the CP6E.1 5,000-value sweep through the real helper.
mt_srand(6001);
$inputs = [];
for ($i = 0; $i < 5000; $i++) {
    $inputs[] = mt_rand(1000000000000, 9999999999998).'.'.str_pad((string) mt_rand(0, 99), 2, '0', STR_PAD_LEFT).'5';
}
$params = array_map(fn ($d) => (string) DecimalColumnParam::fromFloat((float) $d), $inputs);
$rows = DB::select('select i, round(cast(ref as numeric),2)::text r, round(cast(p as numeric),2)::text s from unnest(cast(? as text[]), cast(? as text[])) with ordinality t(ref, p, i)', ['{'.implode(',', $inputs).'}', '{'.implode(',', $params).'}']);
$mismatchKept = 0;
foreach ($rows as $r) {
    $k = $r->i - 1;
    if ($params[$k] === rtrim($inputs[$k], '0') && $r->s !== $r->r) {
        $mismatchKept++;
    }
}
$report['sweep'] = ['samples' => count($rows), 'mismatch_when_float_keeps_digits' => $mismatchKept];
$check('sapuan 5.000 nilai: 0 selisih saat float memuat digit', $mismatchKept === 0);

fixture(false);
file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-precision-persistence.json', json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
foreach ($report['checks'] as $c) {
    if (! $c['pass']) {
        echo 'FAIL '.$c['check'].PHP_EOL;
    }
}
echo "{$pass}/{$total} pemeriksaan lulus\n";
exit($pass === $total ? 0 : 1);
