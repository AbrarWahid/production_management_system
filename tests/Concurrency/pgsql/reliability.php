<?php

/*
 * Phase 9 · Checkpoint 12H (test-only) — repeats one PostgreSQL concurrency harness and classifies every run:
 *   PASS         exit 0 and the harness reported all checks passed;
 *   APPLICATION  the harness ran with complete evidence but a business assertion failed;
 *   HARNESS      worker crash / missing evidence / bounded wait exceeded / run timeout (= INCONCLUSIVE, never PASS);
 *   ENVIRONMENT  database unreachable, refused target, precondition not met.
 * After every run it checks for leftover worker processes and leftover sessions in the isolated database.
 * Only the isolated `production_management_test` is touched (bootstrap.php guard).
 *
 *   php tests/Concurrency/pgsql/reliability.php <harness.php> <runs> [--scratch] > summary.json
 */

use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;

require __DIR__.'/bootstrap.php';

[$harness, $runs] = [$argv[1] ?? null, (int) ($argv[2] ?? 0)];
$scratch = in_array('--scratch', $argv, true);
if (! $harness || ! is_file(__DIR__.'/'.$harness) || $runs < 1) {
    fwrite(STDERR, "usage: reliability.php <harness.php> <runs> [--scratch]\n");
    exit(64);
}

function classify(?int $exit, string $out, string $err, bool $timedOut): array
{
    $all = $out."\n".$err;
    if ($timedOut) {
        return ['HARNESS', 'run exceeded its bound'];
    }
    if (preg_match('/Menolak berjalan|ENVIRONMENT:|could not connect|Connection refused|SQLSTATE\[08006\]|connection to server|database ".*" does not exist|Required: empty isolated database/', $all, $m)) {
        return ['ENVIRONMENT', $m[0]];
    }
    $json = json_decode($out, true);
    $passed = is_array($json) && isset($json['passed']) ? $json['passed'] : (preg_match('/(\d+)\/(\d+) (skenario|pemeriksaan) lulus/', $out, $mm) ? "$mm[1]/$mm[2]" : null);
    [$ok, $total] = $passed ? array_map('intval', explode('/', $passed)) : [null, null];
    if ($exit === 0 && $ok !== null && $ok === $total) {
        return ['PASS', $passed];
    }
    if (str_contains($all, 'HARNESS') || str_contains($all, 'Timed out waiting') || $exit === 3 || $passed === null) {
        return ['HARNESS', trim(substr($err ?: $out, -300))];
    }

    return ['APPLICATION', $passed.' '.implode('; ', is_array($json) ? array_keys(array_filter($json['scenarios'] ?? [], fn ($s) => ! ($s['pass'] ?? false))) : [])];
}

$results = [];
for ($i = 1; $i <= $runs; $i++) {
    $args = [PHP_BINARY, __DIR__.'/'.$harness];
    $dir = null;
    if ($scratch) {
        $dir = sys_get_temp_dir().'/pms-rel-'.bin2hex(random_bytes(4));
        mkdir($dir, 0700);
        $args[] = $dir;
    }
    $p = new Process($args, null, ['PMS_EVIDENCE_OUT' => sys_get_temp_dir().'/pms-rel-evidence-'.getmypid().'.json']);
    $p->setTimeout(600);
    $t0 = microtime(true);
    $timedOut = false;
    try {
        $p->run();
    } catch (Symfony\Component\Process\Exception\ProcessTimedOutException) {
        $timedOut = true;
    }
    [$class, $detail] = classify($p->getExitCode(), $p->getOutput(), $p->getErrorOutput(), $timedOut);
    usleep(500000); // let workers of a cancelled run exit before counting leftovers (diagnostic only, not concurrency evidence)
    $leftWorkers = (int) trim((string) shell_exec("pgrep -fc 'pgsql/(residual-audit-worker|worker|create-worker|customer-inquiry-worker|delete-worker|do-worker|feasibility-worker|po-worker|guard-worker)\\.php' 2>/dev/null"));
    $leftSessions = (int) DB::selectOne('select count(*) n from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()')->n;
    if ($dir) {
        shell_exec('rm -rf '.escapeshellarg($dir)); // throwaway upload directory created by this runner
    }
    $results[] = ['run' => $i, 'class' => $class, 'detail' => $detail, 'seconds' => round(microtime(true) - $t0, 1), 'leftover_workers' => $leftWorkers, 'leftover_sessions' => $leftSessions];
}
$count = fn (string $c) => count(array_filter($results, fn ($r) => $r['class'] === $c));
echo json_encode(['harness' => $harness, 'runs' => $runs, 'pass' => $count('PASS'), 'application' => $count('APPLICATION'), 'harness_failures' => $count('HARNESS'),
    'environment' => $count('ENVIRONMENT'), 'leftover_workers_max' => max(array_column($results, 'leftover_workers')), 'leftover_sessions_max' => max(array_column($results, 'leftover_sessions')),
    'results' => $results], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES).PHP_EOL;
exit($count('PASS') === $runs ? 0 : 1);
