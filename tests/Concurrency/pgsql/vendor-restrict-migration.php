<?php

/*
 * Phase 9 · Checkpoint 7C — verifies the REAL migration
 * 2026_12_09_000000_restrict_vendor_foreign_keys_on_delete through Laravel's migrator, on the isolated
 * PostgreSQL database `production_management_test` only (guarded in bootstrap.php). Baseline before and
 * after this script: migration NOT applied, both constraints ON DELETE CASCADE.
 *
 * Run: php tests/Concurrency/pgsql/vendor-restrict-migration.php → evidence/phase-9/pgsql-vendor-restrict-migration.json
 */

use App\Models\Vendor;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';

const MIGRATION = 'database/migrations/2026_12_09_000000_restrict_vendor_foreign_keys_on_delete.php';
const MIGRATION_NAME = '2026_12_09_000000_restrict_vendor_foreign_keys_on_delete';

$results = [];
$check = function (string $name, bool $ok, mixed $detail = null) use (&$results) {
    $results[] = ['check' => $name, 'pass' => $ok, 'detail' => $detail];
};
$defs = fn () => collect(DB::select("select conname, pg_get_constraintdef(oid) def, confupdtype, confmatchtype, condeferrable, condeferred, convalidated
    from pg_constraint where conname in ('outbound_pos_vendor_id_foreign', 'vendor_quotations_vendor_id_foreign') order by conname"))->map(fn ($r) => (array) $r)->all();
$rule = fn () => array_map(fn ($d) => substr($d['def'], strrpos($d['def'], 'ON DELETE ') + 10), $defs());
$recorded = fn () => DB::table('migrations')->where('migration', MIGRATION_NAME)->exists();
$snapshot = fn () => collect(['vendors', 'vendor_quotations', 'outbound_pos', 'job_sheets', 'delivery_orders', 'invoices', 'receipts'])
    ->mapWithKeys(fn ($t) => [$t => DB::selectOne("select count(*) n, md5(coalesce(string_agg(t::text, '|' order by t.id), '')) h from $t t")])
    ->map(fn ($r) => "{$r->n}:{$r->h}")->all();
$artisan = function (string $command): array {
    try {
        $code = Artisan::call($command, ['--path' => MIGRATION, '--force' => true]);

        return ['code' => $code, 'error' => null, 'output' => trim(Artisan::output())];
    } catch (Throwable $e) {
        $prev = $e instanceof QueryException ? $e : $e->getPrevious();

        return ['code' => 1, 'error' => ($prev instanceof QueryException ? ($prev->errorInfo[0] ?? '') : class_basename($e)).' '.mb_substr($e->getMessage(), 0, 160)];
    }
};
$tryDelete = function (callable $fn): ?string {
    try {
        DB::transaction(function () use ($fn) {
            $fn();
            throw new LogicException('__rollback__');
        });
    } catch (QueryException $e) {
        return $e->errorInfo[0] ?? 'unknown';
    } catch (LogicException) {
        return null; // succeeded (then rolled back)
    }

    return null;
};
$restoreBaseline = function () use ($artisan, $recorded, $rule) {
    if ($recorded()) {
        $artisan('migrate:rollback');
    }
    foreach (DB::select("select conname from pg_constraint where conname like '%\\_tmp7c'") as $c) { // undo a K rename if interrupted
        DB::statement("ALTER TABLE vendor_quotations RENAME CONSTRAINT {$c->conname} TO vendor_quotations_vendor_id_foreign");
    }

    return $rule();
};

// ── Baseline ──
$baselineDefs = $defs();
$check('baseline: migration belum tercatat dan kedua FK CASCADE', ! $recorded() && $rule() === ['CASCADE', 'CASCADE'], $rule());
if ($recorded() || $rule() !== ['CASCADE', 'CASCADE']) {
    fwrite(STDERR, "Baseline tidak sesuai; hentikan tanpa perubahan.\n");
    exit(1);
}
register_shutdown_function(fn () => $restoreBaseline()); // never leave the test DB migrated if the script dies

// Fixture: vendors A (no refs), B (quotation), C (PO), D (both), E (completed & paid PO on the completed Job Sheet with DO + invoice + receipt)
fixture(true);
DB::table('vendors')->where('name', 'like', 'Vendor 7C%')->delete();
$inquiryId = DB::table('inquiries')->value('id');
$poId = DB::table('purchase_orders')->value('id');
$baseJs = DB::table('job_sheets')->value('id');
DB::table('job_sheets')->where('id', $baseJs)->update(['execution_type' => 'outhouse']);
$invoiceId = DB::table('invoices')->value('id');
DB::table('invoices')->where('id', $invoiceId)->update(['status' => 'paid']);
DB::table('receipts')->insert(['invoice_id' => $invoiceId, 'received_from' => 'PT Uji', 'amount' => '1110000.00',
    'amount_text' => 'Satu Juta Seratus Sepuluh Ribu Rupiah', 'payment_for' => 'Pelunasan', 'payment_method' => 'Transfer', 'created_at' => now(), 'updated_at' => now()]);
$v = [];
foreach (['A', 'B', 'C', 'D', 'E'] as $k) {
    $v[$k] = DB::table('vendors')->insertGetId(['name' => "Vendor 7C $k", 'created_at' => now(), 'updated_at' => now()]);
}
$js = fn (string $k) => DB::table('job_sheets')->insertGetId(['po_id' => $poId, 'job_sheet_number' => "JS-7C-$k", 'execution_type' => 'outhouse', 'status' => 'in_progress', 'delivery_date' => '2026-12-05', 'created_at' => now(), 'updated_at' => now()]);
$po = fn (int $jobSheet, int $vendor, string $no, string $status, string $pay) => DB::table('outbound_pos')->insertGetId(['job_sheet_id' => $jobSheet, 'vendor_id' => $vendor, 'po_number' => $no, 'status' => $status, 'amount' => 750000, 'payment_status' => $pay, 'created_at' => now(), 'updated_at' => now()]);
$vq = fn (int $vendor) => DB::table('vendor_quotations')->insert(['inquiry_id' => $inquiryId, 'vendor_id' => $vendor, 'amount' => 500000, 'status' => 'pending', 'created_at' => now(), 'updated_at' => now()]);
$vq($v['B']);
$po($js('C'), $v['C'], 'POV-7C-C', 'pending', 'unpaid');
$vq($v['D']);
$po($js('D'), $v['D'], 'POV-7C-D', 'pending', 'unpaid');
$poE = $po($baseJs, $v['E'], 'POV-7C-E', 'completed', 'paid');
$data0 = $snapshot();
$poE0 = (array) DB::table('outbound_pos')->where('id', $poE)->first();

// ── A. migrate (real Laravel migrator) ──
$up = $artisan('migrate');
$check('A migrate: tercatat dan kedua FK RESTRICT', $up['code'] === 0 && $recorded() && $rule() === ['RESTRICT', 'RESTRICT'], $rule());
$attrsKept = true;
foreach ($defs() as $i => $d) {
    $attrsKept = $attrsKept && array_diff_key($d, ['def' => 1]) == array_diff_key($baselineDefs[$i], ['def' => 1])
        && str_replace('RESTRICT', 'CASCADE', $d['def']) === $baselineDefs[$i]['def'];
}
$check('A atribut lain tetap (ON UPDATE NO ACTION, MATCH SIMPLE, NOT DEFERRABLE, validated, nama, kolom)', $attrsKept);
$check('M migrate tidak mengubah data', $snapshot() === $data0);

// ── B–H. behaviour ──
$del = fn (string $k) => fn () => DB::delete('delete from vendors where id = ?', [$v[$k]]);
$check('B vendor tanpa relasi dapat dihapus', $tryDelete($del('A')) === null);
$check('C vendor dengan Vendor Quotation ditolak (23001)', ($s = $tryDelete($del('B'))) === '23001', $s);
$check('D vendor dengan Outbound PO ditolak (23001)', ($s = $tryDelete($del('C'))) === '23001', $s);
$check('E vendor dengan keduanya ditolak (23001)', ($s = $tryDelete($del('D'))) === '23001', $s);
$check('F/H PO selesai & dibayar: hapus vendor via SQL ditolak (23001)', ($s = $tryDelete($del('E'))) === '23001', $s);
$check('F/H PO selesai & dibayar: Vendor::delete() ditolak (23001)', ($s = $tryDelete(fn () => Vendor::findOrFail($v['E'])->delete())) === '23001', $s);
$check('F PO selesai & dibayar tetap utuh', (array) DB::table('outbound_pos')->where('id', $poE)->first() == $poE0);
$check('G Job Sheet, DO, invoice, kuitansi (dan seluruh data) tidak berubah', $snapshot() === $data0);

// ── I. rollback through Laravel ──
$down = $artisan('migrate:rollback');
$check('I rollback: tidak tercatat dan kedua FK kembali CASCADE identik baseline', $down['code'] === 0 && ! $recorded() && $defs() == $baselineDefs, $rule());
$check('M rollback tidak mengubah data', $snapshot() === $data0);

// ── J. reapply ──
$re = $artisan('migrate');
$check('J reapply: kedua FK RESTRICT lagi', $re['code'] === 0 && $recorded() && $rule() === ['RESTRICT', 'RESTRICT'], $rule());
$artisan('migrate:rollback');

// ── K. failure on the second constraint leaves nothing partial ──
DB::statement('ALTER TABLE vendor_quotations RENAME CONSTRAINT vendor_quotations_vendor_id_foreign TO vendor_quotations_vendor_id_foreign_tmp7c');
$k = $artisan('migrate');
$kRuleOutbound = DB::selectOne("select pg_get_constraintdef(oid) def from pg_constraint where conname = 'outbound_pos_vendor_id_foreign'")->def;
DB::statement('ALTER TABLE vendor_quotations RENAME CONSTRAINT vendor_quotations_vendor_id_foreign_tmp7c TO vendor_quotations_vendor_id_foreign');
$check('K gagal di constraint kedua: migration gagal, tidak tercatat, constraint pertama tetap CASCADE', $k['code'] !== 0 && ! $recorded() && str_ends_with($kRuleOutbound, 'ON DELETE CASCADE') && $defs() == $baselineDefs, $k['error']);

// ── L. lock_timeout: another transaction holds a lock on the second table ──
$cfg = config('database.connections.pgsql');
$other = new PDO("pgsql:host={$cfg['host']};port={$cfg['port']};dbname={$cfg['database']}", $cfg['username'], $cfg['password']);
$other->beginTransaction();
$other->query('select count(*) from vendor_quotations')->fetchAll();
$t0 = microtime(true);
$l = $artisan('migrate');
$waited = round(microtime(true) - $t0, 2);
$other->rollBack();
$other = null;
$check('L lock_timeout: gagal aman (55P03) setelah ±5 s, tidak tercatat, tidak ada perubahan parsial', $l['code'] !== 0 && str_starts_with((string) $l['error'], '55P03') && ! $recorded() && $defs() == $baselineDefs && $waited >= 4.5 && $waited < 15, ['waited_s' => $waited, 'error' => $l['error']]);
$check('M seluruh langkah tidak mengubah data', $snapshot() === $data0);

// ── Cleanup to the documented baseline ──
$final = $restoreBaseline();
fixture(false);
DB::table('vendors')->where('name', 'like', 'Vendor 7C%')->delete();
$check('cleanup: migration tidak tercatat, kedua FK CASCADE (baseline)', ! $recorded() && $final === ['CASCADE', 'CASCADE'] && $defs() == $baselineDefs, $final);

$out = ['baseline' => $baselineDefs, 'migrate' => $up, 'rollback' => $down, 'results' => $results];
file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-vendor-restrict-migration.json', json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
$pass = 0;
foreach ($results as $r) {
    $pass += $r['pass'] ? 1 : 0;
    echo ($r['pass'] ? 'PASS ' : 'FAIL ').$r['check'].($r['detail'] !== null ? '  '.json_encode($r['detail'], JSON_UNESCAPED_UNICODE) : '')."\n";
}
echo "{$pass}/".count($results)." pemeriksaan lulus\n";
exit($pass === count($results) ? 0 : 1);
