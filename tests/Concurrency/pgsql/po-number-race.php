<?php

/*
 * Phase 9 · Checkpoint 11D — E1: two customer approvals with the same PO number (deterministic, real HTTP requests,
 * separate processes/connections via residual-audit-worker.php), distinct numbers, and injected database failures
 * after the PO document was stored. E7: vendor PO amounts against the real numeric(15,2) column. Requires an EMPTY
 * isolated `production_management_test` whose 11 FKs are RESTRICT (development mirror: 7C + 8E + 9B). Lock waits are
 * the blocker edges in pg_stat_activity / pg_blocking_pids, never elapsed time. Temporary triggers are dropped in
 * `finally`; uploads go to a throwaway directory; rows are truncated at the end.
 *
 * Run: php tests/Concurrency/pgsql/po-number-race.php <empty-scratch-dir> > evidence.json
 */

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;

require __DIR__.'/bootstrap.php';

set_exception_handler(static function (Throwable $e) {
    fwrite(STDERR, $e->getMessage().PHP_EOL);
    exit(1);
});

$scratch = rtrim($argv[1] ?? '', '/');
if ($scratch === '' || ! is_dir($scratch) || (new FilesystemIterator($scratch))->valid()) {
    throw new RuntimeException('Pass an existing, empty scratch directory for uploads.');
}
$tables = ['receipts', 'invoices', 'delivery_orders', 'outbound_pos', 'job_sheets', 'purchase_orders', 'quotations', 'vendor_quotations', 'inquiries', 'vendors', 'users'];
$fks = DB::selectOne("select count(*) n, count(*) filter (where confdeltype = 'r' and convalidated) r from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace");
if ((int) $fks->n !== 11 || (int) $fks->r !== 11 || array_sum(array_map(fn ($t) => DB::table($t)->count(), $tables)) !== 0) {
    throw new RuntimeException('Required: empty isolated database with 11 validated RESTRICT FKs.');
}
register_shutdown_function(function () use ($tables) {
    DB::unprepared('DROP TRIGGER IF EXISTS cp11d_fail ON purchase_orders; DROP FUNCTION IF EXISTS cp11d_fail();');
    DB::statement('TRUNCATE '.implode(', ', $tables).' RESTART IDENTITY CASCADE'); // verified empty above
});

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

/** First request pauses after `pause_after`; the second waits on it ('blocked') or completes ('finished'). */
function gated(string $tag, string $disk, array $first, array $second, string $mode): array
{
    $gate = random_int(1, 2147483647);
    $leader = (int) DB::selectOne('select pg_backend_pid() pid, pg_advisory_lock(?) l', [$gate])->pid;
    try {
        $w1 = start($first + ['label' => "$tag-1", 'gate' => $gate, 'disk_root' => $disk]);
        $paused = until(fn () => $w1->isRunning() ? edge("$tag-1", $leader) : 'exited', "$tag-1 paused");
        if ($paused === 'exited') {
            return ['first_paused' => null, 'note' => "$tag-1 finished without executing the pause query", 'second' => null,
                'responses' => [finish($w1), finish(start($second + ['label' => "$tag-2", 'gate' => 0, 'disk_root' => $disk]))]];
        }
        $w2 = start($second + ['label' => "$tag-2", 'gate' => 0, 'disk_root' => $disk]);
        $secondEdge = $mode === 'blocked'
            ? until(fn () => edge("$tag-2", (int) $paused->pid), "$tag-2 blocked by $tag-1")
            : until(fn () => ! $w2->isRunning() && edge("$tag-1", $leader) ? 'finished while the first request was still paused' : null, "$tag-2 finished");
    } finally {
        DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
    }

    return ['first_paused' => $paused, 'second' => $secondEdge, 'responses' => [finish($w1), finish($w2)]];
}

