<?php

/*
 * Phase 9 · Checkpoint 11H (E6) — feasibility lock vs quotation creation (both orders), vs Job Sheet creation, and the
 * 11A E6 flow, through real HTTP requests in separate processes (residual-audit-worker.php). Requires an EMPTY isolated
 * `production_management_test` whose 11 FKs are RESTRICT. Waits are blocker edges in pg_stat_activity /
 * pg_blocking_pids, never elapsed time. Rows are truncated at the end.
 *
 * Run: php tests/Concurrency/pgsql/feasibility-lifecycle-race.php > evidence.json
 */

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;

require __DIR__.'/bootstrap.php';

set_exception_handler(static function (Throwable $e) {
    fwrite(STDERR, $e->getMessage().PHP_EOL);
    exit(1);
});

$tables = ['receipts', 'invoices', 'delivery_orders', 'outbound_pos', 'job_sheets', 'purchase_orders', 'quotations', 'vendor_quotations', 'inquiries', 'vendors', 'users'];
$fks = DB::selectOne("select count(*) n, count(*) filter (where confdeltype = 'r' and convalidated) r from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace");
if ((int) $fks->n !== 11 || (int) $fks->r !== 11 || array_sum(array_map(fn ($t) => DB::table($t)->count(), $tables)) !== 0) {
    throw new RuntimeException('Required: empty isolated database with 11 validated RESTRICT FKs.');
}
register_shutdown_function(fn () => DB::statement('TRUNCATE '.implode(', ', $tables).' RESTART IDENTITY CASCADE')); // verified empty above
$scratch = sys_get_temp_dir().'/cp11h-'.bin2hex(random_bytes(4));

