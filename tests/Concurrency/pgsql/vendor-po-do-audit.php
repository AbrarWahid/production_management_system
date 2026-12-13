<?php

/*
 * Phase 9 · Checkpoint 12F (AUDIT ONLY, characterisation) — current behaviour of vendor PO edits (completed / paid
 * POs, concurrent edits of the same PO, edit vs completion) and of Delivery Order `forwarding_instructions` input
 * variants, through real HTTP requests in separate processes (residual-audit-worker.php). Records behaviour; changes
 * no application code. Requires an EMPTY isolated `production_management_test` whose 11 FKs are RESTRICT. Waits are
 * blocker edges in pg_stat_activity / pg_blocking_pids. Rows are truncated at the end.
 *
 * Run: php tests/Concurrency/pgsql/vendor-po-do-audit.php > evidence.json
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
$scratch = sys_get_temp_dir().'/cp12f-'.bin2hex(random_bytes(4));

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

    return array_intersect_key($r, array_flip(['http', 'status', 'error', 'errors', 'sqlstate', 'exception', 'raw']));
}

function run(array $spec, string $label): array
{
    return done(call($spec, $label));
}

/** $first pauses after `pause_after`; records whether $second waited on it, then both responses. */
function race(string $tag, array $first, array $second): array
{
    $gate = random_int(1, 2147483647);
    $leader = (int) DB::selectOne('select pg_backend_pid() pid, pg_advisory_lock(?) l', [$gate])->pid;
    try {
        $a = call($first, "$tag-1", $gate);
        $paused = until(fn () => $a->isRunning() ? edge("$tag-1", $leader) : 'exited', "$tag first paused");
        $b = call($second, "$tag-2");
        $outcome = until(fn () => ($e = edge("$tag-2", (int) ($paused->pid ?? 0))) ? ['second_waited' => true, 'wait' => $e->query]
            : (! $b->isRunning() ? ['second_waited' => false] : null), "$tag second");
    } finally {
        DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
    }

    return $outcome + ['responses' => [done($a), done($b)]];
}

$user = fn (string $role, string $tag) => User::create(['name' => $tag, 'email' => "$tag.12f@example.test", 'password' => bcrypt('x'), 'role' => $role])->id;
[$customer, $logistik, $finance] = [$user(User::ROLE_CUSTOMER, 'c'), $user(User::ROLE_STAFF_LOGISTIK, 'log'), $user(User::ROLE_STAFF_FINANCE, 'fin')];
$vendor = DB::table('vendors')->insertGetId(['name' => 'Vendor 12F', 'created_at' => now(), 'updated_at' => now()]);
$row = fn (string $t, array $v) => DB::table($t)->insertGetId($v + ['created_at' => now(), 'updated_at' => now()]);
$n = 0;
$jobSheet = function (string $execution, string $status) use ($row, $customer, &$n) {
    $n++;
    $i = $row('inquiries', ['customer_id' => $customer, 'document_number' => "RFQ-12F-$n", 'request_type' => 'Produksi Rekayasa', 'description' => 'uji', 'details' => '[]', 'feasibility_status' => "feasible_$execution"]);
    $q = $row('quotations', ['inquiry_id' => $i, 'quotation_number' => "Q-12F-$n", 'products' => '[]', 'total_amount' => 1000, 'status' => 'approved']);
    $po = $row('purchase_orders', ['quotation_id' => $q, 'po_number' => "PO-12F-$n", 'issued_date' => '2026-12-13']);

    return $row('job_sheets', ['po_id' => $po, 'job_sheet_number' => "JS-12F-$n", 'execution_type' => $execution, 'status' => $status, 'delivery_date' => '2026-12-13']);
};
$store = fn (int $js, string $no) => ['user' => $logistik, 'method' => 'POST', 'uri' => "/logistik/outbound-pos/$js", 'referer' => '/logistik/outbound-pos', 'data' => ['vendor_id' => $vendor, 'po_number' => $no, 'amount' => '1000']];
$update = fn (int $po, string $no, string $amount) => ['user' => $logistik, 'method' => 'PATCH', 'uri' => "/logistik/outbound-pos/$po", 'referer' => '/logistik/outbound-pos', 'data' => ['po_number' => $no, 'amount' => $amount]];
$complete = fn (int $po) => ['user' => $logistik, 'method' => 'PATCH', 'uri' => "/logistik/outbound-pos/$po/status", 'referer' => '/logistik/outbound-pos', 'data' => ['status' => 'completed']];
$pay = fn (int $po) => ['user' => $finance, 'method' => 'PATCH', 'uri' => "/finance/vendor-payments/$po/pay", 'referer' => '/finance/vendor-payments'];
$vpo = fn (int $id) => (array) DB::table('outbound_pos')->where('id', $id)->first(['po_number', 'amount', 'status', 'payment_status', 'vendor_id']);
$jsState = fn (int $id) => DB::table('job_sheets')->where('id', $id)->value('status');
$bindVpo = '/^select \* from "outbound_pos" where "id" = \? limit 1$/';
$out = ['vendor_po' => [], 'delivery_order' => []];

