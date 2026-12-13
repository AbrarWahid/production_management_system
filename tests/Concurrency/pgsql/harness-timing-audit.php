<?php

/*
 * Phase 9 · Checkpoint 11A (AUDIT ONLY) — why run.php can report 19/21 under load. run.php starts workers at
 * wall-clock offsets ("hold" at +0 ms, "request" at +300 ms after a fixed 800 ms head start) and its assertions
 * assume the hold worker always takes the lock first. This script (1) measures worker bootstrap latency idle and
 * under CPU contention, (2) replays run.php's exact schedule for the two scenarios that failed in 10E, and
 * (3) deliberately inverts the start order to compare the failure signature. Isolated database only; uses the
 * unchanged worker.php and fixtures.php. Run: php tests/Concurrency/pgsql/harness-timing-audit.php [samples] [hogs-per-core] > out.json
 */

use App\Models\JobSheet;
use App\Models\OutboundPo;
use App\Models\Vendor;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;

require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';

set_exception_handler(static function (Throwable $e) {
    fwrite(STDERR, $e->getMessage().PHP_EOL);
    exit(1);
});

$cpus = (int) trim((string) shell_exec('nproc')) ?: 4;
$samples = (int) ($argv[1] ?? 10);
$hogFactor = (int) ($argv[2] ?? 2); // CPU hogs per core under contention

function contention(int $n): array
{
    $hogs = [];
    for ($i = 0; $i < $n; $i++) {
        $hogs[$i] = new Process([PHP_BINARY, '-r', 'while (true) {}']);
        $hogs[$i]->setTimeout(600);
        $hogs[$i]->start();
    }

    return $hogs;
}

function stopAll(array $procs): void
{
    foreach ($procs as $p) {
        $p->stop(0);
    }
}

/** Wall time from spawn until the worker has booted Laravel and connected to PostgreSQL. */
function bootLatencies(int $n): array
{
    $ms = [];
    for ($i = 0; $i < $n; $i++) {
        $t0 = microtime(true);
        $p = new Process([PHP_BINARY, '-r', 'require "'.__DIR__.'/bootstrap.php"; echo microtime(true);']);
        $p->mustRun();
        $ms[] = (int) round(((float) trim($p->getOutput()) - $t0) * 1000);
    }
    sort($ms);

    return ['ms' => $ms, 'median' => $ms[intdiv(count($ms), 2)], 'max' => max($ms)];
}

/** Same scheduling as run.php::race(). */
function race(string $kind, int $id, array $workers, string $target = 'completed'): array
{
    $base = (int) (microtime(true) * 1000) + 800;
    $procs = [];
    foreach ($workers as [$mode, $offset, $hold, $timeout]) {
        $procs[] = $p = new Process([PHP_BINARY, __DIR__.'/worker.php', $kind, (string) $id, $mode, (string) ($base + $offset), (string) $hold, (string) $timeout, $target, 'pending']);
        $p->setTimeout(60);
        $p->start();
    }

    return array_map(function (Process $p) {
        $p->wait();

        return json_decode(trim($p->getOutput()), true) ?? ['result' => 'raw: '.trim($p->getOutput().$p->getErrorOutput())];
    }, $procs);
}

$receipt = function (array $workers): array {
    [, $inv] = fixture(true);
    $r = race('receipt', $inv, $workers);

    return ['results' => $r, 'run_php_assertion' => DB::table('receipts')->count() === 1 && str_contains($r[1]['result'] ?? '', 'QueryException')];
};
$vendorPo = function (array $workers): array {
    [$js] = fixture(false);
    JobSheet::whereKey($js)->update(['execution_type' => 'outhouse', 'status' => 'in_progress']);
    $po = OutboundPo::create(['job_sheet_id' => $js, 'vendor_id' => Vendor::create(['name' => 'Vendor CC'])->id, 'po_number' => 'VPO-CC-1', 'amount' => 1000000, 'status' => 'pending'])->id;
    $r = race('vendor', $po, $workers);

    return ['results' => $r, 'run_php_assertion' => OutboundPo::find($po)->status === 'completed' && ($r[1]['ms'] ?? 0) >= 900 && str_starts_with($r[1]['result'] ?? '', 'validation')];
};
// run.php schedules: [mode, startOffsetMs, holdMs, lockTimeoutMs]
$schedules = [
    'kuitansi: lock_timeout terkendali' => [$receipt, [['hold', 0, 1500, 0], ['request', 300, 0, 300]]],
    'logistik: request kedua menunggu lock lalu ditolak' => [$vendorPo, [['hold', 0, 1500, 0], ['request', 300, 0, 0]]],
];
$summary = fn (array $runs) => ['passed' => count(array_filter($runs, fn ($x) => $x['run_php_assertion'])), 'of' => count($runs),
    'failed_signatures' => array_values(array_map(fn ($x) => array_map(fn ($w) => ($w['result'] ?? '?').' ('.($w['ms'] ?? '-').'ms)', $x['results']), array_filter($runs, fn ($x) => ! $x['run_php_assertion'])))];

$out = ['cpus' => $cpus, 'hogs_under_contention' => $hogFactor * $cpus, 'samples' => $samples];
$out['boot_idle'] = bootLatencies($samples);
foreach ($schedules as $name => [$fn, $w]) {
    $runs = [];
    for ($i = 0; $i < $samples; $i++) {
        $runs[] = $fn($w);
    }
    $out['replay_idle'][$name] = $summary($runs);
}
$hogs = contention($hogFactor * $cpus);
try {
    $out['boot_contended'] = bootLatencies($samples);
    foreach ($schedules as $name => [$fn, $w]) {
        $runs = [];
        for ($i = 0; $i < $samples; $i++) {
            $runs[] = $fn($w);
        }
        $out['replay_contended'][$name] = $summary($runs);
    }
} finally {
    stopAll($hogs);
}
// Deliberate inversion: the "request" worker starts first, the "hold" worker 600 ms later.
foreach ($schedules as $name => [$fn, $w]) {
    $inverted = [[$w[0][0], 600, $w[0][2], $w[0][3]], [$w[1][0], 0, $w[1][2], $w[1][3]]];
    $out['inverted_order_idle'][$name] = $summary([$fn($inverted)]);
}
fixture(false);
DB::statement('TRUNCATE receipts, invoices, delivery_orders, outbound_pos, job_sheets, purchase_orders, quotations, vendor_quotations, inquiries, vendors, users RESTART IDENTITY CASCADE');
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES).PHP_EOL;