$pdf = "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";
$customer = User::create(['name' => 'Customer 11D', 'email' => 'c.11d@example.test', 'password' => bcrypt('x'), 'role' => User::ROLE_CUSTOMER])->id;
$logistik = User::create(['name' => 'Logistik 11D', 'email' => 'l.11d@example.test', 'password' => bcrypt('x'), 'role' => User::ROLE_STAFF_LOGISTIK])->id;
$row = fn (string $t, array $v) => DB::table($t)->insertGetId($v + ['created_at' => now(), 'updated_at' => now()]);
$quotation = function (string $tag, string $status = 'pending_customer_approval') use ($row, $customer) {
    $inq = $row('inquiries', ['customer_id' => $customer, 'document_number' => "RFQ-11D-$tag", 'request_type' => 'Produksi Rekayasa', 'description' => 'uji', 'details' => '[]', 'feasibility_status' => 'feasible_outhouse']);

    return $row('quotations', ['inquiry_id' => $inq, 'quotation_number' => "Q-11D-$tag", 'products' => '[]', 'total_amount' => 1000000, 'status' => $status]);
};
$approve = fn (int $q, string $number, string $file) => ['user' => $customer, 'method' => 'POST', 'uri' => "/quotations/$q/status", 'referer' => "/quotations/$q",
    'data' => ['status' => 'approved', 'po_number' => $number], 'files' => ['document' => ['name' => $file, 'mime' => 'application/pdf', 'content' => $pdf]]];
$historical = function (string $disk) use ($pdf, $row, $quotation) {
    @mkdir("$disk/po-documents", 0700, true);
    file_put_contents("$disk/po-documents/historis.pdf", $pdf);
    $row('purchase_orders', ['quotation_id' => $quotation(basename($disk).'-H', 'approved'), 'po_number' => 'PO/HIST/'.basename($disk), 'document_path' => 'po-documents/historis.pdf', 'issued_date' => '2026-12-13']);
};
$files = function (string $disk) {
    $f = array_map(fn ($p) => 'po-documents/'.basename($p), glob("$disk/po-documents/*") ?: []);
    sort($f);

    return $f;
};
$state = fn (array $qs, string $disk) => ['quotations' => DB::table('quotations')->whereIn('id', $qs)->orderBy('id')->pluck('status')->all(),
    'purchase_orders' => DB::table('purchase_orders')->whereIn('quotation_id', $qs)->orderBy('quotation_id')->get(['quotation_id', 'po_number', 'document_path'])->map(fn ($r) => (array) $r)->all(),
    'files_on_disk' => $files($disk), 'unreferenced_files' => array_values(array_diff($files($disk), DB::table('purchase_orders')->whereNotNull('document_path')->pluck('document_path')->all()))];
$approved = fn (array $r) => ($r['http'] ?? null) === 302 && parse_url((string) ($r['location'] ?? ''), PHP_URL_PATH) === '/purchase-orders' && str_starts_with((string) ($r['status'] ?? ''), 'Penawaran disetujui!');
$conflict = fn (array $r, int $q) => ($r['http'] ?? null) === 302 && parse_url((string) ($r['location'] ?? ''), PHP_URL_PATH) === "/quotations/$q"
    && ($r['errors']['po_number'][0] ?? null) === 'The po number has already been taken.' && ($r['sqlstate'] ?? null) === null; // the 23505 is handled, not reported
$report = [];
$check = function (string $id, string $claim, bool $pass, array $evidence) use (&$report) {
    $report[$id] = ['claim' => $claim, 'pass' => $pass] + $evidence;
};

// A — same PO number on two different quotations: the second insert waits on the first's uncommitted unique entry.
$disk = "$scratch/a";
$historical($disk);
[$q1, $q2] = [$quotation('A1'), $quotation('A2')];
$x = gated('a', $disk, $approve($q1, 'PO/SAMA/001', 'po-a1.pdf') + ['pause_after' => '/^insert into "purchase_orders"/'], $approve($q2, 'PO/SAMA/001', 'po-a2.pdf'), 'blocked');
[$r1, $r2] = $x['responses'];
$s = $state([$q1, $q2], $disk);
$check('A', 'Dua approval, nomor PO sama: satu berhasil, yang lain mendapat error validasi po_number (bukan 500); tepat satu PO; Quotation kedua tetap pending; file request gagal dihapus',
    $approved($r1) && $conflict($r2, $q2) && is_object($x['second']) && str_starts_with($x['second']->query, 'insert into "purchase_orders"')
    && $s['quotations'] === ['approved', 'pending_customer_approval'] && count($s['purchase_orders']) === 1 && $s['unreferenced_files'] === [] && count($s['files_on_disk']) === 2,
    $x + ['state' => $s]);

