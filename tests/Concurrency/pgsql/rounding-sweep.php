<?php
/* Phase 9 · CP6E.1 (AUDIT-ONLY): read-only sweep of 5,000 half-cent ties in [1e12, 1e13) on production_management_test. */
use App\Support\LegacyInvoiceCalculator; use Illuminate\Support\Facades\DB;
require __DIR__.'/bootstrap.php';
mt_srand(6001);
$inputs = [];
for ($i = 0; $i < 5000; $i++) { $int = mt_rand(1000000000000, 9999999999998); $inputs[] = $int . '.' . str_pad((string) mt_rand(0, 99), 2, '0', STR_PAD_LEFT) . '5'; }
$f = array_map('floatval', $inputs);
$a2 = array_map(fn ($x) => var_export($x, true), $f);
$a1 = array_map(fn ($x) => LegacyInvoiceCalculator::toFixed2($x), $f);
$rows = DB::select('select i, round(cast(ref as numeric),2)::text r, round(cast(a2 as numeric),2)::text s from unnest(cast(? as text[]), cast(? as text[])) with ordinality t(ref, a2, i)', ['{'.implode(',', $inputs).'}', '{'.implode(',', $a2).'}']);
$a1a2 = 0; $a2ref = 0; $a1ref = 0; $keep = 0; $ex = []; $a2refKept = 0; $a1refKept = 0;
foreach ($rows as $r) { $k = $r->i - 1; $A1 = $a1[$k]; $A2 = $r->s;
  if ($A1 !== $A2) { $a1a2++; if (count($ex) < 3) $ex[] = [$inputs[$k], $a2[$k], 'A1='.$A1, 'A2='.$A2, 'ref='.$r->r]; }
  $kept = $a2[$k] === rtrim($inputs[$k], '0'); if ($A2 !== $r->r) { $a2ref++; if ($kept) $a2refKept++; } if ($A1 !== $r->r) { $a1ref++; if ($kept) $a1refKept++; } if ($kept) $keep++; }
file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-rounding-sweep.json', json_encode(['samples' => count($rows), 'float_keeps_input_digits' => $keep, 'A1_ne_A2' => $a1a2, 'A1_ne_exact_reference' => $a1ref, 'A2_ne_exact_reference' => $a2ref, 'A2_ne_reference_when_float_keeps_digits' => $a2refKept, 'A1_ne_reference_when_float_keeps_digits' => $a1refKept, 'examples' => $ex], JSON_PRETTY_PRINT));
echo json_encode(['samples' => count($rows), 'float_keeps_input_digits' => $keep, 'A1_ne_A2' => $a1a2, 'A1_ne_exact_reference' => $a1ref, 'A2_ne_exact_reference' => $a2ref, 'A2_ne_reference_when_float_keeps_digits' => $a2refKept, 'A1_ne_reference_when_float_keeps_digits' => $a1refKept, 'examples' => $ex], JSON_PRETTY_PRINT), PHP_EOL;
