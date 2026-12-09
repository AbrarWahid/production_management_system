<?php

/*
 * Phase 9 · Checkpoint 7E — audit of `migrate:rollback --path=<7C>` on the isolated PostgreSQL database
 * `production_management_test` (guarded in bootstrap.php). Restores the documented baseline at the end:
 * CP5B unique migration recorded, 7C not recorded, vendor FKs CASCADE.
 *
 * Run: php tests/Concurrency/pgsql/rollback-path-audit.php → evidence/phase-9/pgsql-rollback-path-audit.json
 */

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

require __DIR__.'/bootstrap.php';

const M7C = 'database/migrations/2026_12_09_000000_restrict_vendor_foreign_keys_on_delete.php';
const M5B = 'database/migrations/2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts.php';
const N7C = '2026_12_09_000000_restrict_vendor_foreign_keys_on_delete';
const N5B = '2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts';

$art = function (string $cmd, array $paths, array $extra = []): array {
    $code = Artisan::call($cmd, ['--path' => $paths, '--force' => true] + $extra);

    return ['code' => $code, 'output' => preg_replace('/\s+/', ' ', trim(Artisan::output()))];
};
$batch = fn (string $name) => DB::table('migrations')->where('migration', $name)->value('batch');
$state = fn () => [
    '7c_batch' => $batch(N7C), '5b_batch' => $batch(N5B),
    'vendor_fks' => array_map(fn ($r) => substr($r->d, strrpos($r->d, ' ') + 1), DB::select("select pg_get_constraintdef(oid) d from pg_constraint where conname in ('outbound_pos_vendor_id_foreign', 'vendor_quotations_vendor_id_foreign') order by conname")),
    'unique_5b' => (int) DB::selectOne("select count(*) n from pg_constraint where conname in ('invoices_job_sheet_id_unique', 'receipts_invoice_id_unique')")->n,
];
$baseline = $state();
if ($baseline['7c_batch'] !== null || $baseline['5b_batch'] === null || $baseline['vendor_fks'] !== ['CASCADE', 'CASCADE'] || $baseline['unique_5b'] !== 2) {
    fwrite(STDERR, "Baseline test DB tidak sesuai; hentikan.\n");
    exit(1);
}
$out = ['baseline' => $baseline];
$results = [];
$check = function (string $n, bool $ok, $d = null) use (&$results) {
    $results[] = ['check' => $n, 'pass' => $ok, 'detail' => $d];
};

// S1: 7C alone in the last batch
$art('migrate', [M7C]);
$s1 = $art('migrate:rollback', [M7C]);
$check('S1 7C sendiri di batch terakhir: rollback --path mengembalikan 7C saja', $state() == $baseline, ['state' => $state(), 'output' => $s1['output']]);

// S2: 7C shares the last batch with 5B
$art('migrate:rollback', [M5B]);
$art('migrate', [M5B, M7C]);
$shared = $state();
$s2 = $art('migrate:rollback', [M7C]);
$after2 = $state();
$check('S2 7C berbagi batch dengan 5B: hanya 7C di-rollback, 5B tetap tercatat & unique tetap', $shared['7c_batch'] === $shared['5b_batch'] && $after2['7c_batch'] === null && $after2['5b_batch'] !== null && $after2['unique_5b'] === 2 && $after2['vendor_fks'] === ['CASCADE', 'CASCADE'],
    ['shared' => $shared, 'after' => $after2, 'output' => $s2['output']]);

// S3: another migration ran AFTER 7C (7C no longer in the last batch)
$art('migrate', [M7C]);
$art('migrate:rollback', [M5B]); // 5B is in an older batch → skipped; re-do it explicitly by batch
DB::table('migrations')->where('migration', N5B)->exists() && $art('migrate:rollback', [M5B], ['--batch' => $batch(N5B)]);
$art('migrate', [M5B]); // 5B now in a newer batch than 7C
$before3 = $state();
$s3 = $art('migrate:rollback', [M7C]);
$after3 = $state();
$check('S3 7C bukan batch terakhir: rollback --path TIDAK mengembalikan apa pun (exit 0, "Migration not found")', $before3['7c_batch'] < $before3['5b_batch'] && $s3['code'] === 0 && $after3 == $before3 && str_contains($s3['output'], 'Migration not found'),
    ['before' => $before3, 'after' => $after3, 'output' => $s3['output']]);
$s3b = $art('migrate:rollback', [M7C], ['--batch' => $before3['7c_batch']]);
$after3b = $state();
$check('S3 dengan --batch=<batch 7C>: hanya 7C di-rollback, 5B tetap', $after3b['7c_batch'] === null && $after3b['5b_batch'] !== null && $after3b['unique_5b'] === 2 && $after3b['vendor_fks'] === ['CASCADE', 'CASCADE'], ['after' => $after3b, 'output' => $s3b['output']]);

// Restore baseline (5B recorded, 7C not recorded)
$final = $state();
$check('baseline dipulihkan', $final['7c_batch'] === null && $final['5b_batch'] !== null && $final['vendor_fks'] === ['CASCADE', 'CASCADE'] && $final['unique_5b'] === 2, $final);

$out['results'] = $results;
file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-rollback-path-audit.json', json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
$pass = 0;
foreach ($results as $r) {
    $pass += $r['pass'] ? 1 : 0;
    echo ($r['pass'] ? 'PASS ' : 'FAIL ').$r['check']."\n   ".json_encode($r['detail'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)."\n";
}
echo "{$pass}/".count($results)." pemeriksaan lulus\n";
exit($pass === count($results) ? 0 : 1);
