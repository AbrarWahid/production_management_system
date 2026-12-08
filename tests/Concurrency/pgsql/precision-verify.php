<?php

/*
 * Phase 9 · Checkpoint 6E — pre-implementation verification on the isolated PostgreSQL database
 * `production_management_test` (guarded in bootstrap.php). For each value: input, PHP float, toFixed2,
 * the parameter actually bound (captured with DB::listen), and what PostgreSQL stores for
 * (a) the legacy float binding and (b) a toFixed2 string binding.
 *
 * Run: php tests/Concurrency/pgsql/precision-verify.php  →  docs/redesign/evidence/phase-9/pgsql-precision-verify.json
 */

use App\Support\LegacyInvoiceCalculator;
use Illuminate\Support\Facades\DB;

require __DIR__.'/bootstrap.php';

DB::statement('CREATE TEMP TABLE precision_probe (id serial primary key, v numeric(15,2))');

$bound = [];
DB::listen(function ($query) use (&$bound) {
    if (str_contains($query->sql, 'precision_probe') && str_starts_with($query->sql, 'insert')) {
        $bound[] = $query->bindings[0];
    }
});

$store = function (mixed $param) use (&$bound): array {
    $bound = [];
    try {
        $id = DB::table('precision_probe')->insertGetId(['v' => $param]);

        return ['bound' => var_export($bound[0] ?? null, true), 'as_text' => is_float($bound[0]) ? (string) $bound[0] : (string) $bound[0], 'stored' => DB::table('precision_probe')->where('id', $id)->value('v')];
    } catch (Throwable $e) {
        return ['bound' => var_export($bound[0] ?? $param, true), 'as_text' => (string) $param, 'stored' => 'EXCEPTION '.($e->errorInfo[0] ?? $e->getCode())];
    }
};

// Values: requested boundary set + 14/15/16-digit neighbours + values with more than 2 decimals (qty × unit price).
$cases = [
    ['999999999999.99', 999999999999.99], ['1000000000000.01', 1000000000000.01], ['1000000000000.02', 1000000000000.02],
    ['9999999999999.99', 9999999999999.99], ['9999999999999.98', 9999999999999.98], ['1234567890123.45', 1234567890123.45],
    ['99999999999.99', 99999999999.99], ['999999999999.995 (sum)', 999999999999.995], ['10000000000000.00 (melebihi kolom)', 10000000000000.0],
    ['4110.89', 4110.89], ['0.1+0.2', 0.1 + 0.2], ['1.005 (qty×harga)', 3 * 0.335], ['0.125 (dua desimal tie)', 0.125], ['2.675', 2.675],
];

$rows = [];
foreach ($cases as [$label, $float]) {
    $fixed = LegacyInvoiceCalculator::toFixed2($float);
    $legacy = $store($float);
    $fixedRun = $store($fixed);
    $rows[] = [
        'input' => $label, 'php_float_shortest' => var_export($float, true), 'php_float_as_text_precision14' => (string) $float,
        'toFixed2' => $fixed, 'toFixed2_roundtrips' => abs((float) $fixed - $float) < 0.005,
        'legacy_bound' => $legacy['bound'], 'legacy_stored' => $legacy['stored'],
        'string_bound' => $fixedRun['bound'], 'string_stored' => $fixedRun['stored'],
        'same_result' => $legacy['stored'] === $fixedRun['stored'],
    ];
}

file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-precision-verify.json', json_encode($rows, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
foreach ($rows as $r) {
    printf("%-34s float=%-20s text14=%-17s toFixed2=%-17s legacy→%-18s string→%-18s %s\n", $r['input'], $r['php_float_shortest'], $r['php_float_as_text_precision14'], $r['toFixed2'], $r['legacy_stored'], $r['string_stored'], $r['same_result'] ? 'sama' : 'BERBEDA');
}
