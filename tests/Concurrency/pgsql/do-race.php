<?php

/*
 * Phase 9 · Checkpoint 8C — deterministic race tests for LogistikDeliveryOrderController::store on the
 * isolated PostgreSQL database `production_management_test`.
 * Coordination: a raw second connection holds the competing write UNCOMMITTED; the request runs in a
 * separate process; the harness waits until pg_stat_activity shows that process waiting on a lock, then
 * commits / releases. Polling only observes state; it never decides the interleaving by timing.
 *
 * Run: php tests/Concurrency/pgsql/do-race.php → docs/redesign/evidence/phase-9/pgsql-do-race.json
 */

use App\Models\User;
use Illuminate\Support\Facades\DB;

require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';

$cfg = config('database.connections.pgsql');
$raw = fn () => new PDO("pgsql:host={$cfg['host']};port={$cfg['port']};dbname={$cfg['database']}", $cfg['username'], $cfg['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$start = fn (string $script, array $args) => (function () use ($script, $args) {
    $p = proc_open(array_merge([PHP_BINARY, __DIR__."/$script"], array_map('strval', $args)), [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);

    return [$p, $pipes];
})();
$finish = function (array $w): array {
    [$p, $pipes] = $w;
    $out = trim(stream_get_contents($pipes[1])).trim(stream_get_contents($pipes[2]));
    proc_close($p);

    return json_decode($out, true) ?? ['result' => 'raw: '.$out];
};
$waitForBlocked = function (string $app, int $n): int {
    $deadline = microtime(true) + 15;
    do {
        $c = (int) DB::selectOne('select count(*) n from pg_stat_activity where application_name = ? and wait_event_type = ?', [$app, 'Lock'])->n;
        if ($c >= $n) {
            return $c;
        }
        usleep(20000);
    } while (microtime(true) < $deadline);

    return $c;
};

fixture(false); // customer, inquiry, quotation, PO, completed job sheet + DO (fixture rows only)
DB::table('delivery_orders')->delete();
$poId = DB::table('purchase_orders')->value('id');
User::firstOrCreate(['email' => 'logistik.8c@polman.test'], ['name' => 'Staff Logistik 8C', 'password' => bcrypt('x'), 'role' => User::ROLE_STAFF_LOGISTIK]);
User::firstOrCreate(['email' => 'dpb.8c@polman.test'], ['name' => 'Staff DPB 8C', 'password' => bcrypt('x'), 'role' => User::ROLE_STAFF_DPB]);
// CP12J: one job sheet per PO, one PO per quotation, one quotation per inquiry (database-enforced): every fixture job
// sheet gets its own inquiry → quotation → PO chain, copied from the fixture rows (fixture data only).
$js = function (string $status) use ($poId) {
    $po = (array) DB::table('purchase_orders')->find($poId);
    $q = (array) DB::table('quotations')->find($po['quotation_id']);
    $i = (array) DB::table('inquiries')->find($q['inquiry_id']);
    $tag = uniqid();
    $newI = DB::table('inquiries')->insertGetId(array_merge(array_diff_key($i, ['id' => 1]), ['document_number' => 'RFQ-8C-'.$tag]));
    $newQ = DB::table('quotations')->insertGetId(array_merge(array_diff_key($q, ['id' => 1]), ['inquiry_id' => $newI, 'quotation_number' => 'Q-8C-'.$tag]));
    $newPo = DB::table('purchase_orders')->insertGetId(array_merge(array_diff_key($po, ['id' => 1]), ['quotation_id' => $newQ, 'po_number' => 'PO-8C-'.$tag]));

    return DB::table('job_sheets')->insertGetId(['po_id' => $newPo, 'job_sheet_number' => 'JS-8C-'.$tag, 'execution_type' => 'inhouse', 'status' => $status, 'delivery_date' => '2026-12-09', 'created_at' => now(), 'updated_at' => now()]);
};
$doCount = fn (int $id) => DB::table('delivery_orders')->where('job_sheet_id', $id)->count();
$status = fn (int $id) => DB::table('job_sheets')->where('id', $id)->value('status');
$no = fn () => 'DO-8C-'.uniqid();
$snapshot = fn () => collect(['job_sheets', 'delivery_orders', 'invoices', 'receipts', 'outbound_pos', 'purchase_orders', 'quotations'])->mapWithKeys(fn ($t) => [$t => DB::table($t)->count()])->all();

$report = [];
$check = function (string $name, bool $ok, array $detail) use (&$report) {
    $report[] = ['scenario' => $name, 'pass' => $ok, 'detail' => $detail];
};
$created = fn (array $r) => str_starts_with($r['result'], 'created');
$rejectedWith = fn (array $r, string $msg) => str_starts_with($r['result'], 'rejected: '.$msg);
$no500 = fn (array $r) => ! str_starts_with($r['result'], 'exception_500');

// A. normal
$a = $js('completed');
$r = $finish($start('do-worker.php', [$a, $no()]));
$check('A pembuatan DO normal berhasil; status Job Sheet tetap completed', $created($r) && $doCount($a) === 1 && $status($a) === 'completed', $r);

// B. Job Sheet already gone before the request binds → 404 (routing); gone after binding → controlled rejection (see D)
$b = $js('completed');
DB::table('job_sheets')->where('id', $b)->delete();
$r = $finish($start('do-worker.php', [$b, $no()]));
$check('B Job Sheet tidak tersedia saat binding → 404 (route-model binding)', $r['result'] === 'not_found_404', $r);

// C. status changes (pending → completed by PPC) before the lock is obtained → latest status is used
$c = $js('in_progress');
$conn = $raw();
$conn->beginTransaction();
$conn->exec("select id from job_sheets where id = $c for update");
$w = $start('do-worker.php', [$c, $no()]);
$blocked = $waitForBlocked('cp8c-do-worker', 1);
$conn->exec("update job_sheets set status = 'completed' where id = $c");
$conn->commit();
$r = $finish($w);
$check('C binding melihat in_progress, PPC menyelesaikan sebelum lock diperoleh → status terbaru dipakai (DO terbit)', $blocked >= 1 && $created($r) && $doCount($c) === 1 && $status($c) === 'completed', ['blocked' => $blocked] + $r);

// D. DELETE of the Job Sheet wins first (held uncommitted while the DO request waits) → controlled rejection, no 500
$d = $js('completed');
$before = $snapshot();
$conn = $raw();
$conn->beginTransaction();
$conn->exec("select id from job_sheets where id = $d for update");
$conn->exec("delete from job_sheets where id = $d");
$w = $start('do-worker.php', [$d, $no()]);
$blocked = $waitForBlocked('cp8c-do-worker', 1);
$conn->commit();
$r = $finish($w);
$after = $snapshot();
$check('D DELETE Job Sheet menang → pembuatan DO ditolak terkontrol (tanpa 500), tidak ada DO yatim', $blocked >= 1 && $rejectedWith($r, 'Job Sheet sudah tidak tersedia.') && $no500($r)
    && $after['delivery_orders'] === $before['delivery_orders'] && $after['job_sheets'] === $before['job_sheets'] - 1, ['blocked' => $blocked] + $r);

// E. DO creation wins first (lock + insert held uncommitted) → DPB DELETE waits, then is rejected; DO stays
$e = $js('pending'); // only pending Job Sheets are deletable; DO is inserted directly to exercise the document guard
$conn = $raw();
$conn->beginTransaction();
$conn->exec("select id from job_sheets where id = $e for update");
$conn->exec("insert into delivery_orders (job_sheet_id, do_number, delivery_date, status, quantity, description, created_at, updated_at) values ($e, '".$no()."', '2026-12-10', 'delivered', '1', 'uji', now(), now())");
$w = $start('delete-worker.php', ['jobsheet', $e]);
$blocked = $waitForBlocked('cp8b-delete-worker', 1);
$conn->commit();
$r = $finish($w);
$check('E pembuatan DO menang → DELETE Job Sheet menunggu lalu ditolak; Job Sheet & DO tetap', $blocked >= 1 && str_starts_with($r['result'], 'rejected: Job Sheet yang sudah memiliki') && $doCount($e) === 1 && $status($e) === 'pending', ['blocked' => $blocked] + $r);

// E2. real DO request vs real DELETE request, DO first: DELETE of a completed Job Sheet is rejected anyway
$e2 = $js('completed');
$gate = $raw();
$gate->beginTransaction();
$gate->exec("select id from job_sheets where id = $e2 for update");
$wDo = $start('do-worker.php', [$e2, $no()]);
$waitForBlocked('cp8c-do-worker', 1);
$wDel = $start('delete-worker.php', ['jobsheet', $e2]);
$blocked = $waitForBlocked('cp8b-delete-worker', 1);
$gate->rollBack();
[$rDo, $rDel] = [$finish($wDo), $finish($wDel)];
$check('E2 request DO dan DELETE nyata antre pada lock yang sama → DO terbit, DELETE ditolak', $blocked >= 1 && $created($rDo) && str_starts_with($rDel['result'], 'rejected') && $doCount($e2) === 1, ['do' => $rDo, 'delete' => $rDel]);

// F. two DO requests at once → exactly one DO
$f = $js('completed');
$gate = $raw();
$gate->beginTransaction();
$gate->exec("select id from job_sheets where id = $f for update");
$w1 = $start('do-worker.php', [$f, $no()]);
$w2 = $start('do-worker.php', [$f, $no()]);
$blocked = $waitForBlocked('cp8c-do-worker', 2);
$gate->rollBack();
$rs = [$finish($w1), $finish($w2)];
$check('F dua request DO bersamaan → tepat satu DO; yang lain "sudah ada"', $blocked >= 2 && $doCount($f) === 1 && count(array_filter($rs, $created)) === 1
    && count(array_filter($rs, fn ($r) => $rejectedWith($r, 'Delivery Order untuk Job Sheet ini sudah ada.'))) === 1, ['blocked' => $blocked, 'results' => $rs]);

// G/H. not completed → rejected, no DO, status unchanged; validation failure → no partial row
$g = $js('pending');
$r = $finish($start('do-worker.php', [$g, $no()]));
$check('G Job Sheet pending → ditolak; status tidak berubah; tanpa DO', $rejectedWith($r, 'Delivery Order hanya dapat dibuat') && $status($g) === 'pending' && $doCount($g) === 0, $r);
$h = $js('completed');
$r = $finish($start('do-worker.php', [$h, '']));
$check('H input tidak valid → validasi, tanpa data parsial', str_starts_with($r['result'], 'validation:') && $doCount($h) === 0 && $status($h) === 'completed', $r);

// I. nothing operational/financial lost across all scenarios (only D's deliberate delete removed a Job Sheet)
$check('I tidak ada dokumen hilang akibat race (hanya Job Sheet D yang memang dihapus pesaing)', DB::table('job_sheets')->whereIn('id', [$a, $c, $e, $e2, $f, $g, $h])->count() === 7, []);

fixture(false);
DB::table('users')->whereIn('email', ['logistik.8c@polman.test', 'dpb.8c@polman.test'])->delete();

file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-do-race.json', json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
$pass = 0;
foreach ($report as $r) {
    $pass += $r['pass'] ? 1 : 0;
    echo ($r['pass'] ? 'PASS ' : 'FAIL ').$r['scenario'].'  '.mb_substr(json_encode($r['detail'], JSON_UNESCAPED_UNICODE), 0, 260)."\n";
}
echo "{$pass}/".count($report)." skenario lulus\n";
exit($pass === count($report) ? 0 : 1);
