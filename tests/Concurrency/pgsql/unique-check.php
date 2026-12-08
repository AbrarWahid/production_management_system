<?php

/*
 * Phase 9 · Checkpoint 5A — verifies the Finance unique-constraint migration on the isolated
 * PostgreSQL database `production_management_test` (guarded in bootstrap.php). Never run against
 * the development or production database.
 *
 * Run: php tests/Concurrency/pgsql/unique-check.php
 */

use App\Models\Invoice;
use App\Models\Receipt;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';

const MIGRATION = 'database/migrations/2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts.php';

$results = [];
$check = function (string $name, bool $ok, string $detail = '') use (&$results) {
    $results[] = ['check' => $name, 'pass' => $ok, 'detail' => $detail];
};
$constraints = fn () => array_column(DB::select("select conname from pg_constraint where conname in ('invoices_job_sheet_id_unique', 'receipts_invoice_id_unique') order by 1"), 'conname');
$migrate = function (string $command) {
    $t = microtime(true);
    $code = Artisan::call($command, ['--path' => MIGRATION, '--force' => true]);

    return [$code, (int) ((microtime(true) - $t) * 1000), trim(Artisan::output())];
};
$sqlstate = function (callable $fn): ?string {
    try {
        $fn();

        return null;
    } catch (QueryException $e) {
        return $e->errorInfo[0] ?? (string) $e->getCode();
    }
};

// 1. Constraint active after migration
if (count($constraints()) < 2) {
    $migrate('migrate');
}
$defs = DB::select("select conname, pg_get_constraintdef(oid) def from pg_constraint where conname in ('invoices_job_sheet_id_unique', 'receipts_invoice_id_unique') order by 1");
$check('constraint aktif', count($defs) === 2, json_encode(array_map(fn ($d) => "$d->conname: $d->def", $defs)));

// 2. Duplicate invoice / receipt rejected by the database itself
[$js, $inv] = fixture(true);
$row = (array) DB::table('invoices')->find($inv);
unset($row['id']);
$state = $sqlstate(fn () => DB::table('invoices')->insert(array_merge($row, ['invoice_number' => 'Inv-DUP-1'])));
$check('invoice kedua untuk Job Sheet sama ditolak', $state === '23505' && Invoice::count() === 1, "SQLSTATE $state");

DB::table('receipts')->insert(['invoice_id' => $inv, 'received_from' => 'Uji', 'amount_text' => 'Uji', 'payment_for' => 'Uji', 'payment_method' => 'Transfer', 'amount' => 1, 'created_at' => now(), 'updated_at' => now()]);
$rrow = (array) DB::table('receipts')->first();
unset($rrow['id']);
$state = $sqlstate(fn () => DB::table('receipts')->insert($rrow));
$check('kuitansi kedua untuk Invoice sama ditolak', $state === '23505' && Receipt::count() === 1, "SQLSTATE $state");

// 3. Failing transaction leaves no partial data
$before = [Invoice::count(), Receipt::count(), DB::table('delivery_orders')->count()];
$state = $sqlstate(fn () => DB::transaction(function () use ($js, $row) {
    DB::table('delivery_orders')->where('job_sheet_id', $js)->update(['quantity' => 'diubah dalam transaksi gagal']);
    DB::table('invoices')->insert(array_merge($row, ['invoice_number' => 'Inv-DUP-2']));
}));
$check('transaksi gagal tidak meninggalkan data parsial', $state === '23505' && $before === [Invoice::count(), Receipt::count(), DB::table('delivery_orders')->count()]
    && DB::table('delivery_orders')->where('quantity', 'diubah dalam transaksi gagal')->doesntExist(), "SQLSTATE $state");

// 4. Rollback removes exactly the two constraints, data intact; re-apply restores them
$counts = fn () => [Invoice::count(), Receipt::count()];
$c0 = $counts();
[$code, $ms] = $migrate('migrate:rollback');
$check('rollback migration', $code === 0 && $constraints() === [] && $counts() === $c0, "{$ms} ms");
[$code, $ms] = $migrate('migrate');
$check('migrate ulang', $code === 0 && count($constraints()) === 2 && $counts() === $c0, "{$ms} ms (termasuk ALTER TABLE ... ADD CONSTRAINT pada tabel kecil)");

// 5. Migration aborts on pre-existing duplicates without touching data (all-or-nothing)
$migrate('migrate:rollback');
DB::table('receipts')->insert($rrow); // duplicate allowed while the constraint is absent
$snapshot = DB::table('receipts')->orderBy('id')->get()->toArray();
try {
    $migrate('migrate');
    $aborted = false;
    $message = '';
} catch (Throwable $e) {
    $aborted = true;
    $message = $e->getMessage();
}
$check('migration berhenti bila ada duplikat, tanpa mengubah data', $aborted && $constraints() === [] && DB::table('receipts')->orderBy('id')->get()->toArray() == $snapshot,
    substr($message, 0, 90));

// Restore the isolated test database to its migrated state (fixture rows only).
fixture(false);
$migrate('migrate');
$check('database uji kembali ke kondisi termigrasi', count($constraints()) === 2);

$passed = count(array_filter($results, fn ($r) => $r['pass']));
file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-unique-check.json', json_encode($results, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
foreach ($results as $r) {
    echo ($r['pass'] ? 'PASS ' : 'FAIL ').$r['check'].($r['detail'] !== '' ? '  — '.$r['detail'] : '').PHP_EOL;
}
echo "{$passed}/".count($results)." pemeriksaan lulus\n";
exit($passed === count($results) ? 0 : 1);