// V1 — a vendor PO completed through the workflow and paid by Finance, then edited through the normal endpoint.
$js = $jobSheet('outhouse', 'pending');
$steps = ['store' => run($store($js, 'VPO-12F-1'), 'v1a')];
$po = (int) DB::table('outbound_pos')->where('job_sheet_id', $js)->value('id');
$steps['complete'] = run($complete($po), 'v1b');
$steps['finance_pay'] = run($pay($po), 'v1c');
$paid = $vpo($po);
$steps['edit_page_GET'] = run(['user' => $logistik, 'method' => 'GET', 'uri' => "/logistik/outbound-pos/$po/edit"], 'v1d');
$steps['update_number_and_amount'] = run($update($po, 'VPO-12F-1-UBAH', '999999'), 'v1e');
$out['vendor_po']['V1_completed_and_paid_edit'] = ['steps' => $steps, 'after_payment' => $paid, 'after_edit' => $vpo($po), 'job_sheet_status' => $jsState($js),
    'note' => 'update() accepts only po_number and amount (vendor_id is not editable); the UI shows the edit link only for pending POs'];

// V2 — two edits of the same PO, both read the same initial row (first pauses after route binding).
$js = $jobSheet('outhouse', 'in_progress');
$po = $row('outbound_pos', ['job_sheet_id' => $js, 'vendor_id' => $vendor, 'po_number' => 'VPO-12F-2', 'amount' => 1000, 'status' => 'pending']);
$x = race('v2', $update($po, 'VPO-12F-2-A', '1111') + ['pause_after' => $bindVpo], $update($po, 'VPO-12F-2-B', '2222'));
$out['vendor_po']['V2_concurrent_edits_same_po'] = $x + ['final' => $vpo($po)];

// V3 — edit bound while pending; the PO is completed (job sheet + PO locked) before the edit writes.
$js = $jobSheet('outhouse', 'in_progress');
$po = $row('outbound_pos', ['job_sheet_id' => $js, 'vendor_id' => $vendor, 'po_number' => 'VPO-12F-3', 'amount' => 1000, 'status' => 'pending']);
$x = race('v3', $update($po, 'VPO-12F-3-A', '3333') + ['pause_after' => $bindVpo], $complete($po));
$out['vendor_po']['V3_stale_edit_vs_completion'] = $x + ['final' => $vpo($po), 'job_sheet_status' => $jsState($js)];

// V4 — completion holds the job sheet + PO locks; does an edit wait?
$js = $jobSheet('outhouse', 'in_progress');
$po = $row('outbound_pos', ['job_sheet_id' => $js, 'vendor_id' => $vendor, 'po_number' => 'VPO-12F-4', 'amount' => 1000, 'status' => 'pending']);
$x = race('v4', $complete($po) + ['pause_after' => '/^select \* from "outbound_pos" where "outbound_pos"\."id" = \? limit 1 for update$/'], $update($po, 'VPO-12F-4-A', '4444'));
$out['vendor_po']['V4_completion_holds_lock_vs_edit'] = $x + ['final' => $vpo($po), 'job_sheet_status' => $jsState($js)];

// D — Delivery Order `forwarding_instructions` variants on completed job sheets (direct HTTP requests).
$base = ['do_number' => '', 'delivery_date' => '2026-12-20', 'quantity' => '1 unit', 'description' => 'Poros'];
$variants = ['A_valid' => ['forwarding_instructions' => 'Kirim pagi hari'], 'B_empty_string' => ['forwarding_instructions' => ''], 'C_null' => ['forwarding_instructions' => null],
    'D_missing' => [], 'E_wrong_type_array' => ['forwarding_instructions' => ['x']]];
$i = 0;
foreach ($variants as $id => $field) {
    $i++;
    $js = $jobSheet('inhouse', 'completed');
    $r = run(['user' => $logistik, 'method' => 'POST', 'uri' => "/logistik/delivery-orders/$js", 'referer' => "/logistik/delivery-orders/$js/create", 'data' => $field + ['do_number' => sprintf('DO%s.%04d', date('y'), $i)] + $base], "d$i");
    $out['delivery_order']['create_'.$id] = ['response' => $r, 'stored' => DB::table('delivery_orders')->where('job_sheet_id', $js)->first(['do_number', 'forwarding_instructions'])];
}
$do = (int) DB::table('delivery_orders')->value('id');
$out['delivery_order']['update_D_missing'] = ['response' => run(['user' => $logistik, 'method' => 'PATCH', 'uri' => "/logistik/delivery-orders/$do", 'referer' => '/logistik/delivery-orders', 'data' => ['delivery_date' => '2026-12-21']], 'du')];

$out['deadlock'] = str_contains(json_encode($out), '40P01');
echo json_encode(['database' => PMS_CONCURRENCY_DB, 'restrict_fks' => (int) $fks->r] + $out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
