<?php

/*
 * Phase 9 · Checkpoint 11B — deterministic races between the DPB quotation edit (PATCH /dpb/quotations/{id}) and the
 * customer approval (POST /quotations/{id}/status), through real HTTP requests in separate processes/connections
 * (residual-audit-worker.php). Requires an EMPTY isolated `production_management_test` whose 11 FKs are RESTRICT
 * (development mirror: 7C + 8E + 9B). The first request pauses on an advisory gate right after a chosen query; every
 * "waits" claim is the blocker edge seen in pg_stat_activity / pg_blocking_pids, never elapsed time. Rows created
 * here are truncated at the end.
 *
 * Run: php tests/Concurrency/pgsql/quotation-edit-race.php > docs/redesign/evidence/phase-9/pgsql-quotation-edit-race.json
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
$scratch = sys_get_temp_dir().'/cp11b-'.bin2hex(random_bytes(4)); // the edit/approval requests here upload nothing
register_shutdown_function(fn () => DB::statement('TRUNCATE '.implode(', ', $tables).' RESTART IDENTITY CASCADE')); // verified empty above

function edge(string $label, int $blocker): ?object
{
    return DB::selectOne("select pid, wait_event_type, wait_event, query from pg_stat_activity where datname = current_database()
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

function start(array $spec): Process
{
    $p = new Process([PHP_BINARY, __DIR__.'/residual-audit-worker.php', base64_encode(json_encode($spec))]);
    $p->setTimeout(60);
    $p->start();

    return $p;
}

function finish(Process $p): array
{
    $p->wait();

    return json_decode(trim($p->getOutput()), true) ?? ['raw' => trim($p->getOutput().$p->getErrorOutput())];
}

/** First request pauses after `pause_after`; the second either waits on its lock ('blocked') or completes ('finished'). */
function gated(string $tag, array $first, array $second, string $mode): array
{
    global $scratch;
    $gate = random_int(1, 2147483647);
    $leader = (int) DB::selectOne('select pg_backend_pid() pid, pg_advisory_lock(?) l', [$gate])->pid;
    try {
        $w1 = start($first + ['label' => "$tag-1", 'gate' => $gate, 'disk_root' => "$scratch/$tag"]);
        $paused = until(fn () => $w1->isRunning() ? edge("$tag-1", $leader) : 'exited', "$tag-1 paused");
        if ($paused === 'exited') {
            // The first request never executed the pause query (e.g. the pre-11B edit takes no row lock): record what
            // actually happened instead of a race, then run the second request on the resulting state.
            $first = finish($w1);

            return ['first_paused' => null, 'note' => "$tag-1 finished without executing the pause query", 'second' => null,
                'responses' => [$first, finish(start($second + ['label' => "$tag-2", 'gate' => 0, 'disk_root' => "$scratch/$tag"]))]];
        }
        $w2 = start($second + ['label' => "$tag-2", 'gate' => 0, 'disk_root' => "$scratch/$tag"]);
        $second = $mode === 'blocked'
            ? until(fn () => edge("$tag-2", (int) $paused->pid), "$tag-2 blocked by $tag-1")
            : until(fn () => ! $w2->isRunning() && edge("$tag-1", $leader) ? 'finished while the first request was still paused' : null, "$tag-2 finished");
    } finally {
        DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
    }

    return ['first_paused' => $paused, 'second' => $second, 'responses' => [finish($w1), finish($w2)]];
}

$dpb = User::create(['name' => 'DPB 11B', 'email' => 'dpb.11b@example.test', 'password' => bcrypt('x'), 'role' => User::ROLE_STAFF_DPB])->id;
$customer = User::create(['name' => 'Customer 11B', 'email' => 'c.11b@example.test', 'password' => bcrypt('x'), 'role' => User::ROLE_CUSTOMER])->id;
$original = [['name' => 'Poros', 'quantity' => 1, 'material' => 'S45C', 'unit_price' => 1000000, 'total_price' => 1000000]];
$revised = [['name' => 'Poros revisi', 'quantity' => 2, 'material' => null, 'unit_price' => 750000, 'total_price' => 1500000]];
$quotation = function (string $tag) use ($customer, $original) {
    $inq = DB::table('inquiries')->insertGetId(['customer_id' => $customer, 'document_number' => "RFQ-11B-$tag", 'request_type' => 'Produksi Rekayasa',
        'description' => 'uji', 'details' => '[]', 'feasibility_status' => 'feasible_inhouse', 'created_at' => now(), 'updated_at' => now()]);

    return DB::table('quotations')->insertGetId(['inquiry_id' => $inq, 'quotation_number' => "Q-11B-$tag", 'products' => json_encode($original), 'notes' => 'awal',
        'payment_terms' => 'DP 30%', 'total_amount' => 1000000, 'status' => 'pending_customer_approval', 'created_at' => now(), 'updated_at' => now()]);
};
$edit = fn (int $q, string $tag) => ['user' => $dpb, 'method' => 'PATCH', 'uri' => "/dpb/quotations/$q", 'referer' => "/dpb/quotations/$q/edit",
    'data' => ['quotation_number' => "Q-11B-$tag", 'products' => $revised, 'notes' => 'revisi', 'payment_terms' => 'Lunas']];
$approve = fn (int $q, string $tag) => ['user' => $customer, 'method' => 'POST', 'uri' => "/quotations/$q/status", 'referer' => "/quotations/$q",
    'data' => ['status' => 'approved', 'po_number' => "PO-11B-$tag"]];
