<?php

/*
 * Phase 9 · Checkpoint 10D — deterministic races for DpbJobSheetController::store (DPB job sheet creation)
 * against deletion of the parent customer Purchase Order and against itself. There is no PO delete endpoint:
 * the parent delete is an isolated SQL DELETE in its own process (database-level path, not an app workflow), on the isolated PostgreSQL database `production_management_test`
 * only (guarded in bootstrap.php). To mirror development, migrations 7C, 8E and 9B are applied via the
 * Laravel migrator first and rolled back (--path + --batch) at the end; a shutdown hook restores the baseline.
 * Coordination: a gate connection holds FOR UPDATE on the purchase order; the workers are started one after the
 * other and each is observed waiting on a lock in pg_stat_activity before the next step; PostgreSQL grants
 * the row lock to waiters in arrival order. No sleep decides the interleaving.
 *
 * Run: php tests/Concurrency/pgsql/job-sheet-creation-race.php → docs/redesign/evidence/phase-9/pgsql-job-sheet-creation-race.json
 */

use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';

const MIG = ['7C' => '2026_12_09_000000_restrict_vendor_foreign_keys_on_delete', '8E' => '2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete', '9B' => '2026_12_11_000000_restrict_upstream_foreign_keys_on_delete'];
$recorded = fn (string $k) => DB::table('migrations')->where('migration', MIG[$k])->count();
$migrate = fn (string $cmd, string $k, array $x = []) => Artisan::call($cmd, ['--path' => 'database/migrations/'.MIG[$k].'.php', '--force' => true] + $x);
$fkRules = fn () => array_count_values(array_map(fn ($r) => substr($r->d, strrpos($r->d, ' ') + 1), DB::select("select pg_get_constraintdef(oid) d from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace")));
$restore = function () use ($recorded, $migrate) {
    foreach (['9B', '8E', '7C'] as $k) {
        if ($recorded($k)) {
            $migrate('migrate:rollback', $k, ['--batch' => DB::table('migrations')->where('migration', MIG[$k])->value('batch')]);
        }
    }
};

$results = [];
$check = function (string $name, bool $ok, mixed $detail = null) use (&$results) {
    $results[] = ['check' => $name, 'pass' => $ok, 'detail' => $detail];
};
$others = (int) DB::selectOne('select count(*) n from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()')->n;
if ($others > 0 || $recorded('7C') || $recorded('8E') || $recorded('9B') || $fkRules() != ['CASCADE' => 11]) {
    fwrite(STDERR, "Baseline test DB tidak sesuai; hentikan.\n");
    exit(1);
}
register_shutdown_function(fn () => $restore());
foreach (['7C', '8E', '9B'] as $k) {
    $migrate('migrate', $k);
}
$check('mirror development: 7C + 8E + 9B diterapkan (11 FK RESTRICT)', $fkRules() == ['RESTRICT' => 11]);

fixture(false);
User::firstOrCreate(['email' => 'dpb.10d@polman.test'], ['name' => 'DPB 10D', 'password' => bcrypt('x'), 'role' => User::ROLE_STAFF_DPB]);
$cust = User::create(['name' => 'Customer 10D', 'email' => 'c10d.'.uniqid().'@polman.test', 'password' => bcrypt('x'), 'role' => User::ROLE_CUSTOMER])->id;
$po = function () use ($cust) {
    $i = DB::table('inquiries')->insertGetId(['customer_id' => $cust, 'document_number' => 'RFQ-10D-'.uniqid(), 'request_type' => 'Produksi Rekayasa', 'description' => 'uji', 'details' => '[]', 'feasibility_status' => 'feasible_inhouse', 'created_at' => now(), 'updated_at' => now()]);
    $q = DB::table('quotations')->insertGetId(['inquiry_id' => $i, 'quotation_number' => 'Q-10D-'.uniqid(), 'products' => '[]', 'total_amount' => 10, 'status' => 'approved', 'created_at' => now(), 'updated_at' => now()]);

    return DB::table('purchase_orders')->insertGetId(['quotation_id' => $q, 'po_number' => 'PO-10D-'.uniqid(), 'issued_date' => '2026-12-09', 'created_at' => now(), 'updated_at' => now()]);
};

