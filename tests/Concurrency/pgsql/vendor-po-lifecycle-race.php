<?php

/*
 * Phase 9 · Checkpoint 12G — vendor PO edit lifecycle (pending only, locked Job Sheet → vendor PO) against
 * completion, a second edit, completed / paid / deleted POs, plus the Delivery Order `forwarding_instructions` matrix,
 * through real HTTP requests in separate processes (residual-audit-worker.php). Requires an EMPTY isolated
 * `production_management_test` whose 11 FKs are RESTRICT. Waits are blocker edges in pg_stat_activity /
 * pg_blocking_pids, never elapsed time. Rows are truncated at the end.
 *
 * Run: php tests/Concurrency/pgsql/vendor-po-lifecycle-race.php > evidence.json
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
$scratch = sys_get_temp_dir().'/cp12g-'.bin2hex(random_bytes(4));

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

/** $first pauses after `pause_after`; $between runs (harness connection) while it is paused; then $second, recording whether it waits. */
function race(string $tag, array $first, ?array $second, ?callable $between = null): array
{
    $gate = random_int(1, 2147483647);
    $leader = (int) DB::selectOne('select pg_backend_pid() pid, pg_advisory_lock(?) l', [$gate])->pid;
    $outcome = [];
    try {
        $a = call($first, "$tag-1", $gate);
        $paused = until(fn () => $a->isRunning() ? edge("$tag-1", $leader) : 'exited', "$tag first paused");
        $outcome['first_paused'] = $paused !== 'exited';
        if ($between) {
            $between();
        }
        if ($second) {
            $b = call($second, "$tag-2");
            $outcome += until(fn () => ($e = edge("$tag-2", (int) ($paused->pid ?? 0))) ? ['second_waited' => true, 'wait' => $e->query]
                : (! $b->isRunning() ? ['second_waited' => false] : null), "$tag second");
        }
    } finally {
        DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
    }

    return $outcome + ['responses' => array_values(array_filter([done($a), isset($b) ? done($b) : null]))];
}

$user = fn (string $role, string $tag) => User::create(['name' => $tag, 'email' => "$tag.12g@example.test", 'password' => bcrypt('x'), 'role' => $role])->id;
[$customer, $logistik, $finance] = [$user(User::ROLE_CUSTOMER, 'c'), $user(User::ROLE_STAFF_LOGISTIK, 'log'), $user(User::ROLE_STAFF_FINANCE, 'fin')];
$vendor = DB::table('vendors')->insertGetId(['name' => 'Vendor 12G', 'created_at' => now(), 'updated_at' => now()]);
$row = fn (string $t, array $v) => DB::table($t)->insertGetId($v + ['created_at' => now(), 'updated_at' => now()]);
$n = 0;
$jobSheet = function (string $execution, string $status) use ($row, $customer, &$n) {
    $n++;
    $i = $row('inquiries', ['customer_id' => $customer, 'document_number' => "RFQ-12G-$n", 'request_type' => 'Produksi Rekayasa', 'description' => 'uji', 'details' => '[]', 'feasibility_status' => "feasible_$execution"]);
    $q = $row('quotations', ['inquiry_id' => $i, 'quotation_number' => "Q-12G-$n", 'products' => '[]', 'total_amount' => 1000, 'status' => 'approved']);
    $po = $row('purchase_orders', ['quotation_id' => $q, 'po_number' => "PO-12G-$n", 'issued_date' => '2026-12-13']);

    return $row('job_sheets', ['po_id' => $po, 'job_sheet_number' => "JS-12G-$n", 'execution_type' => $execution, 'status' => $status, 'delivery_date' => '2026-12-13']);
};
$pendingPo = fn (string $no) => $row('outbound_pos', ['job_sheet_id' => $jobSheet('outhouse', 'in_progress'), 'vendor_id' => $vendor, 'po_number' => $no, 'amount' => 1000, 'status' => 'pending']);
$update = fn (int $po, string $no, string $amount) => ['user' => $logistik, 'method' => 'PATCH', 'uri' => "/logistik/outbound-pos/$po", 'referer' => '/logistik/outbound-pos', 'data' => ['po_number' => $no, 'amount' => $amount]];
$complete = fn (int $po) => ['user' => $logistik, 'method' => 'PATCH', 'uri' => "/logistik/outbound-pos/$po/status", 'referer' => '/logistik/outbound-pos', 'data' => ['status' => 'completed']];
$vpo = fn (int $id) => (array) DB::table('outbound_pos')->where('id', $id)->first(['po_number', 'amount', 'status', 'payment_status', 'vendor_id']);
$poLock = '/^select \* from "outbound_pos" where "outbound_pos"\."id" = \? limit 1 for update$/';
$bind = '/^select \* from "outbound_pos" where "id" = \? limit 1$/';
$updated = fn (array $r) => ($r['http'] ?? null) === 302 && ($r['status'] ?? null) === 'Outbound PO berhasil diperbarui.';
$refused = fn (array $r) => ($r['http'] ?? null) === 302 && ($r['error'] ?? null) === 'Purchase Order Vendor yang sudah diproses tidak dapat diubah.' && ($r['status'] ?? null) === null;
$completed = fn (array $r) => ($r['http'] ?? null) === 302 && ($r['status'] ?? null) === 'Status Vendor PO berhasil diperbarui.';
$waitsOnJobSheet = fn (array $x) => ($x['second_waited'] ?? false) && str_contains($x['wait'] ?? '', 'from "job_sheets"');
$report = [];
$check = function (string $id, string $claim, bool $pass, array $evidence) use (&$report) {
    $report[$id] = ['claim' => $claim, 'pass' => $pass] + $evidence;
};