function edge(string $label, int $blocker): ?object
{
    return DB::selectOne("select pid, wait_event, query from pg_stat_activity where datname = current_database()
        and application_name = ? and wait_event_type = 'Lock' and ? = any(pg_blocking_pids(pid))", [$label, $blocker]);
}

function until(callable $probe, string $what): mixed
{
    $deadline = microtime(true) + 15;
    do {
        if ($hit = $probe()) {
            return $hit;
        }
        usleep(10000); // polling interval only; decisions are observed lock edges or process exits
    } while (microtime(true) < $deadline);
    throw new RuntimeException("Timed out waiting for: $what");
}

function call(array $spec, string $label, int $gate = 0): Process
{
    global $scratch;
    $p = new Process([PHP_BINARY, __DIR__.'/residual-audit-worker.php', base64_encode(json_encode($spec + ['label' => $label, 'gate' => $gate, 'disk_root' => $scratch]))]);
    $p->setTimeout(60);
    $p->start();

    return $p;
}

function done(Process $p): array
{
    $p->wait();
    $r = json_decode(trim($p->getOutput()), true) ?? ['raw' => trim($p->getOutput().$p->getErrorOutput())];

    return array_intersect_key($r, array_flip(['http', 'status', 'error', 'errors', 'sqlstate', 'raw']));
}

/** $first pauses after `pause_after`; returns whether $second waited on it and both responses. */
function race(string $tag, array $first, array $second): array
{
    $gate = random_int(1, 2147483647);
    $leader = (int) DB::selectOne('select pg_backend_pid() pid, pg_advisory_lock(?) l', [$gate])->pid;
    try {
        $a = call($first, "$tag-1", $gate);
        $paused = until(fn () => $a->isRunning() ? edge("$tag-1", $leader) : 'exited', "$tag first paused");
        if ($paused === 'exited') {
            return ['first_paused' => false, 'responses' => [done($a), done(call($second, "$tag-2"))]];
        }
        $b = call($second, "$tag-2");
        $outcome = until(fn () => ($e = edge("$tag-2", (int) $paused->pid)) ? ['second_waited' => true, 'wait' => $e->query]
            : (! $b->isRunning() ? ['second_waited' => false] : null), "$tag second");
    } finally {
        DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
    }

    return $outcome + ['first_paused' => true, 'responses' => [done($a), done($b)]];
}

$user = fn (string $role, string $tag) => User::create(['name' => $tag, 'email' => "$tag.11h@example.test", 'password' => bcrypt('x'), 'role' => $role])->id;
[$customer, $dpb, $ppc] = [$user(User::ROLE_CUSTOMER, 'c'), $user(User::ROLE_STAFF_DPB, 'dpb'), $user(User::ROLE_STAFF_PPC, 'ppc')];
$row = fn (string $t, array $v) => DB::table($t)->insertGetId($v + ['created_at' => now(), 'updated_at' => now()]);
$n = 0;
$inquiry = function (string $f = 'feasible_inhouse') use ($row, $customer, &$n) {
    $n++;

    return $row('inquiries', ['customer_id' => $customer, 'document_number' => "RFQ-11H-$n", 'request_type' => 'Produksi Rekayasa', 'description' => 'uji', 'details' => '[]', 'feasibility_status' => $f]);
};
$withPo = function () use ($row, $inquiry, &$n) {
    $i = $inquiry();
    $q = $row('quotations', ['inquiry_id' => $i, 'quotation_number' => "Q-11H-$n", 'products' => '[]', 'total_amount' => 1000, 'status' => 'approved']);

    return [$i, $row('purchase_orders', ['quotation_id' => $q, 'po_number' => "PO-11H-$n", 'issued_date' => '2026-12-13'])];
};
$feas = fn (int $i, string $to) => ['user' => $dpb, 'method' => 'PATCH', 'uri' => "/dpb/inquiries/$i/feasibility", 'data' => ['feasibility_status' => $to,
    'vendor_id' => $to === 'feasible_outhouse' ? 'Vendor 11H' : null, 'sifat_pesanan' => 'Pekerjaan Normal', 'jenis_pesanan' => 'Pesanan baru', 'dasar_pesanan' => 'Lainnya']];
$quote = fn (int $i, string $no) => ['user' => $dpb, 'method' => 'POST', 'uri' => "/dpb/quotations/$i", 'data' => ['quotation_number' => $no,
    'products' => [['name' => 'X', 'quantity' => 1, 'material' => null, 'unit_price' => 10, 'total_price' => 10]]]];
$jobSheet = fn (int $po, string $no) => ['user' => $dpb, 'method' => 'POST', 'uri' => "/dpb/job-sheets/$po", 'data' => ['job_sheet_number' => $no, 'pic' => 'Uji', 'delivery_date' => '2026-12-20']];
$inquiryLock = '/^select \* from "inquiries" where "inquiries"\."id" = \? limit 1 for update$/';
$poLock = '/^select \* from "purchase_orders" where "purchase_orders"\."id" = \? limit 1 for update$/';
$locked = 'Feasibility tidak dapat diubah karena Inquiry sudah memiliki Quotation.';
$notFeasible = 'Quotation hanya dapat dibuat untuk Inquiry yang dinyatakan layak (inhouse atau outhouse).';
$f = fn (int $i) => DB::table('inquiries')->where('id', $i)->value('feasibility_status');
$report = [];
$check = function (string $id, string $claim, bool $pass, array $evidence) use (&$report) {
    $report[$id] = ['claim' => $claim, 'pass' => $pass] + $evidence;
};

// A — feasibility first (→ rejected); quotation creation waits on the Inquiry lock, reads rejected, is refused.
$i = $inquiry();
$x = race('a', $feas($i, 'rejected') + ['pause_after' => $inquiryLock], $quote($i, 'Q-11H-A'));
$check('A', 'Feasibility dulu: Quotation menunggu lock Inquiry, membaca rejected, ditolak; tanpa Quotation', ($x['second_waited'] ?? false)
    && ($x['responses'][0]['status'] ?? null) === 'Status kelayakan Inquiry berhasil diperbarui.' && ($x['responses'][1]['error'] ?? null) === $notFeasible
    && $f($i) === 'rejected' && DB::table('quotations')->where('inquiry_id', $i)->count() === 0, $x);

// B — quotation first; the feasibility change waits on the Inquiry lock, sees the quotation, is refused.
$i = $inquiry();
$x = race('b', $quote($i, 'Q-11H-B') + ['pause_after' => $inquiryLock], $feas($i, 'rejected'));
$check('B', 'Quotation dulu: perubahan feasibility menunggu, melihat Quotation, ditolak; Quotation & feasibility tetap', ($x['second_waited'] ?? false)
    && ($x['responses'][0]['status'] ?? null) === 'Quotation berhasil dikirim ke Customer.' && ($x['responses'][1]['error'] ?? null) === $locked
    && $f($i) === 'feasible_inhouse' && DB::table('quotations')->where('inquiry_id', $i)->count() === 1, $x);

// C1/C2 — feasibility vs Job Sheet creation (PO exists): the change is refused in either order; the Job Sheet is inhouse.
foreach (['C1' => 'feasibility', 'C2' => 'job_sheet'] as $id => $firstOne) {
    [$i, $po] = $withPo();
    $x = $firstOne === 'feasibility'
        ? race(strtolower($id), $feas($i, 'rejected') + ['pause_after' => $inquiryLock], $jobSheet($po, "JS-11H-$id"))
        : race(strtolower($id), $jobSheet($po, "JS-11H-$id") + ['pause_after' => $poLock], $feas($i, 'rejected'));
    $responses = $firstOne === 'feasibility' ? $x['responses'] : array_reverse($x['responses']);
    $js = DB::table('job_sheets')->where('po_id', $po)->first(['execution_type', 'status']);
    $check($id, "Feasibility vs Job Sheet ($firstOne dulu): perubahan ditolak, Job Sheet inhouse, tanpa deadlock", ($responses[0]['error'] ?? null) === $locked
        && ($responses[1]['status'] ?? null) === 'Job Sheet berhasil diregistrasi.' && $f($i) === 'feasible_inhouse' && $js?->execution_type === 'inhouse', $x + ['job_sheet' => $js]);
}

// D — 11A E6 flow over HTTP: quotation → approval → PO → rejected change refused → Job Sheet inhouse → PPC can start it.
$i = $inquiry();
$steps = ['quotation' => done(call($quote($i, 'Q-11H-D'), 'd1'))];
$q = DB::table('quotations')->where('inquiry_id', $i)->value('id');
$steps['approval'] = done(call(['user' => $customer, 'method' => 'POST', 'uri' => "/quotations/$q/status", 'data' => ['status' => 'approved', 'po_number' => 'PO-11H-D']], 'd2'));
$steps['feasibility_to_rejected'] = done(call($feas($i, 'rejected'), 'd3'));
$po = DB::table('purchase_orders')->where('quotation_id', $q)->value('id');
$steps['job_sheet'] = done(call($jobSheet($po, 'JS-11H-D'), 'd4'));
$js = DB::table('job_sheets')->where('po_id', $po)->first(['id', 'execution_type', 'status']);
$steps['ppc_start'] = done(call(['user' => $ppc, 'method' => 'PATCH', 'uri' => "/ppc/job-sheets/{$js->id}/status", 'data' => ['status' => 'in_progress', 'from' => 'pending']], 'd5'));
$js = DB::table('job_sheets')->where('po_id', $po)->first(['execution_type', 'status']);
$check('D', 'Reproduksi E6: perubahan ke rejected setelah PO ditolak; Job Sheet inhouse masuk antrean PPC dan dapat dimulai', ($steps['feasibility_to_rejected']['error'] ?? null) === $locked
    && $f($i) === 'feasible_inhouse' && ($steps['job_sheet']['status'] ?? null) === 'Job Sheet berhasil diregistrasi.' && $js->execution_type === 'inhouse' && $js->status === 'in_progress',
    ['steps' => $steps, 'job_sheet' => $js]);

$invalid = DB::table('job_sheets')->whereNotIn('execution_type', ['inhouse', 'outhouse'])->count();
$check('Z', 'Tanpa deadlock (40P01), tanpa HTTP 500, tanpa Job Sheet di luar inhouse/outhouse', ! str_contains(json_encode($report), '40P01') && ! str_contains(json_encode($report), '"http":500') && $invalid === 0, ['invalid_job_sheets' => $invalid]);

echo json_encode(['database' => PMS_CONCURRENCY_DB, 'restrict_fks' => (int) $fks->r, 'passed' => count(array_filter(array_column($report, 'pass'))).'/'.count($report), 'scenarios' => $report],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
exit(count(array_filter(array_column($report, 'pass'))) === count($report) ? 0 : 1);
