<?php

/*
 * Phase 9 · Checkpoint 11F — DPB quotation number allocation across Inquiries (E3), through real HTTP requests in
 * separate processes/connections (residual-audit-worker.php). Requires an EMPTY isolated `production_management_test`
 * whose 11 FKs are RESTRICT (development mirror: 7C + 8E + 9B). The first request pauses on an advisory gate after a
 * chosen query; waits are blocker edges in pg_stat_activity / pg_blocking_pids, never elapsed time. Temporary triggers
 * are dropped in `finally`; rows are truncated at the end.
 *
 * Run: php tests/Concurrency/pgsql/quotation-number-race.php > evidence.json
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
    DB::unprepared('DROP TRIGGER IF EXISTS cp11f_fail ON quotations; DROP FUNCTION IF EXISTS cp11f_fail();');
    DB::statement('TRUNCATE '.implode(', ', $tables).' RESTART IDENTITY CASCADE'); // verified empty above
});
$scratch = sys_get_temp_dir().'/cp11f-'.bin2hex(random_bytes(4)); // nothing is uploaded on this path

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
    $p = new Process([PHP_BINARY, __DIR__.'/residual-audit-worker.php', base64_encode(json_encode($spec + ['trace' => true, 'disk_root' => $scratch]))]);
    $p->setTimeout(60);
    $p->start();

    return $p;
}

function finish(Process $p): array
{
    $p->wait();
    $r = json_decode(trim($p->getOutput()), true) ?? ['raw' => trim($p->getOutput().$p->getErrorOutput())];
    // Failed statements emit no QueryExecuted event: count attempts by the number check that starts each one.
    $r['number_attempts'] = count(array_filter($r['trace'] ?? [], fn ($sql) => str_starts_with($sql, 'select exists(select * from "quotations" where "quotation_number"')));
    unset($r['trace'], $r['files_on_disk']);

    return $r;
}

/** First request pauses after `pause_after`; the second waits on it ('blocked') or completes ('finished'). */
function gated(string $tag, array $first, array $second, string $mode): array
{
    $gate = random_int(1, 2147483647);
    $leader = (int) DB::selectOne('select pg_backend_pid() pid, pg_advisory_lock(?) l', [$gate])->pid;
    try {
        $w1 = start($first + ['label' => "$tag-1", 'gate' => $gate]);
        $paused = until(fn () => $w1->isRunning() ? edge("$tag-1", $leader) : 'exited', "$tag-1 paused");
        if ($paused === 'exited') {
            return ['first_paused' => null, 'note' => "$tag-1 finished without executing the pause query", 'second' => null,
                'responses' => [finish($w1), finish(start($second + ['label' => "$tag-2", 'gate' => 0]))]];
        }
        $w2 = start($second + ['label' => "$tag-2", 'gate' => 0]);
        $secondEdge = $mode === 'blocked'
            ? until(fn () => edge("$tag-2", (int) $paused->pid), "$tag-2 blocked by $tag-1")
            : until(fn () => ! $w2->isRunning() && edge("$tag-1", $leader) ? 'finished while the first request was still paused' : null, "$tag-2 finished");
    } finally {
        DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
    }

    return ['first_paused' => $paused, 'second' => $secondEdge, 'responses' => [finish($w1), finish($w2)]];
}

$prefix = 'Q'.date('y').'.';
$dpb = User::create(['name' => 'DPB 11F', 'email' => 'dpb.11f@example.test', 'password' => bcrypt('x'), 'role' => User::ROLE_STAFF_DPB])->id;
$customer = User::create(['name' => 'Customer 11F', 'email' => 'c.11f@example.test', 'password' => bcrypt('x'), 'role' => User::ROLE_CUSTOMER])->id;
$n = 0;
$inquiry = function () use ($customer, &$n) {
    $n++;

    return DB::table('inquiries')->insertGetId(['customer_id' => $customer, 'document_number' => "RFQ-11F-$n", 'request_type' => 'Produksi Rekayasa', 'description' => 'uji',
        'details' => '[]', 'feasibility_status' => 'feasible_inhouse', 'created_at' => now(), 'updated_at' => now()]);
};
$reset = function (bool $seed) use ($prefix, $inquiry) {
    DB::table('quotations')->where('quotation_number', 'like', "$prefix%")->delete(); // only this harness's own rows exist
    if ($seed) {
        DB::table('quotations')->insert(['inquiry_id' => $inquiry(), 'quotation_number' => $prefix.'0001', 'products' => '[]', 'total_amount' => 1, 'status' => 'approved',
            'created_at' => now(), 'updated_at' => now()]);
    }
};
$products = [['name' => 'Poros', 'quantity' => 3, 'material' => 'S45C', 'unit_price' => 3333.33, 'total_price' => 9999.99]];
$store = fn (int $inq, string $number) => ['user' => $dpb, 'method' => 'POST', 'uri' => "/dpb/quotations/$inq", 'referer' => "/dpb/quotations/$inq/create",
    'data' => ['quotation_number' => $number, 'products' => $products, 'notes' => 'uji', 'payment_terms' => 'DP 30%']];
$state = fn (array $inqs) => DB::table('quotations')->whereIn('inquiry_id', $inqs)->orderBy('id')->get(['inquiry_id', 'quotation_number', 'total_amount', 'status'])->map(fn ($r) => (array) $r)->all();
$ok = fn (array $r) => ($r['http'] ?? null) === 302 && ($r['status'] ?? null) === 'Quotation berhasil dikirim ke Customer.' && ($r['sqlstate'] ?? null) === null;
$afterInsert = '/^insert into "quotations"/';
$report = [];
$check = function (string $id, string $claim, bool $pass, array $evidence) use (&$report) {
    $report[$id] = ['claim' => $claim, 'pass' => $pass] + $evidence;
};

