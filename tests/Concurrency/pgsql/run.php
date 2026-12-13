<?php

/*
 * PostgreSQL concurrency harness (Phase 9 · Checkpoint 2D). Two or more independent PHP processes
 * (= independent connections) race on the same Job Sheet / Invoice.
 *
 * Setup (once): see docs/redesign/phase-9-checkpoint-2d-financial-constraints.md
 * Run:          php tests/Concurrency/pgsql/run.php
 * Only ever touches the isolated `production_management_test` database (guarded in bootstrap.php).
 */

use App\Models\DeliveryOrder;
use App\Models\Inquiry;
use App\Models\Invoice;
use App\Models\JobSheet;
use App\Models\OutboundPo;
use App\Models\Vendor;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;

require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';

/** @param array<int, array{0:string,1:int,2:int,3:int}> $workers [mode, startOffsetMs, holdMs, lockTimeoutMs] */
function race(string $kind, int $id, array $workers, string $target = 'in_progress', string $from = 'pending'): array
{
    $base = (int) (microtime(true) * 1000) + 800;
    $procs = [];
    foreach ($workers as [$mode, $offset, $hold, $timeout]) {
        $cmd = [PHP_BINARY, __DIR__.'/worker.php', $kind, (string) $id, $mode, (string) ($base + $offset), (string) $hold, (string) $timeout, $target, $from];
        $procs[] = [$p = proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes), $pipes];
    }
    $out = [];
    foreach ($procs as [$p, $pipes]) {
        $line = trim(stream_get_contents($pipes[1])).trim(stream_get_contents($pipes[2]));
        proc_close($p);
        $out[] = json_decode($line, true) ?? ['raw' => $line];
    }

    return $out;
}


// ── CP12H: deterministic held-lock races (no wall-clock offsets, no hold sleeps) ──────────────────────────────
// The first worker locks the parent row and then blocks on an advisory gate held here; the second worker starts only
// after pg_stat_activity/pg_blocking_pids show the first holding the row and waiting on the gate, and its own wait on
// the first worker is observed before the gate is released. Missing evidence is a HARNESS failure, never a PASS.

