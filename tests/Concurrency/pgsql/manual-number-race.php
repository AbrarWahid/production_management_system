<?php

/*
 * Phase 9 · Checkpoint 12E — user-entered numbers taken concurrently after validation: vendor PO create, vendor PO
 * update, DPB quotation edit; an unrelated unique violation; approved quotation immutability. Real HTTP requests in
 * separate processes/connections (residual-audit-worker.php). Requires an EMPTY isolated `production_management_test`
 * whose 11 FKs are RESTRICT. Waits are blocker edges in pg_stat_activity / pg_blocking_pids, never elapsed time.
 * Temporary triggers are dropped in `finally`; rows are truncated at the end.
 *
 * Run: php tests/Concurrency/pgsql/manual-number-race.php > evidence.json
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
register_shutdown_function(function () use ($tables) {
    DB::unprepared('DROP TRIGGER IF EXISTS cp12e_fail ON outbound_pos; DROP TRIGGER IF EXISTS cp12e_fail ON quotations; DROP FUNCTION IF EXISTS cp12e_fail();');
    DB::statement('TRUNCATE '.implode(', ', $tables).' RESTART IDENTITY CASCADE'); // verified empty above
});
$scratch = sys_get_temp_dir().'/cp12e-'.bin2hex(random_bytes(4)); // no uploads on these paths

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
    global $scratch;
    $p = new Process([PHP_BINARY, __DIR__.'/residual-audit-worker.php', base64_encode(json_encode($spec + ['disk_root' => $scratch]))]);
    $p->setTimeout(60);
    $p->start();

    return $p;
}

function finish(Process $p): array
{
    $p->wait();
    $r = json_decode(trim($p->getOutput()), true) ?? ['raw' => trim($p->getOutput().$p->getErrorOutput())];

    return array_intersect_key($r, array_flip(['http', 'location', 'status', 'error', 'errors', 'sqlstate', 'constraint', 'exception', 'raw']));
}

/** First request pauses after $pause; the second either waits on it or (no transaction held) finishes. */
function gated(string $tag, array $first, array $second, string $pause): array
{
    $gate = random_int(1, 2147483647);
    $leader = (int) DB::selectOne('select pg_backend_pid() pid, pg_advisory_lock(?) l', [$gate])->pid;
    try {
        $w1 = start($first + ['label' => "$tag-1", 'gate' => $gate, 'pause_after' => $pause]);
        $paused = until(fn () => $w1->isRunning() ? edge("$tag-1", $leader) : 'exited', "$tag-1 paused");
        if ($paused === 'exited') {
            return ['first_paused' => null, 'second' => null, 'responses' => [finish($w1), finish(start($second + ['label' => "$tag-2", 'gate' => 0]))]];
        }
        $w2 = start($second + ['label' => "$tag-2", 'gate' => 0]);
        $secondEdge = until(fn () => edge("$tag-2", (int) $paused->pid) ?? (! $w2->isRunning() ? 'finished without waiting for the first request' : null), "$tag-2 blocked or finished");
    } finally {
        DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
    }

    return ['first_paused' => $paused, 'second' => $secondEdge, 'responses' => [finish($w1), finish($w2)]];
}

