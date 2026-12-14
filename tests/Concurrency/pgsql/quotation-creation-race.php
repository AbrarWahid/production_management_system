<?php

/*
 * Phase 9 · Checkpoint 10C — deterministic races for DpbQuotationController::store (DPB quotation creation)
 * against the Inquiry destroy (R2) and against itself, on the isolated PostgreSQL database `production_management_test`
 * only (guarded in bootstrap.php). To mirror development, migrations 7C, 8E and 9B are applied via the
 * Laravel migrator first and rolled back (--path + --batch) at the end; a shutdown hook restores the baseline.
 * Coordination: a gate connection holds FOR UPDATE on the inquiry; the workers are started one after the
 * other and each is observed waiting on a lock in pg_stat_activity before the next step; PostgreSQL grants
 * the row lock to waiters in arrival order. No sleep decides the interleaving.
 *
 * Run: php tests/Concurrency/pgsql/quotation-creation-race.php → docs/redesign/evidence/phase-9/pgsql-quotation-creation-race.json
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
User::firstOrCreate(['email' => 'dpb.10c@polman.test'], ['name' => 'DPB 10C', 'password' => bcrypt('x'), 'role' => User::ROLE_STAFF_DPB]);
$cust = User::create(['name' => 'Customer 10C', 'email' => 'c10c.'.uniqid().'@polman.test', 'password' => bcrypt('x'), 'role' => User::ROLE_CUSTOMER])->id;
// CP11H: quotations need a feasible Inquiry and R2 deletes only pending/rejected ones, so creation-side scenarios use a
// feasible Inquiry (R2 is then refused by its guard) and delete-first scenarios a pending one (creation sees it missing).
$inquiry = fn (string $status = 'feasible_inhouse') => DB::table('inquiries')->insertGetId(['customer_id' => $cust, 'document_number' => 'RFQ-10C-'.uniqid(), 'request_type' => 'Produksi Rekayasa', 'description' => 'uji', 'details' => '[]', 'feasibility_status' => $status, 'created_at' => now(), 'updated_at' => now()]);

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
$state = fn (int $i) => ['inquiry' => DB::table('inquiries')->where('id', $i)->exists(), 'quotations' => DB::table('quotations')->where('inquiry_id', $i)->count()];
$orphans = fn () => (int) DB::selectOne('select count(*) n from quotations q left join inquiries i on i.id = q.inquiry_id where i.id is null')->n;
$create = fn (int $i) => $proc([__DIR__.'/create-worker.php', 'quotation', (string) $i]);
$destroy = fn (int $i) => $proc([__DIR__.'/guard-worker.php', 'inquiry', (string) $i]);
$gate = function (int $i) use ($raw) {
    $g = $raw();
    $g->beginTransaction();
    $g->exec("select id from inquiries where id = $i for update");

    return $g;
};
$report = [];

// A1. real creation queued first, real R2 delete queued second → creation gets the lock first
$i = $inquiry();
$g = $gate($i);
$wC = $create($i);
$cWaits = $waitFor('cp9b-create-worker');
$wD = $destroy($i);
$dWaits = $waitFor('cp9a-guard-worker');
$g->rollBack();
[$rc, $rd] = [$done($wC), $done($wD)];
$report['A1 creation antre dulu, delete R2 sesudahnya'] = ['creation_waited' => $cWaits, 'delete_waited' => $dWaits, 'creation' => $rc, 'delete' => $rd['result']] + $state($i);
$check('A1 creation membuat 1 Quotation; delete menunggu lalu ditolak (R2); Inquiry & Quotation tetap', $cWaits && $dWaits && str_starts_with($rc['result'], 'created: Quotation berhasil dikirim') && ($rc['http'] ?? null) === 302
    && str_starts_with($rd['result'], 'rejected: Inquiry ini tidak dapat dihapus') && $state($i) === ['inquiry' => true, 'quotations' => 1], $report['A1 creation antre dulu, delete R2 sesudahnya']);

// A2. creation transaction (lock inquiry + insert quotation) held uncommitted; real R2 delete waits, then is rejected
$i = $inquiry();
$held = $raw();
$held->beginTransaction();
$held->exec("select id from inquiries where id = $i for update");
$held->exec("insert into quotations (inquiry_id, quotation_number, products, total_amount, status, created_at, updated_at) values ($i, 'Q-10C-A2', '[]', 1, 'pending_customer_approval', now(), now())");
$wD = $destroy($i);
$dWaits = $waitFor('cp9a-guard-worker');
$held->commit();
$rd = $done($wD);
$report['A2 transaksi creation ditahan, delete R2 nyata'] = ['delete_waited' => $dWaits, 'delete' => $rd['result']] + $state($i);
$check('A2 delete menunggu lalu ditolak; Quotation tetap', $dWaits && str_starts_with($rd['result'], 'rejected') && $state($i) === ['inquiry' => true, 'quotations' => 1], $report['A2 transaksi creation ditahan, delete R2 nyata']);

// B1. real R2 delete queued first, real creation queued second → delete wins, creation gets a controlled response
$i = $inquiry('pending');
$g = $gate($i);
$wD = $destroy($i);
$dWaits = $waitFor('cp9a-guard-worker');
$wC = $create($i);
$cWaits = $waitFor('cp9b-create-worker');
$g->rollBack();
[$rd, $rc] = [$done($wD), $done($wC)];
$report['B1 delete R2 antre dulu, creation sesudahnya'] = ['delete_waited' => $dWaits, 'creation_waited' => $cWaits, 'delete' => $rd['result'], 'creation' => $rc] + $state($i);
$check('B1 delete sah; creation menunggu lalu 302 "Inquiry sudah tidak tersedia."; 0 Quotation', $dWaits && $cWaits && str_starts_with($rd['result'], 'deleted')
    && $rc['result'] === 'rejected: Inquiry sudah tidak tersedia.' && ($rc['http'] ?? null) === 302 && str_ends_with((string) ($rc['location'] ?? ''), '/dpb/quotations')
    && $state($i) === ['inquiry' => false, 'quotations' => 0], $report['B1 delete R2 antre dulu, creation sesudahnya']);

// B2. delete (lock + delete) held uncommitted; real creation waits, then gets the controlled response
$i = $inquiry('pending');
$held = $raw();
$held->beginTransaction();
$held->exec("select id from inquiries where id = $i for update");
$held->exec("delete from inquiries where id = $i");
$wC = $create($i);
$cWaits = $waitFor('cp9b-create-worker');
$held->commit();
$rc = $done($wC);
$report['B2 delete ditahan, creation nyata'] = ['creation_waited' => $cWaits, 'creation' => $rc] + $state($i);
$check('B2 creation menunggu lalu 302 "Inquiry sudah tidak tersedia."; 0 Quotation; tanpa 500', $cWaits && $rc['result'] === 'rejected: Inquiry sudah tidak tersedia.' && ($rc['http'] ?? null) === 302 && $state($i) === ['inquiry' => false, 'quotations' => 0], $report['B2 delete ditahan, creation nyata']);

// C. two creations for the same inquiry at once → exactly one quotation
$i = $inquiry();
$g = $gate($i);
$w1 = $create($i);
$w2 = $create($i);
$bothWait = $waitFor('cp9b-create-worker', 2);
$g->rollBack();
$rs = [$done($w1), $done($w2)];
$report['C dua creation bersamaan'] = ['both_waited' => $bothWait, 'results' => array_column($rs, 'result'), 'http' => array_column($rs, 'http')] + $state($i);
$check('C dua creation → tepat 1 Quotation; yang lain "Quotation untuk Inquiry ini sudah dibuat."', $bothWait && $state($i) === ['inquiry' => true, 'quotations' => 1]
    && count(array_filter($rs, fn ($r) => str_starts_with($r['result'], 'created'))) === 1 && count(array_filter($rs, fn ($r) => $r['result'] === 'rejected: Quotation untuk Inquiry ini sudah dibuat.')) === 1, $report['C dua creation bersamaan']);

$flat = json_encode($report);
$check('tanpa deadlock (40P01), tanpa exception_500, tanpa Quotation yatim', ! str_contains($flat, '40P01') && ! str_contains($flat, 'exception_500') && $orphans() === 0, ['orphans' => $orphans()]);

fixture(false);
DB::table('users')->where('email', 'dpb.10c@polman.test')->orWhere('email', 'like', 'c10c.%')->delete();
$restore();
$check('cleanup: 7C/8E/9B tidak tercatat; 11 FK CASCADE (baseline test)', ! $recorded('7C') && ! $recorded('8E') && ! $recorded('9B') && $fkRules() == ['CASCADE' => 11]);

file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-quotation-creation-race.json', json_encode(['scenarios' => $report, 'results' => $results], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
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