$cfg = config('database.connections.pgsql');
$raw = fn () => new PDO("pgsql:host={$cfg['host']};port={$cfg['port']};dbname={$cfg['database']}", $cfg['username'], $cfg['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$proc = function (array $args) {
    $p = proc_open(array_merge([PHP_BINARY], $args), [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);

    return [$p, $pipes];
};
$done = function (array $w): array {
    [$p, $pipes] = $w;
    $o = trim(stream_get_contents($pipes[1])).trim(stream_get_contents($pipes[2]));
    proc_close($p);

    return json_decode($o, true) ?? ['result' => 'raw: '.$o];
};
$waiting = fn (string $app) => (int) DB::selectOne('select count(*) n from pg_stat_activity where application_name = ? and wait_event_type = ?', [$app, 'Lock'])->n;
$waitFor = function (string $app, int $n = 1) use ($waiting): bool {
    $deadline = microtime(true) + 15;
    do {
        if ($waiting($app) >= $n) {
            return true;
        }
        usleep(20000);
    } while (microtime(true) < $deadline);

    return false;
};
$state = fn (int $p) => ['po' => DB::table('purchase_orders')->where('id', $p)->exists(), 'job_sheets' => DB::table('job_sheets')->where('po_id', $p)->count()];
$orphans = fn () => (int) DB::selectOne('select count(*) n from job_sheets j left join purchase_orders p on p.id = j.po_id where p.id is null')->n;
$create = fn (int $p) => $proc([__DIR__.'/create-worker.php', 'job_sheet', (string) $p]);
// Parent delete: isolated SQL DELETE in its own process (no PO delete endpoint exists); reports SQLSTATE or rows.
$destroy = fn (int $p) => $proc(['-r', 'require "'.__DIR__.'/bootstrap.php"; Illuminate\Support\Facades\DB::statement("SET application_name = \'cp10d-sql-delete\'"); try { echo json_encode(["result" => "ok:".Illuminate\Support\Facades\DB::affectingStatement("delete from purchase_orders where id = '.$p.'")]); } catch (Illuminate\Database\QueryException $e) { echo json_encode(["result" => $e->errorInfo[0]]); }']);
$gate = function (int $p) use ($raw) {
    $g = $raw();
    $g->beginTransaction();
    $g->exec("select id from purchase_orders where id = $p for update");

    return $g;
};
$report = [];

// A1. real creation queued first, SQL delete queued second → creation gets the lock first, delete hits RESTRICT
$p = $po();
$g = $gate($p);
$wC = $create($p);
$cWaits = $waitFor('cp9b-create-worker');
$wD = $destroy($p);
$dWaits = $waitFor('cp10d-sql-delete');
$g->rollBack();
[$rc, $rd] = [$done($wC), $done($wD)];
$report['A1 creation antre dulu, DELETE PO sesudahnya'] = ['creation_waited' => $cWaits, 'delete_waited' => $dWaits, 'creation' => $rc, 'delete' => $rd['result']] + $state($p);
$check('A1 creation membuat 1 Job Sheet; DELETE PO menunggu lalu 23001 (RESTRICT); PO & Job Sheet tetap', $cWaits && $dWaits && str_starts_with($rc['result'], 'created: Job Sheet berhasil diregistrasi') && ($rc['http'] ?? null) === 302
    && $rd['result'] === '23001' && $state($p) === ['po' => true, 'job_sheets' => 1], $report['A1 creation antre dulu, DELETE PO sesudahnya']);

// A2. creation transaction (lock PO + insert job sheet) held uncommitted; SQL delete waits, then 23001
$p = $po();
$held = $raw();
$held->beginTransaction();
$held->exec("select id from purchase_orders where id = $p for update");
$held->exec("insert into job_sheets (po_id, job_sheet_number, execution_type, status, delivery_date, created_at, updated_at) values ($p, 'JS-10D-A2-$p', 'inhouse', 'pending', '2026-12-20', now(), now())");
$wD = $destroy($p);
$dWaits = $waitFor('cp10d-sql-delete');
$held->commit();
$rd = $done($wD);
$report['A2 transaksi creation ditahan, DELETE PO'] = ['delete_waited' => $dWaits, 'delete' => $rd['result']] + $state($p);
$check('A2 DELETE PO menunggu lalu 23001; Job Sheet tetap', $dWaits && $rd['result'] === '23001' && $state($p) === ['po' => true, 'job_sheets' => 1], $report['A2 transaksi creation ditahan, DELETE PO']);

// B1. SQL delete queued first, real creation queued second → delete wins, creation gets a controlled response
$p = $po();
$g = $gate($p);
$wD = $destroy($p);
$dWaits = $waitFor('cp10d-sql-delete');
$wC = $create($p);
$cWaits = $waitFor('cp9b-create-worker');
$g->rollBack();
[$rd, $rc] = [$done($wD), $done($wC)];
$report['B1 DELETE PO antre dulu, creation sesudahnya'] = ['delete_waited' => $dWaits, 'creation_waited' => $cWaits, 'delete' => $rd['result'], 'creation' => $rc] + $state($p);
$check('B1 DELETE PO berhasil; creation menunggu lalu 302 "Purchase Order sudah tidak tersedia."; 0 Job Sheet', $dWaits && $cWaits && $rd['result'] === 'ok:1'
    && $rc['result'] === 'rejected: Purchase Order sudah tidak tersedia.' && ($rc['http'] ?? null) === 302 && str_ends_with((string) ($rc['location'] ?? ''), '/dpb/job-sheets')
    && $state($p) === ['po' => false, 'job_sheets' => 0], $report['B1 DELETE PO antre dulu, creation sesudahnya']);

// B2. delete (lock + delete) held uncommitted; real creation waits, then gets the controlled response
$p = $po();
$held = $raw();
$held->beginTransaction();
$held->exec("select id from purchase_orders where id = $p for update");
$held->exec("delete from purchase_orders where id = $p");
$wC = $create($p);
$cWaits = $waitFor('cp9b-create-worker');
$held->commit();
$rc = $done($wC);
$report['B2 DELETE PO ditahan, creation nyata'] = ['creation_waited' => $cWaits, 'creation' => $rc] + $state($p);
$check('B2 creation menunggu lalu 302 "Purchase Order sudah tidak tersedia."; 0 Job Sheet; tanpa 500', $cWaits && $rc['result'] === 'rejected: Purchase Order sudah tidak tersedia.' && ($rc['http'] ?? null) === 302 && $state($p) === ['po' => false, 'job_sheets' => 0], $report['B2 DELETE PO ditahan, creation nyata']);

// C. two creations for the same PO at once → exactly one job sheet
$p = $po();
$g = $gate($p);
$w1 = $create($p);
$w2 = $create($p);
$bothWait = $waitFor('cp9b-create-worker', 2);
$g->rollBack();
$rs = [$done($w1), $done($w2)];
$report['C dua creation bersamaan'] = ['both_waited' => $bothWait, 'results' => array_column($rs, 'result'), 'http' => array_column($rs, 'http')] + $state($p);
$check('C dua creation → tepat 1 Job Sheet; yang lain "Job Sheet untuk Purchase Order ini sudah dibuat."', $bothWait && $state($p) === ['po' => true, 'job_sheets' => 1]
    && count(array_filter($rs, fn ($r) => str_starts_with($r['result'], 'created'))) === 1 && count(array_filter($rs, fn ($r) => $r['result'] === 'rejected: Job Sheet untuk Purchase Order ini sudah dibuat.')) === 1, $report['C dua creation bersamaan']);

$flat = json_encode($report);
$check('tanpa deadlock (40P01), tanpa exception_500, tanpa Job Sheet yatim', ! str_contains($flat, '40P01') && ! str_contains($flat, 'exception_500') && $orphans() === 0, ['orphans' => $orphans()]);

fixture(false);
DB::table('users')->where('email', 'dpb.10d@polman.test')->orWhere('email', 'like', 'c10d.%')->delete();
$restore();
$check('cleanup: 7C/8E/9B tidak tercatat; 11 FK CASCADE (baseline test)', ! $recorded('7C') && ! $recorded('8E') && ! $recorded('9B') && $fkRules() == ['CASCADE' => 11]);

file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-job-sheet-creation-race.json', json_encode(['scenarios' => $report, 'results' => $results], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
foreach ($report as $k => $v) {
    echo '   '.$k.': '.mb_substr(json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), 0, 260)."\n";
}
$pass = 0;
foreach ($results as $x) {
    $pass += $x['pass'] ? 1 : 0;
    echo ($x['pass'] ? 'PASS ' : 'FAIL ').$x['check']."\n";
}
echo "{$pass}/".count($results)." pemeriksaan lulus\n";
exit($pass === count($results) ? 0 : 1);