function edge(string $label, int $blocker): ?object
{
    return DB::selectOne("select pid, wait_event, query from pg_stat_activity where datname = current_database()
        and application_name = ? and wait_event_type = 'Lock' and ? = any(pg_blocking_pids(pid))", [$label, $blocker]);
}

function until(callable $probe, string $what, float $seconds = 20): mixed
{
    $deadline = microtime(true) + $seconds;
    do {
        if ($hit = $probe()) {
            return $hit;
        }
        usleep(10000); // polling interval only; decisions are observed lock edges or process exits
    } while (microtime(true) < $deadline);
    throw new RuntimeException("HARNESS: timed out waiting for $what");
}

function output(Process $p): array
{
    $line = trim($p->getOutput()).trim($p->getErrorOutput());

    return json_decode($line, true) ?? ['raw' => $line === '' ? '(no output, exit '.$p->getExitCode().')' : substr($line, 0, 300)];
}

/** @return array{results: array, evidence: array, harness_error: ?string} */
function heldRace(string $kind, int $id, string $mode, int $secondLockTimeout = 0, string $target = 'in_progress', string $from = 'pending'): array
{
    $gate = random_int(1, 2147483647);
    $tag = "$kind-$gate";
    $leader = (int) DB::selectOne('select pg_backend_pid() pid, pg_advisory_lock(?) l', [$gate])->pid;
    $worker = fn (string $m, int $timeout) => [PHP_BINARY, __DIR__.'/worker.php', $kind, (string) $id, $m, '0', '0', (string) $timeout, $target, $from];
    $w1 = new Process($worker($mode, 0), null, ['PMS_GATE' => (string) $gate, 'PMS_LABEL' => "$tag-1", 'PMS_HARNESS_FAULT' => (string) getenv('PMS_HARNESS_FAULT_FIRST')]);
    $w2 = new Process($worker('request', $secondLockTimeout), null, ['PMS_LABEL' => "$tag-2", 'PMS_HARNESS_FAULT' => (string) getenv('PMS_HARNESS_FAULT_SECOND')]);
    $w1->setTimeout(90);
    $w2->setTimeout(90);
    $evidence = [];
    $error = null;
    try {
        $w1->start();
        $held = until(fn () => $w1->isRunning() ? edge("$tag-1", $leader) : 'exited', 'worker 1 to hold the row and wait on the gate');
        if ($held === 'exited') {
            throw new RuntimeException('HARNESS: worker 1 exited before holding the row lock');
        }
        $evidence['first_holding'] = true;
        $w2->start();
        if ($secondLockTimeout > 0) {
            until(fn () => ! $w2->isRunning(), 'worker 2 to stop on its lock_timeout');
            $evidence['first_still_holding_when_second_ended'] = edge("$tag-1", $leader) !== null;
        } else {
            $wait = until(fn () => edge("$tag-2", (int) $held->pid) ?? (! $w2->isRunning() ? 'exited' : null), 'worker 2 to wait on worker 1');
            if ($wait === 'exited') {
                throw new RuntimeException('HARNESS: worker 2 finished without waiting on worker 1');
            }
            $evidence['second_waited'] = true;
            $evidence['wait'] = $wait->query;
        }
    } catch (RuntimeException $e) {
        $error = $e->getMessage();
    } finally {
        DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
    }
    foreach ([$w1, $w2] as $p) {
        if ($p->isStarted()) {
            $error ? $p->stop(2) : $p->wait();
        }
    }
    $results = [$w1->isStarted() ? output($w1) : ['raw' => 'not started'], $w2->isStarted() ? output($w2) : ['raw' => 'not started']];
    foreach ($results as $i => $r) {
        if (! $error && isset($r['raw'])) {
            $error = 'HARNESS: worker '.($i + 1).' produced no result: '.$r['raw'];
        }
    }

    return ['results' => $results, 'evidence' => $evidence, 'harness_error' => $error];
}

$report = [];
$check = function (string $name, array $results, bool $ok) use (&$report) {
    $raw = count(array_filter($results, fn ($r) => isset($r['raw'])));
    $report[] = ['scenario' => $name, 'pass' => $ok && $raw === 0, 'class' => $ok && $raw === 0 ? null : ($raw ? 'harness' : 'application'), 'results' => $results];
};
/** Held-lock scenario: a harness failure (missing evidence, crash, timeout) is reported as such and never passes. */
$checkHeld = function (string $name, array $x, callable $assert) use (&$report) {
    if ($x['harness_error']) {
        $report[] = ['scenario' => $name, 'pass' => false, 'class' => 'harness', 'reason' => $x['harness_error'], 'results' => $x['results'], 'evidence' => $x['evidence']];

        return;
    }
    $ok = (bool) $assert($x['results'], $x['evidence']);
    $report[] = ['scenario' => $name, 'pass' => $ok, 'class' => $ok ? null : 'application', 'results' => $x['results'], 'evidence' => $x['evidence']];
};
$count = fn (string $table) => DB::table($table)->count();
$has = fn (array $rs, string $needle) => count(array_filter($rs, fn ($r) => str_starts_with($r['result'] ?? '', $needle)));

// ── Invoices ──
[$js] = fixture(false);
$r = race('invoice', $js, [['request', 0, 0, 0], ['request', 0, 0, 0]]);
$check('invoice: dua request bersamaan', $r, $count('invoices') === 1 && $has($r, 'created') === 1 && $has($r, 'rejected') === 1);

[$js] = fixture(false);
$checkHeld('invoice: request kedua menunggu lock lalu ditolak', heldRace('invoice', $js, 'hold'), fn ($r, $e) => $count('invoices') === 1 && ($r[1]['result'] ?? '') !== 'created' && ($e['second_waited'] ?? false));

[$js] = fixture(false);
$checkHeld('invoice: transaksi pertama rollback sebelum commit, kedua berhasil', heldRace('invoice', $js, 'abort'), fn ($r, $e) => $count('invoices') === 1 && ($r[1]['result'] ?? '') === 'created' && ($e['second_waited'] ?? false));

[$js] = fixture(false);
$checkHeld('invoice: lock_timeout menghasilkan kegagalan terkendali tanpa tulis', heldRace('invoice', $js, 'hold', 300), fn ($r, $e) => $count('invoices') === 1 && str_contains($r[1]['result'] ?? '', 'QueryException') && ($e['first_still_holding_when_second_ended'] ?? false));

$r = race('invoice', $js, [['request', 0, 0, 0]]);
$check('invoice: retry setelah sukses ditolak', $r, $count('invoices') === 1 && $has($r, 'rejected') === 1);

// ── Receipts ──
[, $inv] = fixture(true);
$r = race('receipt', $inv, [['request', 0, 0, 0], ['request', 0, 0, 0]]);
$check('kuitansi: dua request bersamaan', $r, $count('receipts') === 1 && Invoice::find($inv)->status === 'paid' && $has($r, 'created') === 1);

[, $inv] = fixture(true);
$checkHeld('kuitansi: request kedua menunggu lock lalu ditolak', heldRace('receipt', $inv, 'hold'), fn ($r, $e) => $count('receipts') === 1 && ($r[1]['result'] ?? '') !== 'created' && ($e['second_waited'] ?? false));

[, $inv] = fixture(true);
$checkHeld('kuitansi: rollback pertama, kedua berhasil', heldRace('receipt', $inv, 'abort'), fn ($r, $e) => $count('receipts') === 1 && ($r[1]['result'] ?? '') === 'created' && ($e['second_waited'] ?? false));

[, $inv] = fixture(true);
$checkHeld('kuitansi: lock_timeout terkendali', heldRace('receipt', $inv, 'hold', 300), fn ($r, $e) => $count('receipts') === 1 && str_contains($r[1]['result'] ?? '', 'QueryException') && ($e['first_still_holding_when_second_ended'] ?? false));

$r = race('receipt', $inv, [['request', 0, 0, 0]]);
$check('kuitansi: retry setelah sukses ditolak', $r, $count('receipts') === 1 && $has($r, 'rejected') === 1);

// ── PPC status (R3, Kanban payload status=in_progress, from=pending) ──
$ppcFixture = function (): int {
    [$js] = fixture(false);
    JobSheet::whereKey($js)->update(['status' => 'pending']);

    return $js;
};
$status = fn (int $js) => JobSheet::find($js)->status;

$js = $ppcFixture();
$r = race('ppc', $js, [['request', 0, 0, 0], ['request', 0, 0, 0]]);
$check('ppc: dua klik "Mulai Produksi" bersamaan', $r, $status($js) === 'in_progress' && $has($r, 'created') === 1 && $has($r, 'validation') === 1);

$js = $ppcFixture();
$checkHeld('ppc: request kedua menunggu lock lalu ditolak sebagai kedaluwarsa', heldRace('ppc', $js, 'hold'), fn ($r, $e) => $status($js) === 'in_progress' && str_starts_with($r[1]['result'] ?? '', 'validation') && ($e['second_waited'] ?? false));

$js = $ppcFixture();
$checkHeld('ppc: transaksi pertama rollback, kedua berhasil', heldRace('ppc', $js, 'abort'), fn ($r, $e) => $status($js) === 'in_progress' && ($r[1]['result'] ?? '') === 'created' && ($e['second_waited'] ?? false));

// ── PPC final matrix (Checkpoint 3B) ──
$js = $ppcFixture();
JobSheet::whereKey($js)->update(['status' => 'in_progress']);
$r = race('ppc', $js, [['request', 0, 0, 0], ['request', 0, 0, 0]], 'completed', 'in_progress');
$check('ppc: dua "Tandai Selesai" bersamaan', $r, $status($js) === 'completed' && $has($r, 'created') === 1 && $has($r, 'validation') === 1);

$r = race('ppc', $js, [['request', 0, 0, 0]], 'in_progress', 'completed');
$check('ppc: membuka kembali completed ditolak', $r, $status($js) === 'completed' && $has($r, 'validation') === 1);

$r = race('ppc', $js, [['request', 0, 0, 0]], 'in_progress', 'in_progress');
$check('ppc: token from palsu pada completed ditolak', $r, $status($js) === 'completed' && $has($r, 'validation') === 1);

// ── Logistik vendor PO (Checkpoint 3B) ──
$vendorFixture = function (): int {
    [$js] = fixture(false);
    JobSheet::whereKey($js)->update(['execution_type' => 'outhouse', 'status' => 'in_progress']);
    $vendor = Vendor::create(['name' => 'Vendor CC']);

    return OutboundPo::create(['job_sheet_id' => $js, 'vendor_id' => $vendor->id, 'po_number' => 'VPO-CC-1', 'amount' => 1000000, 'status' => 'pending'])->id;
};
$pair = fn (int $po) => [OutboundPo::find($po)->status, JobSheet::find(OutboundPo::find($po)->job_sheet_id)->status];

$po = $vendorFixture();
$r = race('vendor', $po, [['request', 0, 0, 0], ['request', 0, 0, 0]], 'completed');
$check('logistik: dua penyelesaian PO vendor bersamaan', $r, $pair($po) === ['completed', 'completed'] && $has($r, 'created') === 1 && $has($r, 'validation') === 1);

$r = race('vendor', $po, [['request', 0, 0, 0]], 'completed');
$check('logistik: penyelesaian berulang ditolak', $r, $pair($po) === ['completed', 'completed'] && $has($r, 'validation') === 1);

$r = race('vendor', $po, [['request', 0, 0, 0]], 'pending');
$check('logistik: completed → pending ditolak', $r, $pair($po) === ['completed', 'completed'] && $has($r, 'validation') === 1);

$po = $vendorFixture();
$checkHeld('logistik: request kedua menunggu lock lalu ditolak', heldRace('vendor', $po, 'hold', 0, 'completed'), fn ($r, $e) => $pair($po) === ['completed', 'completed'] && ($e['second_waited'] ?? false) && str_starts_with($r[1]['result'] ?? '', 'validation'));

$po = $vendorFixture();
$checkHeld('logistik: rollback pertama, kedua berhasil', heldRace('vendor', $po, 'abort', 0, 'completed'), fn ($r, $e) => $pair($po) === ['completed', 'completed'] && ($r[1]['result'] ?? '') === 'created' && ($e['second_waited'] ?? false));

$passed = count(array_filter($report, fn ($x) => $x['pass']));
$harnessFailures = count(array_filter($report, fn ($x) => ($x['class'] ?? null) === 'harness'));
// CP12H: PMS_EVIDENCE_OUT lets repeated runs write elsewhere instead of overwriting the committed evidence.
file_put_contents(getenv('PMS_EVIDENCE_OUT') ?: __DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-concurrency.json', json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
foreach ($report as $x) {
    echo ($x['pass'] ? 'PASS ' : (($x['class'] ?? '') === 'harness' ? 'HARNESS ' : 'FAIL ')).$x['scenario'].'  '.json_encode(array_map(fn ($r) => ($r['result'] ?? $r['raw'] ?? '?').' ('.($r['ms'] ?? '-').'ms)', $x['results']), JSON_UNESCAPED_UNICODE).PHP_EOL;
}
echo "{$passed}/".count($report)." skenario lulus".($harnessFailures ? " ({$harnessFailures} HARNESS/INCONCLUSIVE)" : '')."\n";
exit($passed === count($report) ? 0 : ($harnessFailures ? 3 : 1));
