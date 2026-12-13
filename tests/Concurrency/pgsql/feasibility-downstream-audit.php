<?php

/*
 * Phase 9 · Checkpoint 11G (AUDIT ONLY, characterisation) — what a feasibility change does at each document stage and
 * which neighbouring endpoints it is (not) serialised with, through real HTTP requests in separate processes
 * (residual-audit-worker.php). Records CURRENT behaviour; it changes no application code. Requires an EMPTY isolated
 * `production_management_test` whose 11 FKs are RESTRICT. Waits are blocker edges in pg_stat_activity /
 * pg_blocking_pids. Rows are truncated at the end.
 *
 * Run: php tests/Concurrency/pgsql/feasibility-downstream-audit.php > evidence.json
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
$scratch = sys_get_temp_dir().'/cp11g-'.bin2hex(random_bytes(4));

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

function run(array $spec, string $label): array
{
    return done(call($spec, $label));
}

/** Feasibility change paused while holding its Inquiry lock; does $other wait for it? */
function againstFeasibility(string $tag, array $feasibility, array $other): array
{
    $gate = random_int(1, 2147483647);
    $leader = (int) DB::selectOne('select pg_backend_pid() pid, pg_advisory_lock(?) l', [$gate])->pid;
    try {
        $f = call($feasibility + ['pause_after' => '/^select \* from "inquiries" where "inquiries"\."id" = \? limit 1 for update$/'], "$tag-f", $gate);
        $paused = until(fn () => edge("$tag-f", $leader), "$tag feasibility paused");
        $o = call($other, "$tag-o");
        $outcome = until(fn () => ($e = edge("$tag-o", (int) $paused->pid)) ? ['waited_for_feasibility' => true, 'wait' => $e->query]
            : (! $o->isRunning() ? ['waited_for_feasibility' => false] : null), "$tag other");
    } finally {
        DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
    }

    return $outcome + ['feasibility' => done($f), 'other' => done($o)];
}

$user = fn (string $role, string $tag) => User::create(['name' => $tag, 'email' => "$tag.11g@example.test", 'password' => bcrypt('x'), 'role' => $role])->id;
[$customer, $dpb, $ppc, $logistik] = [$user(User::ROLE_CUSTOMER, 'c'), $user(User::ROLE_STAFF_DPB, 'dpb'), $user(User::ROLE_STAFF_PPC, 'ppc'), $user(User::ROLE_STAFF_LOGISTIK, 'log')];
$vendor = DB::table('vendors')->insertGetId(['name' => 'Vendor 11G', 'created_at' => now(), 'updated_at' => now()]);
$row = fn (string $t, array $v) => DB::table($t)->insertGetId($v + ['created_at' => now(), 'updated_at' => now()]);
$n = 0;
/** Builds a chain up to $stage: A inquiry | B + pending quotation | D + approved quotation & PO | E/F/G + job sheet pending/in_progress/completed */
$chain = function (string $stage, string $feasibility = 'feasible_inhouse') use ($row, $customer, &$n) {
    $n++;
    $c = ['inquiry' => $row('inquiries', ['customer_id' => $customer, 'document_number' => "RFQ-11G-$n", 'request_type' => 'Produksi Rekayasa', 'description' => 'audit', 'details' => '[]', 'feasibility_status' => $feasibility])];
    if ($stage === 'A') {
        return $c;
    }
    $c['quotation'] = $row('quotations', ['inquiry_id' => $c['inquiry'], 'quotation_number' => "Q-11G-$n", 'products' => '[]', 'total_amount' => 1000, 'status' => $stage === 'B' ? 'pending_customer_approval' : 'approved']);
    if ($stage === 'B') {
        return $c;
    }
    $c['po'] = $row('purchase_orders', ['quotation_id' => $c['quotation'], 'po_number' => "PO-11G-$n", 'issued_date' => '2026-12-13']);
    if ($stage === 'D') {
        return $c;
    }
    $c['job_sheet'] = $row('job_sheets', ['po_id' => $c['po'], 'job_sheet_number' => "JS-11G-$n", 'execution_type' => str_replace('feasible_', '', $feasibility),
        'status' => ['E' => 'pending', 'F' => 'in_progress', 'G' => 'completed'][$stage], 'delivery_date' => '2026-12-13']);

    return $c;
};
$feas = fn (int $inquiry, string $to) => ['user' => $dpb, 'method' => 'PATCH', 'uri' => "/dpb/inquiries/$inquiry/feasibility",
    'data' => ['feasibility_status' => $to, 'vendor_id' => $to === 'feasible_outhouse' ? 'Vendor 11G' : null, 'sifat_pesanan' => 'Pekerjaan Normal', 'jenis_pesanan' => 'Pesanan baru', 'dasar_pesanan' => 'Lainnya']];