$state = function (int $q) {
    $row = DB::table('quotations')->where('id', $q)->first();

    return ['status' => $row->status, 'quotation_number' => $row->quotation_number, 'products' => json_decode($row->products, true), 'total_amount' => $row->total_amount,
        'notes' => $row->notes, 'payment_terms' => $row->payment_terms, 'purchase_orders' => DB::table('purchase_orders')->where('quotation_id', $q)->pluck('po_number')->all()];
};
$untouched = fn (array $s, string $tag) => $s === ['status' => 'approved', 'quotation_number' => "Q-11B-$tag", 'products' => $original, 'total_amount' => '1000000.00',
    'notes' => 'awal', 'payment_terms' => 'DP 30%', 'purchase_orders' => ["PO-11B-$tag"]];
$ok302 = fn (array $r, string $path) => ($r['http'] ?? null) === 302 && parse_url((string) ($r['location'] ?? ''), PHP_URL_PATH) === $path && ($r['sqlstate'] ?? null) === null;
$approved = fn (array $r) => $ok302($r, '/purchase-orders') && str_starts_with((string) ($r['status'] ?? ''), 'Penawaran disetujui!');
$refused = fn (array $r) => $ok302($r, '/dpb/quotations') && ($r['error'] ?? null) === 'Quotation yang sudah disetujui tidak dapat diubah.' && ($r['status'] ?? null) === null;
$editLock = '/^select \* from "quotations" where "quotations"\."id" = \? limit 1 for update$/';
$approvalLock = '/^select \* from "quotations" where "id" = \? limit 1 for update$/';
$report = [];
$check = function (string $id, string $claim, bool $ok, array $evidence) use (&$report) {
    $report[$id] = ['claim' => $claim, 'pass' => $ok] + $evidence;
};

// A — edit takes the quotation lock first; approval waits, then approves the edited lines.
$q = $quotation('A');
$x = gated('a', $edit($q, 'A') + ['pause_after' => $editLock], $approve($q, 'A'), 'blocked');
[$e, $a] = $x['responses'];
$s = $state($q);
$check('A', 'Edit lebih dahulu: approval menunggu lock edit, lalu menyetujui versi hasil edit; satu PO', $ok302($e, '/dpb/quotations') && ($e['status'] ?? null) === 'Quotation berhasil diperbarui.'
    && $approved($a) && str_contains((string) ($x['second']->query ?? ''), 'for update') && $s === ['status' => 'approved', 'quotation_number' => 'Q-11B-A', 'products' => $revised,
        'total_amount' => '1500000.00', 'notes' => 'revisi', 'payment_terms' => 'Lunas', 'purchase_orders' => ['PO-11B-A']], $x + ['state' => $s]);

// B — approval takes the lock first; the edit (bound while still pending) waits, re-reads, and is refused.
$q = $quotation('B');
$x = gated('b', $approve($q, 'B') + ['pause_after' => $approvalLock], $edit($q, 'B'), 'blocked');
[$a, $e] = $x['responses'];
$s = $state($q);
$check('B', 'Approval lebih dahulu: edit menunggu lock approval, membaca status terbaru, ditolak; produk & total tidak berubah', $approved($a) && $refused($e)
    && preg_match($editLock, str_replace('$1', '?', (string) ($x['second']->query ?? ''))) === 1 && $untouched($s, 'B'), $x + ['state' => $s]);

// C1 — stale form: the edit page was opened while pending; the customer approved; the old form is submitted.
$q = $quotation('C1');
$page = finish(start(['label' => 'c1-page', 'user' => $dpb, 'method' => 'GET', 'uri' => "/dpb/quotations/$q/edit", 'gate' => 0, 'disk_root' => "$scratch/c1"]));
$a = finish(start($approve($q, 'C1') + ['label' => 'c1-approve', 'gate' => 0, 'disk_root' => "$scratch/c1"]));
$e = finish(start($edit($q, 'C1') + ['label' => 'c1-edit', 'gate' => 0, 'disk_root' => "$scratch/c1"]));
$s = $state($q);
$check('C1', 'Form edit basi (dibuka saat pending, dikirim setelah approval) ditolak; Quotation & PO konsisten', ($page['http'] ?? null) === 200 && $approved($a) && $refused($e)
    && $untouched($s, 'C1'), ['responses' => [$page, $a, $e], 'state' => $s]);

// C2 — the 11A E4 interleaving: the edit is bound and validated while pending, the approval completes, then the edit writes.
$q = $quotation('C2');
$x = gated('c2', $edit($q, 'C2') + ['pause_after' => '/^select count\(\*\) as "aggregate" from "quotations"/'], $approve($q, 'C2'), 'finished');
[$e, $a] = $x['responses'];
$s = $state($q);
$check('C2', 'Interleaving E4 (11A): edit sudah lolos binding & validasi saat pending, approval selesai lebih dulu → edit ditolak pada baris terkunci', $approved($a) && $refused($e)
    && $untouched($s, 'C2'), $x + ['state' => $s]);

$flat = json_encode($report);
$orphans = (int) DB::selectOne('select count(*) n from purchase_orders p left join quotations q on q.id = p.quotation_id where q.id is null')->n;
$check('Z', 'Tanpa deadlock (40P01), tanpa HTTP 500, tanpa PO yatim', ! str_contains($flat, '40P01') && ! str_contains($flat, '"http":500') && $orphans === 0, ['orphans' => $orphans]);
DB::statement('TRUNCATE '.implode(', ', $tables).' RESTART IDENTITY CASCADE');

echo json_encode(['database' => PMS_CONCURRENCY_DB, 'restrict_fks' => (int) $fks->r, 'passed' => count(array_filter(array_column($report, 'pass'))).'/'.count($report),
    'cleanup_rows_left' => array_sum(array_map(fn ($t) => DB::table($t)->count(), $tables)), 'scenarios' => $report],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
exit(count(array_filter(array_column($report, 'pass'))) === count($report) ? 0 : 1);