// V1 — normal pending edit.
$po = $pendingPo('VPO-12G-1');
$r = run($update($po, 'VPO-12G-1-BARU', '2500.50'), 'v1');
$s = $vpo($po);
$check('V1', 'Edit PO pending berhasil; status tetap pending; nilai sesuai request', $updated($r) && $s['po_number'] === 'VPO-12G-1-BARU' && $s['amount'] === '2500.50' && $s['status'] === 'pending', ['response' => $r, 'final' => $s]);

// V2 — two edits of the same pending PO: the second waits (Job Sheet lock), then writes on the latest row (serialised last-write-wins).
$po = $pendingPo('VPO-12G-2');
$x = race('v2', $update($po, 'VPO-12G-2-A', '1111') + ['pause_after' => $poLock], $update($po, 'VPO-12G-2-B', '2222'));
$s = $vpo($po);
$check('V2', 'Dua edit PO yang sama: edit kedua menunggu lock Job Sheet, lalu menulis setelah edit pertama commit (last-write-wins terserialisasi); tanpa perubahan parsial',
    $waitsOnJobSheet($x) && $updated($x['responses'][0]) && $updated($x['responses'][1]) && $s['po_number'] === 'VPO-12G-2-B' && $s['amount'] === '2222.00' && $s['status'] === 'pending', $x + ['final' => $s]);

// V3 — edit holds the locks first; completion waits, then completes the edited PO.
$po = $pendingPo('VPO-12G-3');
$x = race('v3', $update($po, 'VPO-12G-3-A', '3333') + ['pause_after' => $poLock], $complete($po));
$s = $vpo($po);
$check('V3', 'Edit dulu: completion menunggu, membaca nilai hasil edit, lalu menyelesaikan PO; tidak ada edit setelah completion',
    $waitsOnJobSheet($x) && $updated($x['responses'][0]) && $completed($x['responses'][1]) && $s['po_number'] === 'VPO-12G-3-A' && $s['amount'] === '3333.00' && $s['status'] === 'completed', $x + ['final' => $s]);

// V4 — completion holds the locks first; the edit waits, reads completed, and is refused.
$po = $pendingPo('VPO-12G-4');
$x = race('v4', $complete($po) + ['pause_after' => $poLock], $update($po, 'VPO-12G-4-A', '4444'));
$s = $vpo($po);
$check('V4', 'Completion dulu: edit menunggu, membaca completed, ditolak; nomor & nominal utuh',
    $waitsOnJobSheet($x) && $completed($x['responses'][0]) && $refused($x['responses'][1]) && $s['po_number'] === 'VPO-12G-4' && $s['amount'] === '1000.00' && $s['status'] === 'completed', $x + ['final' => $s]);

// V5 / V6 — completed, and completed + paid through the real workflow, then a direct edit.
$po = $pendingPo('VPO-12G-5');
run($complete($po), 'v5a');
$before = $vpo($po);
$r = run($update($po, 'VPO-12G-5-UBAH', '999999'), 'v5');
$check('V5', 'Edit PO completed ditolak; nomor, nominal, status, pembayaran tidak berubah', $refused($r) && $vpo($po) === $before, ['response' => $r, 'final' => $vpo($po)]);
$po = $pendingPo('VPO-12G-6');
run($complete($po), 'v6a');
$paid = run(['user' => $finance, 'method' => 'PATCH', 'uri' => "/finance/vendor-payments/$po/pay", 'referer' => '/finance/vendor-payments'], 'v6b');
$before = $vpo($po);
$r = run($update($po, 'VPO-12G-6-UBAH', '999999'), 'v6');
$check('V6', 'Edit PO completed + dibayar (workflow sah) ditolak; semua nilai utuh', ($paid['status'] ?? null) === 'Tagihan Vendor berhasil dibayar.' && $before['payment_status'] === 'paid'
    && $refused($r) && $vpo($po) === $before, ['payment' => $paid, 'response' => $r, 'final' => $vpo($po)]);

