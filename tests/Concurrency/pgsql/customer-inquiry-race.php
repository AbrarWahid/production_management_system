<?php

// Run against a disposable production_management_test with the 7C/8E/9B FK actions. No DDL.
use App\Http\Controllers\ProfileController;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;

require __DIR__.'/bootstrap.php';

set_exception_handler(static function (Throwable $e) {
    fwrite(STDERR, $e->getMessage().PHP_EOL);
    exit(1);
});

$fks = DB::selectOne("select count(*) n, count(*) filter (where confdeltype = 'r' and convalidated) restricted
    from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace");
if ((int) $fks->n !== 11 || (int) $fks->restricted !== 11) {
    throw new RuntimeException('Required: isolated test database with all 11 validated RESTRICT FKs.');
}

function blockedBy(string $name, int $blocker, Process $worker): object
{
    $deadline = microtime(true) + 12;
    do {
        $row = DB::selectOne("select pid, wait_event, query, pg_blocking_pids(pid)::text blockers from pg_stat_activity
            where datname = current_database() and application_name = ? and wait_event_type = 'Lock'
            and ? = any(pg_blocking_pids(pid))", [$name, $blocker]);
        if ($row) {
            return $row;
        }
        if (! $worker->isRunning()) {
            break;
        }
        usleep(10000);
    } while (microtime(true) < $deadline);
    throw new RuntimeException("$name did not wait for PID $blocker: ".$worker->getOutput().$worker->getErrorOutput());
}

function runPair(string $tag, int $id, array $actions): array
{
    $workers = $waits = $responses = [];
    $gate = random_int(1, 2147483647);
    $blocker = DB::selectOne('select pg_backend_pid() pid, pg_advisory_lock(?)', [$gate])->pid;
    try {
        try {
            foreach ($actions as $i => $action) {
                $label = "$tag-$i";
                $worker = new Process([PHP_BINARY, __DIR__.'/customer-inquiry-worker.php', $action, (string) $id,
                    $label, $i === 0 ? (string) $gate : '0']);
                $workers[] = $worker;
                $worker->start();
                $waits[] = $wait = blockedBy($label, $blocker, $worker);
                $blocker = $wait->pid;
            }
        } finally {
            DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
        }
        foreach ($workers as $worker) {
            if ($worker->wait() !== 0) {
                throw new RuntimeException($worker->getErrorOutput().$worker->getOutput());
            }
            $responses[] = json_decode($worker->getOutput(), true, flags: JSON_THROW_ON_ERROR);
        }
        return ['waits' => $waits, 'responses' => $responses];
    } finally {
        foreach ($workers as $worker) {
            $worker->stop();
        }
    }
}

$report = [];
$cases = ['A' => ['create', 'delete'], 'B' => ['delete', 'create'], 'C' => ['create', 'create']];
foreach ($cases as $case => $actions) {
    $tag = "cp10f-$case-".bin2hex(random_bytes(5));
    $id = User::create(['role' => User::ROLE_CUSTOMER, 'name' => $tag, 'email' => "$tag@example.test",
        'password' => bcrypt('password')])->id;
    try {
        $race = runPair($tag, $id, $actions);
        $numbers = DB::table('inquiries')->where('customer_id', $id)->orderBy('id')->pluck('document_number')->all();
        $exists = User::whereKey($id)->exists();
        $orphans = (int) DB::selectOne('select count(*) n from inquiries i left join users u on u.id = i.customer_id where u.id is null')->n;
        $expectedCount = ['A' => 1, 'B' => 0, 'C' => 2][$case];
        $ok = $race['waits'][0]->wait_event === 'advisory' && preg_match('/from "users".*for update/i', $race['waits'][1]->query)
            && $exists === ($case !== 'B') && count($numbers) === $expectedCount
            && count(array_unique(array_filter($numbers))) === $expectedCount && $orphans === 0;
        foreach ($race['responses'] as $r) {
            $delete = $r['action'] === 'delete';
            $guest = $case === 'B';
            $path = $guest ? ($delete ? '/' : '/login') : ($delete ? '/profile' : '/inquiries');
            $ok = $ok && $r['http'] === 302 && $r['location'] === url($path)
                && $r['status'] === ($delete ? null : ($guest ? 'Akun sudah tidak tersedia.' : 'Inquiry berhasil dibuat.'))
                && $r['account_error'] === ($delete && ! $guest ? ProfileController::DELETE_BLOCKED_MESSAGE : null)
                && $r['authenticated_before_lock'] && $r['guest'] === $guest && $r['session_auth_id'] === ($guest ? null : $id)
                && $r['session_id_changed'] === $guest && $r['csrf_changed'] === $guest && $r['old_session_exists'] !== $guest
                && $r['new_session_saved'] && $r['sqlstate'] === null;
        }
        $report[$case] = $race + ['customer_exists' => $exists, 'inquiry_count' => count($numbers),
            'numbers' => $numbers, 'orphans' => $orphans, 'pass' => (bool) $ok];
    } finally {
        DB::table('inquiries')->where('customer_id', $id)->delete();
        DB::table('users')->where('id', $id)->delete();
    }
}
echo json_encode(['database' => PMS_CONCURRENCY_DB, 'restrict_fks' => $fks->restricted, 'scenarios' => $report],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
exit(count(array_filter(array_column($report, 'pass'))) === count($cases) ? 0 : 1);
