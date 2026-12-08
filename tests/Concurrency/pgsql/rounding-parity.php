<?php

/*
 * Phase 9 · Checkpoint 6E.1 (AUDIT-ONLY) — rounding parity of legacy vs A1 vs A2 on the isolated
 * PostgreSQL database `production_management_test` (guarded in bootstrap.php). Inputs stay strings;
 * the exact reference is PostgreSQL `round(text::numeric, 2)` on the original decimal text (no float).
 *
 *   legacy: bind the PHP float (PDO text = (string) $f, ini precision=14)
 *   A1    : |f| < 1e12 → (string) $f ; else LegacyInvoiceCalculator::toFixed2($f)
 *   A2    : |f| < 1e12 → (string) $f ; else shortest round-trip text (var_export, serialize_precision=-1)
 *
 * Run: php tests/Concurrency/pgsql/rounding-parity.php → docs/redesign/evidence/phase-9/pgsql-rounding-parity.json
 */

use App\Support\LegacyInvoiceCalculator;
use Illuminate\Support\Facades\DB;

require __DIR__.'/bootstrap.php';

DB::statement('CREATE TEMP TABLE parity_probe (id serial primary key, v numeric(15,2))');
$bound = null;
DB::listen(function ($q) use (&$bound) {
    if (str_starts_with($q->sql, 'insert into "parity_probe"')) {
        $bound = $q->bindings[0];
    }
});
$store = function (mixed $param) use (&$bound): array {
    try {
        $id = DB::table('parity_probe')->insertGetId(['v' => $param]);

        return [is_float($bound) ? (string) $bound : (string) $bound, DB::table('parity_probe')->where('id', $id)->value('v')];
    } catch (Throwable $e) {
        return [(string) $param, 'ERR '.($e->errorInfo[0] ?? $e->getCode())];
    }
};
$shortest = fn (float $f): string => var_export($f, true);
$a1 = fn (float $f): string => abs($f) < 1e12 ? (string) $f : LegacyInvoiceCalculator::toFixed2($f);
$a2 = fn (float $f): string => abs($f) < 1e12 ? (string) $f : $shortest($f);

$inputs = ['2.675', '1.005', '0.125', '0.135', '99.995', '999999999999.995', '1000000000000.005', '1000000000000.015',
    '1000000000000.025', '1234567890123.455', '9999999999999.985', '9999999999999.995',
    '-2.675', '-1000000000000.015', '0.005', '1000000000000.01', '1234567890123.45', '9999999999999.99', '9999999999999.994', '10000000000000.00'];

$rows = [];
foreach ($inputs as $d) {
    $f = (float) $d;
    try {
        $reference = DB::selectOne('select round(cast(? as numeric), 2)::text as r', [$d])->r;
        $referenceFits = abs((float) $reference) < 1e13;
    } catch (Throwable $e) {
        $reference = 'ERR';
        $referenceFits = false;
    }
    [$legacyBound, $legacy] = $store($f);
    [$a1Bound, $a1Stored] = $store($a1($f));
    [$a2Bound, $a2Stored] = $store($a2($f));
    $comparable = abs($f) < 1e12; // legacy text keeps every cent here, so legacy is the baseline
    $floatExact = $shortest($f) === (str_contains($d, '.') ? rtrim(rtrim($d, '0'), '.') : $d) || (float) $shortest($f) === (float) $d && $shortest($f) === $d;
    $rows[] = [
        'input' => $d, 'float_shortest' => $shortest($f), 'float_keeps_input_digits' => $shortest($f) === (str_contains($d, '.') ? rtrim(rtrim($d, '0'), '.') : $d),
        'reference_exact_decimal' => $reference . ($referenceFits ? '' : ' (melebihi kolom)'),
        'legacy_param' => $legacyBound, 'legacy_stored' => $legacy,
        'a1_param' => $a1Bound, 'a1_stored' => $a1Stored,
        'a2_param' => $a2Bound, 'a2_stored' => $a2Stored,
        'class' => $comparable ? 'sebanding (legacy aman)' : 'legacy rusak (≥ 1e12)',
        'a1_equals_legacy' => $a1Stored === $legacy, 'a2_equals_legacy' => $a2Stored === $legacy,
        'a1_equals_reference' => $a1Stored === $reference, 'a2_equals_reference' => $a2Stored === $reference,
    ];
}

file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-rounding-parity.json', json_encode($rows, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
foreach ($rows as $r) {
    printf("%-19s float=%-20s keep=%-3s ref=%-17s | legacy %-17s→%-17s | A1 %-17s→%-17s | A2 %-19s→%-17s | %s\n",
        $r['input'], $r['float_shortest'], $r['float_keeps_input_digits'] ? 'ya' : 'tdk', $r['reference_exact_decimal'],
        $r['legacy_param'], $r['legacy_stored'], $r['a1_param'], $r['a1_stored'], $r['a2_param'], $r['a2_stored'], $r['class']);
}