$user = fn (string $role, string $tag) => User::create(['name' => $tag, 'email' => "$tag.12e@example.test", 'password' => bcrypt('x'), 'role' => $role])->id;
[$customer, $dpb, $logistik] = [$user(User::ROLE_CUSTOMER, 'c'), $user(User::ROLE_STAFF_DPB, 'dpb'), $user(User::ROLE_STAFF_LOGISTIK, 'log')];
$vendor = DB::table('vendors')->insertGetId(['name' => 'Vendor 12E', 'created_at' => now(), 'updated_at' => now()]);
$row = fn (string $t, array $v) => DB::table($t)->insertGetId($v + ['created_at' => now(), 'updated_at' => now()]);
$products = [['name' => 'Poros', 'quantity' => 1, 'material' => null, 'unit_price' => 1000, 'total_price' => 1000]];
$n = 0;
$quotation = function (string $status = 'pending_customer_approval') use ($row, $customer, $products, &$n) {
    $n++;
    $i = $row('inquiries', ['customer_id' => $customer, 'document_number' => "RFQ-12E-$n", 'request_type' => 'Produksi Rekayasa', 'description' => 'uji', 'details' => '[]', 'feasibility_status' => 'feasible_outhouse']);

    return $row('quotations', ['inquiry_id' => $i, 'quotation_number' => "Q-12E-$n", 'products' => json_encode($products), 'total_amount' => 1000, 'status' => $status]);
};
$jobSheet = function (string $status = 'pending') use ($row, $quotation, &$n) {
    $po = $row('purchase_orders', ['quotation_id' => $quotation('approved'), 'po_number' => "PO-12E-$n", 'issued_date' => '2026-12-13']);

    return $row('job_sheets', ['po_id' => $po, 'job_sheet_number' => "JS-12E-$n", 'execution_type' => 'outhouse', 'status' => $status, 'delivery_date' => '2026-12-13']);
};
$vendorPo = fn (string $no) => $row('outbound_pos', ['job_sheet_id' => $jobSheet('in_progress'), 'vendor_id' => $vendor, 'po_number' => $no, 'amount' => 1000, 'status' => 'pending']);
$storeVpo = fn (int $js, string $no) => ['user' => $logistik, 'method' => 'POST', 'uri' => "/logistik/outbound-pos/$js", 'referer' => '/logistik/outbound-pos', 'data' => ['vendor_id' => $vendor, 'po_number' => $no, 'amount' => '1500.50']];
$updateVpo = fn (int $po, string $no) => ['user' => $logistik, 'method' => 'PATCH', 'uri' => "/logistik/outbound-pos/$po", 'referer' => '/logistik/outbound-pos', 'data' => ['po_number' => $no, 'amount' => '2500']];
$updateQ = fn (int $q, string $no) => ['user' => $dpb, 'method' => 'PATCH', 'uri' => "/dpb/quotations/$q", 'referer' => "/dpb/quotations/$q/edit",
    'data' => ['quotation_number' => $no, 'products' => [['name' => 'Flange', 'quantity' => 3, 'material' => null, 'unit_price' => 250, 'total_price' => 750]], 'notes' => 'baru']];
$get = fn (string $t, int $id) => (array) DB::table($t)->where('id', $id)->first();
$conflict = fn (array $r, string $field, string $referer) => ($r['http'] ?? null) === 302 && parse_url((string) ($r['location'] ?? ''), PHP_URL_PATH) === $referer
    && ($r['errors'][$field][0] ?? null) === 'The '.str_replace('_', ' ', $field).' has already been taken.' && ($r['sqlstate'] ?? null) === null;
$report = [];
$check = function (string $id, string $claim, bool $pass, array $evidence) use (&$report) {
    $report[$id] = ['claim' => $claim, 'pass' => $pass] + $evidence;
};

// A — vendor PO create: two job sheets, same manual number.
[$js1, $js2] = [$jobSheet(), $jobSheet()];
$before = $get('job_sheets', $js2);
$x = gated('a', $storeVpo($js1, 'VPO-SAMA-A'), $storeVpo($js2, 'VPO-SAMA-A'), '/^insert into "outbound_pos"/');
$check('A', 'PO Vendor create, nomor sama: request kedua menunggu entri unik, lalu error validasi po_number (bukan 500); Job Sheet kedua tetap pending, tanpa PO',
    ($x['responses'][0]['http'] ?? null) === 302 && ($x['responses'][0]['status'] ?? null) !== null && $conflict($x['responses'][1], 'po_number', '/logistik/outbound-pos')
    && is_object($x['second']) && $get('job_sheets', $js2) === $before && DB::table('outbound_pos')->where('job_sheet_id', $js2)->count() === 0
    && DB::table('outbound_pos')->where('po_number', 'VPO-SAMA-A')->count() === 1, $x);