// A — two Inquiries, a quotation of this year exists; both forms carry the same pre-generated number (Qyy.0002).
$reset(true);
[$i1, $i2] = [$inquiry(), $inquiry()];
$x = gated('a', $store($i1, $prefix.'0002') + ['pause_after' => $afterInsert], $store($i2, $prefix.'0002'), 'blocked');
$s = $state([$i1, $i2]);
$check('A', 'Dua Inquiry, nomor kandidat sama: insert kedua menunggu entri unik pertama, retry, keduanya berhasil dengan nomor berbeda',
    $ok($x['responses'][0]) && $ok($x['responses'][1]) && array_column($s, 'quotation_number') === [$prefix.'0002', $prefix.'0003']
    && is_object($x['second']) && str_starts_with($x['second']->query, 'insert into "quotations"') && $x['responses'][1]['number_attempts'] === 2
    && array_column($s, 'total_amount') === ['9999.99', '9999.99'], $x + ['state' => $s]);

// B (= 11A E3) — first quotation of the period: both forms carry Qyy.0001.
$reset(false);
[$i1, $i2] = [$inquiry(), $inquiry()];
$x = gated('b', $store($i1, $prefix.'0001') + ['pause_after' => $afterInsert], $store($i2, $prefix.'0001'), 'blocked');
$s = $state([$i1, $i2]);
$check('B', 'Reproduksi E3 11A (quotation pertama periode ini): keduanya berhasil, 0001 & 0002 (kode lama: 500 23505)',
    $ok($x['responses'][0]) && $ok($x['responses'][1]) && array_column($s, 'quotation_number') === [$prefix.'0001', $prefix.'0002'] && $x['responses'][1]['number_attempts'] === 2,
    $x + ['state' => $s]);

// C — same Inquiry twice: the 10C Inquiry lock still allows exactly one quotation.
$reset(false);
$i = $inquiry();
$x = gated('c', $store($i, $prefix.'0001') + ['pause_after' => '/^select \* from "inquiries" where "inquiries"\."id" = \? limit 1 for update$/'], $store($i, $prefix.'0001'), 'blocked');
$s = $state([$i]);
$check('C', 'Inquiry yang sama: request kedua menunggu lock Inquiry (10C), lalu mendapat respons terkontrol; tepat satu Quotation',
    $ok($x['responses'][0]) && ($x['responses'][1]['error'] ?? null) === 'Quotation untuk Inquiry ini sudah dibuat.' && ($x['responses'][1]['http'] ?? null) === 302
    && count($s) === 1 && is_object($x['second']) && str_contains($x['second']->query, 'from "inquiries"') && $x['responses'][1]['number_attempts'] === 0, $x + ['state' => $s]);

// E/F — injected failures on the quotation insert.
$failures = [
    'E' => ["'duplicate key value violates unique constraint \"quotations_quotation_number_unique\"' USING ERRCODE = '23505'", '23505', 5,
        'Konflik nomor Quotation terus-menerus: 5 percobaan lalu 500 dengan 23505; tanpa Quotation parsial'],
    'F1' => ["'cp11f injected failure' USING ERRCODE = '23514'", '23514', 1, 'Error lain (23514): tidak dicoba ulang, 500 dengan SQLSTATE asli, tanpa Quotation'],
    'F2' => ["'duplicate key value violates unique constraint \"cp11f_other_unique\"' USING ERRCODE = '23505'", '23505', 1,
        '23505 dari constraint lain: tidak dicoba ulang, 500 dengan SQLSTATE asli, tanpa Quotation'],
];
foreach ($failures as $id => [$raise, $sqlstate, $attempts, $claim]) {
    $reset(false);
    $i = $inquiry();
    DB::unprepared("CREATE OR REPLACE FUNCTION cp11f_fail() RETURNS trigger AS \$\$ BEGIN RAISE EXCEPTION $raise; END \$\$ LANGUAGE plpgsql;
        CREATE TRIGGER cp11f_fail BEFORE INSERT ON quotations FOR EACH ROW WHEN (NEW.inquiry_id = $i) EXECUTE FUNCTION cp11f_fail();");
    try {
        $r = finish(start($store($i, $prefix.'0001') + ['label' => strtolower($id), 'gate' => 0]));
    } finally {
        DB::unprepared('DROP TRIGGER IF EXISTS cp11f_fail ON quotations;');
    }
    $s = $state([$i]);
    $check($id, $claim, ($r['http'] ?? null) === 500 && ($r['sqlstate'] ?? null) === $sqlstate && $r['number_attempts'] === $attempts && $s === [], ['response' => $r, 'state' => $s]);
}
DB::unprepared('DROP FUNCTION IF EXISTS cp11f_fail();');

$flat = json_encode($report);
$triggers = (int) DB::selectOne("select count(*) n from pg_trigger where not tgisinternal and tgname = 'cp11f_fail'")->n;
$dupes = (int) DB::selectOne('select count(*) n from (select inquiry_id from quotations group by 1 having count(*) > 1) d')->n;
$check('Z', 'Tanpa deadlock (40P01), tanpa Inquiry dengan >1 Quotation, trigger uji terhapus', ! str_contains($flat, '40P01') && $dupes === 0 && $triggers === 0, ['inquiries_with_2_quotations' => $dupes, 'triggers_left' => $triggers]);

echo json_encode(['database' => PMS_CONCURRENCY_DB, 'restrict_fks' => (int) $fks->r, 'passed' => count(array_filter(array_column($report, 'pass'))).'/'.count($report), 'scenarios' => $report],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
exit(count(array_filter(array_column($report, 'pass'))) === count($report) ? 0 : 1);
