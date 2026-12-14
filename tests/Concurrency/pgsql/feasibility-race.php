<?php

// Requires production_management_test with the 7C/8E/9B FK actions already active.
// No schema changes. Each race uses two actual HTTP kernels on separate connections.
use App\Http\Controllers\DpbInquiryController;
use App\Models\Inquiry;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;

require __DIR__.'/bootstrap.php';

$fks = DB::selectOne("select count(*) n, count(*) filter (where confdeltype = 'r' and convalidated) restricted
    from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace");
if ((int) $fks->n !== 11 || (int) $fks->restricted !== 11) {
    throw new RuntimeException('Required: isolated test database with all 11 validated RESTRICT FKs.');
}

function waitForBlocker(string $label, int $blocker): object
{
    $deadline = microtime(true) + 10;
    do {
        $row = DB::selectOne("select pid, wait_event, query from pg_stat_activity
            where datname = current_database() and application_name = ? and wait_event_type = 'Lock'
            and ? = any(pg_blocking_pids(pid))", [$label, $blocker]);
        if ($row) {
            return $row;
        }
        usleep(10000); // Poll the actual blocker edge; elapsed time is never a passing condition.
    } while (microtime(true) < $deadline);
    throw new RuntimeException("Worker $label did not block on PID $blocker");
}

function race(string $label, int $id, int $staff, array $actions, array $names): array
{
    $gate = random_int(1, 2147483647);
    $leader = DB::selectOne('select pg_backend_pid() pid, pg_advisory_lock(?)', [$gate])->pid;
    $workers = [];
    try {
        try {
            foreach ($actions as $i => $action) {
                $appName = "$label-$i";
                $worker = new Process([PHP_BINARY, __DIR__.'/feasibility-worker.php', $appName, $action,
                    (string) $id, (string) $staff, $names[$i], $i === 0 ? (string) $gate : '0']);
                $worker->start();
                $workers[] = $worker;
                if ($i === 0) {
                    $first = waitForBlocker($appName, $leader);
                } else {
                    $second = waitForBlocker($appName, $first->pid);
                }
            }
        } finally {
            DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
        }
        $responses = [];
        foreach ($workers as $worker) {
            if ($worker->wait() !== 0) {
                throw new RuntimeException($worker->getErrorOutput().$worker->getOutput());
            }
            $responses[] = json_decode($worker->getOutput(), true, flags: JSON_THROW_ON_ERROR);
        }
        return ['first_wait' => $first, 'second_wait' => $second, 'responses' => $responses];
    } finally {
        foreach ($workers as $worker) {
            $worker->stop();
        }
    }
}

$tag = 'cp10e-'.bin2hex(random_bytes(5));
$user = fn (string $role) => User::create(['role' => $role, 'name' => $tag, 'email' => "$tag-$role@example.test", 'password' => bcrypt($tag)]);
$success = 'Status kelayakan Inquiry berhasil diperbarui.';
$out = 'feasible_outhouse';
// Start rejected: restoring that same status after a concurrent change is a real dirty-tracking
// counterexample. An update against the stale bound model would silently omit this field.
$cases = [
    'A' => [[$out, 'delete'], ['A', 'A'], $out, ['A'], [$success, DpbInquiryController::DELETE_BLOCKED_MESSAGE]],
    'B' => [['delete', $out], ['A', 'A'], null, [], ['Inquiry berhasil dihapus secara permanen.', 'Inquiry sudah tidak tersedia.']],
    'C-same' => [[$out, $out], ['A', 'A'], $out, ['A'], [$success, $success]],
    'C-different' => [[$out, $out], ['A', 'B'], $out, ['A', 'B'], [$success, $success]],
    'C-reassess' => [[$out, 'rejected'], ['A', 'A'], 'rejected', ['A'], [$success, $success]],
];
$report = [];
$ids = $users = $vendorNames = [];
try {
    $users[] = $staff = $user(User::ROLE_STAFF_DPB)->id;
    $users[] = $customer = $user(User::ROLE_CUSTOMER)->id;
    foreach ($cases as $case => [$actions, $suffixes, $expectedStatus, $expectedNames, $messages]) {
        $ids[] = $id = Inquiry::create(['customer_id' => $customer, 'document_number' => "$tag-$case",
            'request_type' => 'Produksi Rekayasa', 'description' => '10E', 'details' => [],
            'feasibility_status' => 'rejected', 'sifat_pesanan' => 'Biasa'])->id;
        $prefix = "$tag-$case-";
        $names = array_map(fn ($s) => $prefix.$s, $suffixes);
        array_push($vendorNames, ...$names);
        $result = race("$tag-$case", $id, $staff, $actions, $names);
        $inquiry = Inquiry::find($id);
        $vendors = DB::table('vendor_quotations as q')->join('vendors as v', 'q.vendor_id', '=', 'v.id')
            ->where('q.inquiry_id', $id)->orderBy('v.name')->pluck('v.name')->map(fn ($name) => substr($name, strlen($prefix)))->all();
        $orphans = DB::selectOne('select count(*) n from vendor_quotations q
            left join inquiries i on i.id = q.inquiry_id left join vendors v on v.id = q.vendor_id
            where i.id is null or v.id is null')->n;
        $state = ['feasibility' => $inquiry?->feasibility_status, 'sifat_pesanan' => $inquiry?->sifat_pesanan,
            'vendors' => $vendors, 'quote_count' => count($vendors), 'orphans' => (int) $orphans];
        $ok = $result['first_wait']->wait_event === 'advisory'
            && preg_match('/from "inquiries".*for update/i', $result['second_wait']->query)
            && $state['feasibility'] === $expectedStatus && $vendors === $expectedNames && $state['orphans'] === 0
            && $state['sifat_pesanan'] === match ($expectedStatus) { null => null, 'rejected' => 'Biasa', default => 'Segera' };
        foreach ($result['responses'] as $i => $r) {
            $error = $i === 1 && in_array($case, ['A', 'B'], true);
            $ok = $ok && $r['bound'] === 'rejected' && $r['locked'] === ($i === 0 ? 'rejected' : ($case === 'B' ? null : $out))
                && $r['http'] === 302 && parse_url($r['location'], PHP_URL_PATH) === '/dpb/inquiries'
                && $r[$error ? 'error' : 'status'] === $messages[$i] && $r[$error ? 'status' : 'error'] === null && $r['sqlstate'] === null;
        }
        $report[$case] = $result + $state + ['pass' => (bool) $ok];
    }
} finally {
    DB::table('vendor_quotations')->whereIn('inquiry_id', $ids)->delete();
    DB::table('inquiries')->whereIn('id', $ids)->delete();
    DB::table('vendors')->whereIn('name', $vendorNames)->delete();
    DB::table('users')->whereIn('id', $users)->delete();
}
echo json_encode(['database' => PMS_CONCURRENCY_DB, 'restrict_fks' => $fks->restricted, 'scenarios' => $report],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
exit(count(array_filter(array_column($report, 'pass'))) === count($cases) ? 0 : 1);