// B — vendor PO update: two vendor POs edited to the same number (update runs without a transaction: autocommit).
[$p1, $p2] = [$vendorPo('VPO-B-1'), $vendorPo('VPO-B-2')];
// The update holds no transaction, so the race window is between the request's own unique check and its UPDATE:
// the first request pauses right after its validation query while the second edit commits the same number.
$before = $get('outbound_pos', $p1);
$x = gated('b', $updateVpo($p1, 'VPO-SAMA-B'), $updateVpo($p2, 'VPO-SAMA-B'), '/^select count\(\*\) as "aggregate" from "outbound_pos"/');
$check('B', 'PO Vendor update, nomor sama: request yang lolos validasi lalu kalah mendapat error validasi po_number (bukan 500); PO-nya tidak berubah',
    $conflict($x['responses'][0], 'po_number', '/logistik/outbound-pos') && ($x['responses'][1]['status'] ?? null) === 'Outbound PO berhasil diperbarui.'
    && $get('outbound_pos', $p1) === $before && DB::table('outbound_pos')->where('po_number', 'VPO-SAMA-B')->value('id') === $p2, $x);

// C — DPB quotation edit: two pending/rejected quotations edited to the same number (11B locked transaction).
[$q1, $q2] = [$quotation(), $quotation('rejected')];
$before = $get('quotations', $q2);
$x = gated('c', $updateQ($q1, 'Q26.0888'), $updateQ($q2, 'Q26.0888'), '/^update "quotations"/');
$check('C', 'Edit Quotation, nomor sama: request kedua menunggu entri unik, lalu error validasi quotation_number; Quotation kedua (produk, total, status) tidak berubah',
    ($x['responses'][0]['status'] ?? null) === 'Quotation berhasil diperbarui.' && $conflict($x['responses'][1], 'quotation_number', "/dpb/quotations/$q2/edit")
    && is_object($x['second']) && $get('quotations', $q2) === $before, $x);

// D — an unrelated unique violation is not mapped to a number error.
foreach (['D1' => ['outbound_pos', fn () => $storeVpo($jobSheet(), 'VPO-D1')], 'D2' => ['quotations', null]] as $id => [$t, $spec]) {
    $target = $id === 'D2' ? $quotation() : null;
    $request = $id === 'D2' ? $updateQ($target, 'Q26.0999') : $spec();
    DB::unprepared("CREATE OR REPLACE FUNCTION cp12e_fail() RETURNS trigger AS \$\$ BEGIN RAISE EXCEPTION 'duplicate key value violates unique constraint \"cp12e_other_unique\"' USING ERRCODE = '23505'; END \$\$ LANGUAGE plpgsql;
        CREATE TRIGGER cp12e_fail BEFORE INSERT OR UPDATE ON $t FOR EACH ROW EXECUTE FUNCTION cp12e_fail();");
    try {
        $r = finish(start($request + ['label' => strtolower($id), 'gate' => 0]));
    } finally {
        DB::unprepared("DROP TRIGGER IF EXISTS cp12e_fail ON $t;");
    }
    $check($id, "$t: 23505 dari constraint lain tidak dipetakan menjadi error nomor; 500 dengan error asli",
        ($r['http'] ?? null) === 500 && ($r['sqlstate'] ?? null) === '23505' && ($r['constraint'] ?? null) === 'cp12e_other_unique' && ($r['errors'] ?? null) === null, ['response' => $r]);
}

// K — approved quotation stays immutable (11B).
$approved = $quotation('approved');
$before = $get('quotations', $approved);
$r = finish(start($updateQ($approved, 'Q26.0555') + ['label' => 'k', 'gate' => 0]));
$check('K', 'Quotation approved tetap immutable', ($r['error'] ?? null) === 'Quotation yang sudah disetujui tidak dapat diubah.' && $get('quotations', $approved) === $before, ['response' => $r]);

DB::unprepared('DROP FUNCTION IF EXISTS cp12e_fail();');
$flat = json_encode($report);
$triggers = (int) DB::selectOne("select count(*) n from pg_trigger where not tgisinternal and tgname = 'cp12e_fail'")->n;
$check('Z', 'Tanpa deadlock (40P01), trigger uji terhapus', ! str_contains($flat, '40P01') && $triggers === 0, ['triggers_left' => $triggers]);

echo json_encode(['database' => PMS_CONCURRENCY_DB, 'restrict_fks' => (int) $fks->r, 'passed' => count(array_filter(array_column($report, 'pass'))).'/'.count($report), 'scenarios' => $report],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
exit(count(array_filter(array_column($report, 'pass'))) === count($report) ? 0 : 1);