// B — distinct PO numbers at the same time: both succeed (normal behaviour unchanged).
$disk = "$scratch/b";
[$q1, $q2] = [$quotation('B1'), $quotation('B2')];
$x = gated('b', $disk, $approve($q1, 'PO/B/001', 'po-b1.pdf') + ['pause_after' => '/^insert into "purchase_orders"/'], $approve($q2, 'PO/B/002', 'po-b2.pdf'), 'finished');
[$r1, $r2] = $x['responses'];
$s = $state([$q1, $q2], $disk);
$check('B', 'Dua approval, nomor berbeda: keduanya berhasil, dua PO, dua file dirujuk', $approved($r1) && $approved($r2) && $s['quotations'] === ['approved', 'approved']
    && count($s['purchase_orders']) === 2 && $s['unreferenced_files'] === [] && count($s['files_on_disk']) === 2, $x + ['state' => $s]);

// C — injected failures on the PO insert after the document was stored: the original error surfaces, nothing partial, only the new file goes.
$failures = [
    'C1' => ["'cp11d injected failure' USING ERRCODE = '23514'", '23514', null],
    'C2' => ["'duplicate key value violates unique constraint \"cp11d_other_unique\"' USING ERRCODE = '23505'", '23505', 'cp11d_other_unique'],
];
foreach ($failures as $id => [$raise, $sqlstate, $constraint]) {
    $disk = "$scratch/".strtolower($id);
    $historical($disk);
    $q = $quotation($id);
    $before = $state([$q], $disk);
    DB::unprepared("CREATE OR REPLACE FUNCTION cp11d_fail() RETURNS trigger AS \$\$ BEGIN RAISE EXCEPTION $raise; END \$\$ LANGUAGE plpgsql;
        CREATE TRIGGER cp11d_fail BEFORE INSERT ON purchase_orders FOR EACH ROW WHEN (NEW.quotation_id = $q) EXECUTE FUNCTION cp11d_fail();");
    try {
        $r = finish(start($approve($q, "PO/$id/001", "po-$id.pdf") + ['label' => strtolower($id), 'gate' => 0, 'disk_root' => $disk]));
    } finally {
        DB::unprepared('DROP TRIGGER IF EXISTS cp11d_fail ON purchase_orders;');
    }
    $s = $state([$q], $disk);
    $check($id, $id === 'C1' ? 'Kegagalan lain saat insert PO setelah file tersimpan: 500 dengan SQLSTATE asli; rollback; file baru dihapus; file historis tetap'
        : '23505 dari constraint lain tidak dipetakan menjadi error po_number: 500 dengan SQLSTATE asli; rollback; file baru dihapus',
        ($r['http'] ?? null) === 500 && ($r['sqlstate'] ?? null) === $sqlstate && ($r['constraint'] ?? null) === $constraint && $s === $before && $s['files_on_disk'] === ['po-documents/historis.pdf'],
        ['response' => $r, 'state' => $s]);
}
DB::unprepared('DROP FUNCTION IF EXISTS cp11d_fail();');

// E7 — vendor PO amounts against the real numeric(15,2) column (create + update).
$vendor = $row('vendors', ['name' => 'Vendor 11D']);
$jobSheet = fn (string $tag) => $row('job_sheets', ['po_id' => $row('purchase_orders', ['quotation_id' => $quotation("E7-$tag", 'approved'), 'po_number' => "PO/E7/$tag", 'issued_date' => '2026-12-13']),
    'job_sheet_number' => "JS-11D-$tag", 'execution_type' => 'outhouse', 'status' => 'pending', 'delivery_date' => '2026-12-13']);
$send = fn (string $label, string $method, string $uri, array $data) => finish(start(['label' => $label, 'user' => $logistik, 'method' => $method, 'uri' => $uri, 'referer' => '/logistik/outbound-pos',
    'data' => $data, 'gate' => 0, 'disk_root' => "$scratch/e7"]));
$amountError = fn (array $r) => ($r['http'] ?? null) === 302 && ($r['errors']['amount'][0] ?? null) === 'The amount field must not be greater than 9999999999999.99.' && ($r['sqlstate'] ?? null) === null;
$results = [];
$js = $jobSheet('MAX');
$results['create 9999999999999.99'] = $send('e7-max', 'POST', "/logistik/outbound-pos/$js", ['vendor_id' => $vendor, 'po_number' => 'VPO-11D-MAX', 'amount' => '9999999999999.99']);
$stored = DB::table('outbound_pos')->where('job_sheet_id', $js)->value('amount');
$over = [];
foreach (['10000000000000', '9999999999999.995', '1e14'] as $n => $amount) {
    $j = $jobSheet("OVER$n");
    $over[$amount] = ['response' => $results["create $amount"] = $send("e7-over$n", 'POST', "/logistik/outbound-pos/$j", ['vendor_id' => $vendor, 'po_number' => "VPO-11D-OVER$n", 'amount' => $amount]),
        'rows' => DB::table('outbound_pos')->where('job_sheet_id', $j)->count(), 'job_sheet_status' => DB::table('job_sheets')->where('id', $j)->value('status')];
}
$po = DB::table('outbound_pos')->where('job_sheet_id', $js)->value('id');
$results['update 10000000000000.00'] = $send('e7-upd-over', 'PATCH', "/logistik/outbound-pos/$po", ['po_number' => 'VPO-11D-MAX', 'amount' => '10000000000000.00']);
$afterUpdate = DB::table('outbound_pos')->where('id', $po)->value('amount');
$results['update 1234.50'] = $send('e7-upd-ok', 'PATCH', "/logistik/outbound-pos/$po", ['po_number' => 'VPO-11D-MAX', 'amount' => '1234.50']);
$check('E7', 'PO Vendor: batas 9.999.999.999.999,99 tersimpan persis; di atasnya (create & update) ditolak validasi sebelum write, tanpa 22003/500 dan tanpa data parsial',
    ($results['create 9999999999999.99']['http'] ?? null) === 302 && ($results['create 9999999999999.99']['errors'] ?? null) === null && $stored === '9999999999999.99'
    && collect($over)->every(fn ($o) => $amountError($o['response']) && $o['rows'] === 0 && $o['job_sheet_status'] === 'pending')
    && $amountError($results['update 10000000000000.00']) && $afterUpdate === '9999999999999.99' && DB::table('outbound_pos')->where('id', $po)->value('amount') === '1234.50',
    ['responses' => $results, 'stored_max' => $stored, 'over' => array_map(fn ($o) => ['rows' => $o['rows'], 'job_sheet_status' => $o['job_sheet_status']], $over), 'after_rejected_update' => $afterUpdate]);

$flat = json_encode($report);
$triggers = (int) DB::selectOne("select count(*) n from pg_trigger where not tgisinternal and tgname = 'cp11d_fail'")->n;
$check('Z', 'Tanpa deadlock (40P01), tanpa 22003, trigger uji terhapus', ! str_contains($flat, '40P01') && ! str_contains($flat, '"22003"') && $triggers === 0, ['triggers_left' => $triggers]);

echo json_encode(['database' => PMS_CONCURRENCY_DB, 'restrict_fks' => (int) $fks->r, 'passed' => count(array_filter(array_column($report, 'pass'))).'/'.count($report), 'scenarios' => $report],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
exit(count(array_filter(array_column($report, 'pass'))) === count($report) ? 0 : 1);