$approve = fn (int $q, string $po) => ['user' => $customer, 'method' => 'POST', 'uri' => "/quotations/$q/status", 'data' => ['status' => 'approved', 'po_number' => $po]];
$jobSheet = fn (int $po, string $no) => ['user' => $dpb, 'method' => 'POST', 'uri' => "/dpb/job-sheets/$po", 'data' => ['job_sheet_number' => $no, 'pic' => 'Audit', 'delivery_date' => '2026-12-20']];
$quote = fn (int $inq, string $no) => ['user' => $dpb, 'method' => 'POST', 'uri' => "/dpb/quotations/$inq", 'data' => ['quotation_number' => $no, 'products' => [['name' => 'X', 'quantity' => 1, 'material' => null, 'unit_price' => 10, 'total_price' => 10]]]];
$ppcStart = fn (int $js) => ['user' => $ppc, 'method' => 'PATCH', 'uri' => "/ppc/job-sheets/$js/status", 'data' => ['status' => 'in_progress', 'from' => 'pending']];
$vendorPo = fn (int $js, string $no) => ['user' => $logistik, 'method' => 'POST', 'uri' => "/logistik/outbound-pos/$js", 'data' => ['vendor_id' => $vendor, 'po_number' => $no, 'amount' => '1000']];
$inq = fn (int $id) => DB::table('inquiries')->where('id', $id)->value('feasibility_status');
$js = fn (int $po) => DB::table('job_sheets')->where('po_id', $po)->first(['id', 'execution_type', 'status']);
$queues = fn (?object $j) => $j ? ['in_ppc_queue' => $j->execution_type === 'inhouse', 'in_logistik_vendor_queue' => $j->execution_type === 'outhouse'] : null;
$vqs = fn (int $inquiry) => DB::table('vendor_quotations')->where('inquiry_id', $inquiry)->count();
$out = ['stages' => [], 'concurrency' => []];

// ── Stage matrix (sequential, normal UI/HTTP paths) ──
$c = $chain('A', 'pending');
$out['stages']['A_no_quotation'] = ['feasibility_to_rejected' => run($feas($c['inquiry'], 'rejected'), 'a'), 'inquiry_after' => $inq($c['inquiry'])];

$c = $chain('B');
$r1 = run($feas($c['inquiry'], 'rejected'), 'b1');
$r2 = run($approve($c['quotation'], 'PO-11G-B'), 'b2');
$out['stages']['B_quotation_pending'] = ['feasibility_to_rejected' => $r1, 'customer_then_approves' => $r2, 'inquiry_after' => $inq($c['inquiry']),
    'po_for_rejected_inquiry' => DB::table('purchase_orders')->where('quotation_id', $c['quotation'])->exists()];

