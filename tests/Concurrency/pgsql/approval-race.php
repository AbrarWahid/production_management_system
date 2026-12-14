<?php

/*
 * Phase 9 · Checkpoint 10B — deterministic races for CustomerQuotationController::updateStatus (approval)
 * against the DPB quotation destroy (8B), on the isolated PostgreSQL database `production_management_test`
 * only (guarded in bootstrap.php). To mirror development, migrations 7C, 8E and 9B are applied via the
 * Laravel migrator first and rolled back (--path + --batch) at the end; a shutdown hook restores the baseline.
 * Coordination: a gate connection holds FOR UPDATE on the quotation; the workers are started one after the
 * other and each is observed waiting on a lock in pg_stat_activity before the next step; PostgreSQL grants
 * the row lock to waiters in arrival order. No sleep decides the interleaving.
 *
 * Run: php tests/Concurrency/pgsql/approval-race.php → docs/redesign/evidence/phase-9/pgsql-approval-race.json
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
User::firstOrCreate(['email' => 'dpb.10b@polman.test'], ['name' => 'DPB 10B', 'password' => bcrypt('x'), 'role' => User::ROLE_STAFF_DPB]);
$cust = User::create(['name' => 'Customer 10B', 'email' => 'c10b.'.uniqid().'@polman.test', 'password' => bcrypt('x'), 'role' => User::ROLE_CUSTOMER])->id;
$quotation = function () use ($cust) {
    $i = DB::table('inquiries')->insertGetId(['customer_id' => $cust, 'document_number' => 'RFQ-10B-'.uniqid(), 'request_type' => 'Produksi Rekayasa', 'description' => 'uji', 'details' => '[]', 'feasibility_status' => 'feasible_inhouse', 'created_at' => now(), 'updated_at' => now()]);

    return DB::table('quotations')->insertGetId(['inquiry_id' => $i, 'quotation_number' => 'Q-10B-'.uniqid(), 'products' => '[]', 'total_amount' => 10, 'status' => 'pending_customer_approval', 'created_at' => now(), 'updated_at' => now()]);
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
$state = fn (int $q) => ['quotation' => DB::table('quotations')->where('id', $q)->value('status'), 'po_count' => DB::table('purchase_orders')->where('quotation_id', $q)->count()];
$orphans = fn () => (int) DB::selectOne('select count(*) n from purchase_orders p left join quotations q on q.id = p.quotation_id where q.id is null')->n;
$approve = fn (int $q) => $proc([__DIR__.'/create-worker.php', 'customer_po', (string) $q]);
$destroy = fn (int $q) => $proc([__DIR__.'/delete-worker.php', 'quotation', (string) $q]);
$report = [];

// A1. real approval queued first, real delete queued second (gate releases → approval gets the lock first)
$q = $quotation();
$gate = $raw();
$gate->beginTransaction();
$gate->exec("select id from quotations where id = $q for update");
$wA = $approve($q);
$approvalWaits = $waitFor('cp9b-create-worker');
$wD = $destroy($q);
$deleteWaits = $waitFor('cp8b-delete-worker');
$gate->rollBack();
[$ra, $rd] = [$done($wA), $done($wD)];
$report['A1 approval antre lebih dulu, delete antre sesudahnya'] = ['approval_waited' => $approvalWaits, 'delete_waited' => $deleteWaits, 'approval' => $ra, 'delete' => $rd['result']] + $state($q);
$check('A1 approval memperoleh lock dulu → disetujui + 1 PO; delete menunggu lalu ditolak; Quotation tetap', $approvalWaits && $deleteWaits && str_starts_with($ra['result'], 'created: Penawaran disetujui') && ($ra['http'] ?? null) === 302
    && str_starts_with($rd['result'], 'rejected: Quotation yang sudah disetujui') && $state($q) === ['quotation' => 'approved', 'po_count' => 1], $report['A1 approval antre lebih dulu, delete antre sesudahnya']);

// A2. approval transaction (lock + approved + PO) held uncommitted; real delete waits, then is rejected
$q = $quotation();
$held = $raw();
$held->beginTransaction();
$held->exec("select id from quotations where id = $q for update");
$held->exec("update quotations set status = 'approved' where id = $q");
$held->exec("insert into purchase_orders (quotation_id, po_number, issued_date, created_at, updated_at) values ($q, 'PO-10B-A2', '2026-12-09', now(), now())");
$wD = $destroy($q);
$deleteWaits = $waitFor('cp8b-delete-worker');
$held->commit();
$rd = $done($wD);
$report['A2 transaksi approval ditahan, delete nyata'] = ['delete_waited' => $deleteWaits, 'delete' => $rd['result']] + $state($q);
$check('A2 delete menunggu lalu ditolak; Quotation & PO tetap', $deleteWaits && str_starts_with($rd['result'], 'rejected') && $state($q) === ['quotation' => 'approved', 'po_count' => 1], $report['A2 transaksi approval ditahan, delete nyata']);

// B1. real delete queued first, real approval queued second → delete wins, approval gets a controlled response
$q = $quotation();
$gate = $raw();
$gate->beginTransaction();
$gate->exec("select id from quotations where id = $q for update");
$wD = $destroy($q);
$deleteWaits = $waitFor('cp8b-delete-worker');
$wA = $approve($q);
$approvalWaits = $waitFor('cp9b-create-worker');
$gate->rollBack();
[$rd, $ra] = [$done($wD), $done($wA)];
$report['B1 delete antre lebih dulu, approval antre sesudahnya'] = ['delete_waited' => $deleteWaits, 'approval_waited' => $approvalWaits, 'delete' => $rd['result'], 'approval' => $ra] + $state($q);
$check('B1 delete menghapus (sah); approval menunggu lalu 302 "Penawaran sudah tidak tersedia."; tanpa PO baru', $deleteWaits && $approvalWaits && str_starts_with($rd['result'], 'deleted')
    && $ra['result'] === 'rejected: Penawaran sudah tidak tersedia.' && ($ra['http'] ?? null) === 302 && str_ends_with((string) ($ra['location'] ?? ''), '/quotations')
    && $state($q) === ['quotation' => null, 'po_count' => 0], $report['B1 delete antre lebih dulu, approval antre sesudahnya']);

// B2. delete (lock + delete) held uncommitted; real approval waits, then gets the controlled response
$q = $quotation();
$held = $raw();
$held->beginTransaction();
$held->exec("select id from quotations where id = $q for update");
$held->exec("delete from quotations where id = $q");
$wA = $approve($q);
$approvalWaits = $waitFor('cp9b-create-worker');
$held->commit();
$ra = $done($wA);
$report['B2 delete ditahan, approval nyata'] = ['approval_waited' => $approvalWaits, 'approval' => $ra] + $state($q);
$check('B2 approval menunggu lalu 302 "Penawaran sudah tidak tersedia."; tanpa PO; tanpa 500', $approvalWaits && $ra['result'] === 'rejected: Penawaran sudah tidak tersedia.' && ($ra['http'] ?? null) === 302 && $state($q) === ['quotation' => null, 'po_count' => 0], $report['B2 delete ditahan, approval nyata']);

// C. two approvals of the same quotation at once → exactly one PO
$q = $quotation();
$gate = $raw();
$gate->beginTransaction();
$gate->exec("select id from quotations where id = $q for update");
$w1 = $approve($q);
$w2 = $approve($q);
$bothWait = $waitFor('cp9b-create-worker', 2);
$gate->rollBack();
$rs = [$done($w1), $done($w2)];
$report['C dua approval bersamaan'] = ['both_waited' => $bothWait, 'results' => array_column($rs, 'result')] + $state($q);
$check('C dua approval → tepat 1 PO; yang lain "sudah diproses sebelumnya"', $bothWait && $state($q) === ['quotation' => 'approved', 'po_count' => 1]
    && count(array_filter($rs, fn ($r) => str_starts_with($r['result'], 'created'))) === 1 && count(array_filter($rs, fn ($r) => $r['result'] === 'rejected: Penawaran ini sudah diproses sebelumnya.')) === 1, $report['C dua approval bersamaan']);

$flat = json_encode($report);
$check('tanpa deadlock (40P01), tanpa exception_500, tanpa PO yatim', ! str_contains($flat, '40P01') && ! str_contains($flat, 'exception_500') && $orphans() === 0, ['orphans' => $orphans()]);

fixture(false);
DB::table('users')->where('email', 'dpb.10b@polman.test')->orWhere('email', 'like', 'c10b.%')->delete();
$restore();
$check('cleanup: 7C/8E/9B tidak tercatat; 11 FK CASCADE (baseline test)', ! $recorded('7C') && ! $recorded('8E') && ! $recorded('9B') && $fkRules() == ['CASCADE' => 11]);

file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-approval-race.json', json_encode(['scenarios' => $report, 'results' => $results], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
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