// V7 — the PO disappears between route binding and the locked re-read (deleted directly; no app path deletes vendor POs).
$po = $pendingPo('VPO-12G-7');
$other = $pendingPo('VPO-12G-7-LAIN');
$otherBefore = $vpo($other);
$x = race('v7', $update($po, 'VPO-12G-7-A', '7777') + ['pause_after' => $bind], null, fn () => DB::table('outbound_pos')->where('id', $po)->delete());
$check('V7', 'PO hilang setelah binding: respons terkontrol (bukan 500); dokumen lain tidak berubah',
    ($x['responses'][0]['http'] ?? null) === 302 && ($x['responses'][0]['error'] ?? null) === 'Purchase Order Vendor sudah tidak tersedia.' && $vpo($other) === $otherBefore, $x);

// D — Delivery Order forwarding_instructions matrix (create + update).
$variants = ['valid' => [['forwarding_instructions' => 'Kirim pagi'], 'Kirim pagi'], 'empty' => [['forwarding_instructions' => ''], null], 'null' => [['forwarding_instructions' => null], null],
    'missing' => [[], null], 'wrong_type' => [['forwarding_instructions' => ['x']], 'invalid']];
$i = 0;
$doResults = [];
$doPass = true;
foreach ($variants as $id => [$field, $expected]) {
    $i++;
    $js = $jobSheet('inhouse', 'completed');
    $c = run(['user' => $logistik, 'method' => 'POST', 'uri' => "/logistik/delivery-orders/$js", 'referer' => "/logistik/delivery-orders/$js/create",
        'data' => $field + ['do_number' => sprintf('DO%s.%04d', date('y'), $i), 'delivery_date' => '2026-12-20', 'quantity' => '1 unit', 'description' => 'Poros']], "dc$i");
    $stored = DB::table('delivery_orders')->where('job_sheet_id', $js)->first(['id', 'forwarding_instructions']);
    $do = $row('delivery_orders', ['job_sheet_id' => $jobSheet('inhouse', 'completed'), 'do_number' => "DO-12G-U$i", 'delivery_date' => '2026-12-13', 'status' => 'delivered', 'quantity' => '1', 'description' => 'uji', 'forwarding_instructions' => 'Lama']);
    $u = run(['user' => $logistik, 'method' => 'PATCH', 'uri' => "/logistik/delivery-orders/$do", 'referer' => '/logistik/delivery-orders', 'data' => $field + ['delivery_date' => '2026-12-21']], "du$i");
    $afterUpdate = DB::table('delivery_orders')->where('id', $do)->value('forwarding_instructions');
    $ok = $expected === 'invalid'
        ? isset($c['errors']['forwarding_instructions']) && $stored === null && isset($u['errors']['forwarding_instructions']) && $afterUpdate === 'Lama'
        : ($c['status'] ?? null) === 'Delivery Order berhasil diterbitkan.' && $stored?->forwarding_instructions === $expected && ($u['status'] ?? null) === 'Delivery Order berhasil diperbarui.' && $afterUpdate === $expected;
    $doPass = $doPass && $ok;
    $doResults[$id] = ['create' => $c, 'stored' => $stored?->forwarding_instructions, 'update' => $u, 'after_update' => $afterUpdate, 'ok' => $ok];
}
$check('D', 'DO forwarding_instructions: valid/kosong/null/tidak dikirim sukses (kosong, null, tidak dikirim → NULL); tipe salah → error validasi; tanpa 500 (create & update)',
    $doPass && ! str_contains(json_encode($doResults), '"http":500'), ['matrix' => $doResults]);

$flat = json_encode($report);
$check('Z', 'Tanpa deadlock (40P01), tanpa HTTP 500 pada skenario Vendor PO', ! str_contains($flat, '40P01') && ! str_contains(json_encode(array_diff_key($report, ['D' => 1])), '"http":500'), []);

echo json_encode(['database' => PMS_CONCURRENCY_DB, 'restrict_fks' => (int) $fks->r, 'passed' => count(array_filter(array_column($report, 'pass'))).'/'.count($report), 'scenarios' => $report],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
exit(count(array_filter(array_column($report, 'pass'))) === count($report) ? 0 : 1);