$c = $chain('D');
$r1 = run($feas($c['inquiry'], 'rejected'), 'd1');
$r2 = run($jobSheet($c['po'], 'JS-11G-D'), 'd2');
$j = $js($c['po']);
$r3 = run($ppcStart($j->id), 'd3');
$r4 = run($vendorPo($j->id, 'VPO-11G-D'), 'd4');
$r5 = run(['user' => $dpb, 'method' => 'DELETE', 'uri' => "/dpb/job-sheets/{$j->id}"], 'd5');
$out['stages']['C_D_quotation_approved_po_issued'] = ['note' => 'Approval creates the PO in the same transaction: an approved quotation without a PO does not occur via the app.',
    'feasibility_to_rejected' => $r1, 'job_sheet_store' => $r2, 'job_sheet' => $j, 'queues' => $queues($j), 'ppc_start' => $r3, 'logistik_vendor_po' => $r4,
    'dpb_delete_pending_job_sheet_recovery' => $r5, 'job_sheet_after_delete' => $js($c['po'])];

$c = $chain('E');
$r1 = run($feas($c['inquiry'], 'feasible_outhouse'), 'e1');
$j = $js($c['po']);
$r2 = run($ppcStart($j->id), 'e2');
$out['stages']['E_job_sheet_pending'] = ['feasibility_to_outhouse' => $r1, 'inquiry_after' => $inq($c['inquiry']), 'vendor_quotations_created' => $vqs($c['inquiry']),
    'job_sheet_unchanged' => $j, 'ppc_still_starts_it' => $r2, 'job_sheet_after' => $js($c['po'])];

foreach (['F' => 'F_job_sheet_in_progress', 'G' => 'G_job_sheet_completed'] as $stage => $key) {
    $c = $chain($stage);
    $before = $js($c['po']);
    $out['stages'][$key] = ['feasibility_to_rejected' => run($feas($c['inquiry'], 'rejected'), strtolower($stage)), 'inquiry_after' => $inq($c['inquiry']),
        'job_sheet_before' => $before, 'job_sheet_after' => $js($c['po'])];
}

// ── Concurrency: feasibility (holding the Inquiry lock) against each neighbour ──
$c = $chain('A');
$out['concurrency']['quotation_store'] = againstFeasibility('k1', $feas($c['inquiry'], 'rejected'), $quote($c['inquiry'], 'Q-11G-K1')) + ['inquiry_after' => $inq($c['inquiry']),
    'quotation_created_for' => DB::table('quotations')->where('inquiry_id', $c['inquiry'])->exists() ? $inq($c['inquiry']) : null];
$c = $chain('B');
$out['concurrency']['customer_approval'] = againstFeasibility('k2', $feas($c['inquiry'], 'rejected'), $approve($c['quotation'], 'PO-11G-K2')) + ['inquiry_after' => $inq($c['inquiry']),
    'po_created' => DB::table('purchase_orders')->where('quotation_id', $c['quotation'])->exists()];
$c = $chain('D');
$out['concurrency']['job_sheet_store'] = againstFeasibility('k3', $feas($c['inquiry'], 'rejected'), $jobSheet($c['po'], 'JS-11G-K3')) + ['inquiry_after' => $inq($c['inquiry']), 'job_sheet' => $js($c['po'])];
$c = $chain('E');
$out['concurrency']['ppc_transition'] = againstFeasibility('k4', $feas($c['inquiry'], 'rejected'), $ppcStart($js($c['po'])->id)) + ['inquiry_after' => $inq($c['inquiry']), 'job_sheet' => $js($c['po'])];
$c = $chain('E', 'feasible_outhouse');
$out['concurrency']['logistik_vendor_po'] = againstFeasibility('k5', $feas($c['inquiry'], 'rejected'), $vendorPo($js($c['po'])->id, 'VPO-11G-K5')) + ['inquiry_after' => $inq($c['inquiry']), 'job_sheet' => $js($c['po'])];

$out['deadlock'] = str_contains(json_encode($out), '40P01');
echo json_encode(['database' => PMS_CONCURRENCY_DB, 'restrict_fks' => (int) $fks->r] + $out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
