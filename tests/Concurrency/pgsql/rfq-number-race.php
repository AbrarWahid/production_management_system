<?php

/*
 * Phase 9 · Checkpoint 11E — RFQ number allocation across customers (E2), through real HTTP requests in separate
 * processes/connections (residual-audit-worker.php): customer inquiries (POST /inquiries) and public RFQ
 * (POST /public-inquiry, guest). Requires an EMPTY isolated `production_management_test` whose 11 FKs are RESTRICT
 * (development mirror: 7C + 8E + 9B). The first request pauses on an advisory gate after a chosen query; waits are
 * blocker edges in pg_stat_activity / pg_blocking_pids, never elapsed time. Temporary triggers are dropped in
 * `finally`; uploads go to a throwaway directory; rows are truncated at the end.
 *
 * Run: php tests/Concurrency/pgsql/rfq-number-race.php <empty-scratch-dir> > evidence.json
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
$tables = ['receipts', 'invoices', 'delivery_orders', 'outbound_pos', 'job_sheets', 'purchase_orders', 'quotations', 'vendor_quotations', 'inquiries', 'vendors', 'users', 'sessions'];
$fks = DB::selectOne("select count(*) n, count(*) filter (where confdeltype = 'r' and convalidated) r from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace");
if ((int) $fks->n !== 11 || (int) $fks->r !== 11 || array_sum(array_map(fn ($t) => DB::table($t)->count(), $tables)) !== 0) {
    throw new RuntimeException('Required: empty isolated database with 11 validated RESTRICT FKs.');
}
register_shutdown_function(function () use ($tables) {
    DB::unprepared('DROP TRIGGER IF EXISTS cp11e_fail ON inquiries; DROP FUNCTION IF EXISTS cp11e_fail();');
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
    $p = new Process([PHP_BINARY, __DIR__.'/residual-audit-worker.php', base64_encode(json_encode($spec + ['trace' => true]))]);
    $p->setTimeout(60);
    $p->start();

    return $p;
}

function finish(Process $p): array
{
    $p->wait();
    $r = json_decode(trim($p->getOutput()), true) ?? ['raw' => trim($p->getOutput().$p->getErrorOutput())];
    // Keep the evidence small: how many RFQ allocation attempts this request made. Failed statements emit no
    // QueryExecuted event, so attempts are counted by the RFQ read that starts every attempt.
    $r['inquiry_insert_attempts'] = count(array_filter($r['trace'] ?? [], fn ($sql) => str_starts_with($sql, 'select * from "inquiries" where "document_number"::text like')));
    unset($r['trace']);

    return $r;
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
$prefix = 'RFQ'.date('y').'.';
$customer = fn (string $tag) => User::create(['name' => "Customer $tag", 'email' => "c.$tag@example.test", 'password' => bcrypt('x'), 'role' => User::ROLE_CUSTOMER])->id;
[$c1, $c2, $seedOwner] = [$customer('11e-1'), $customer('11e-2'), $customer('11e-seed')];
$row = fn (array $v) => DB::table('inquiries')->insertGetId($v + ['request_type' => 'Konsultasi', 'description' => 'seed', 'details' => '[]', 'feasibility_status' => 'pending', 'created_at' => now(), 'updated_at' => now()]);
$reset = function (bool $seedCurrentYear) use ($prefix, $row, $seedOwner) {
    DB::table('inquiries')->where('document_number', 'like', "$prefix%")->delete(); // only this harness's own rows exist
    if ($seedCurrentYear) {
        $row(['customer_id' => $seedOwner, 'document_number' => $prefix.'0001']);
    }
};
$historical = function (string $disk) use ($pdf, $row, $seedOwner) {
    @mkdir("$disk/inquiries", 0700, true);
    file_put_contents("$disk/inquiries/historis.pdf", $pdf);
    DB::table('inquiries')->where('document_number', 'RFQ25.0099')->delete();
    $row(['customer_id' => $seedOwner, 'document_number' => 'RFQ25.0099', 'attachment_path' => 'inquiries/historis.pdf']);
};
$file = fn (string $name) => ['attachment' => ['name' => "$name.pdf", 'mime' => 'application/pdf', 'content' => $pdf]];
$create = fn (int $u, string $name) => ['user' => $u, 'method' => 'POST', 'uri' => '/inquiries', 'referer' => '/inquiries/create',
    'data' => ['request_type' => 'Produksi Rekayasa', 'details' => ['nama_barang' => $name]], 'files' => $file($name)];
$public = fn (string $email, string $name, string $type = 'Produksi Rekayasa') => ['user' => null, 'method' => 'POST', 'uri' => '/public-inquiry', 'referer' => '/',
    'data' => ['name' => 'Publik 11E', 'email' => $email, 'password' => 'password-uji-123', 'request_type' => $type, 'details' => ['nama_barang' => $name, 'pemesan' => $name]], 'files' => $file($name)];
$afterSelect = '/^select \* from "inquiries" where "document_number"::text like \? order by "id" desc limit 1 for update$/';
$afterInsert = '/^insert into "inquiries"/';
$state = function (string $disk) use ($prefix) {
    $files = array_map(fn ($p) => 'inquiries/'.basename($p), glob("$disk/inquiries/*") ?: []);
    sort($files);
    $rows = DB::table('inquiries')->where('document_number', 'like', "$prefix%")->orderBy('id')->get(['document_number', 'customer_id', 'attachment_path']);

    return ['numbers' => $rows->pluck('document_number')->all(), 'owners' => $rows->pluck('customer_id')->all(), 'files_on_disk' => $files,
        'unreferenced_files' => array_values(array_diff($files, DB::table('inquiries')->whereNotNull('attachment_path')->pluck('attachment_path')->all()))];
};
$created = fn (array $r, string $flash = 'Inquiry berhasil') => ($r['http'] ?? null) === 302 && str_starts_with((string) ($r['status'] ?? ''), $flash) && ($r['sqlstate'] ?? null) === null;
$distinct = fn (array $s) => count($s['numbers']) === count(array_unique($s['numbers'])) && collect($s['numbers'])->every(fn ($n) => preg_match('/^RFQ\d{2}\.\d{4}$/', $n) === 1);
$report = [];
$check = function (string $id, string $claim, bool $pass, array $evidence) use (&$report) {
    $report[$id] = ['claim' => $claim, 'pass' => $pass] + $evidence;
};

// A (= 11A E2b) — different customers, an RFQ row exists: the second waits on the row the first locked, gets the old
// row back, loses the number on insert, and retries with the latest number.
$reset(true);
$x = gated('a', "$scratch/a", $create($c1, 'a1') + ['pause_after' => $afterSelect], $create($c2, 'a2'), 'blocked');
$s = $state("$scratch/a");
$check('A', 'Dua customer berbeda (RFQ sudah ada): request kedua menunggu, membaca nomor terbaru lewat retry; keduanya berhasil, nomor berbeda, tanpa 500/yatim',
    $created($x['responses'][0]) && $created($x['responses'][1]) && $s['numbers'] === [$prefix.'0001', $prefix.'0002', $prefix.'0003'] && $s['unreferenced_files'] === []
    && count($s['files_on_disk']) === 2 && $x['responses'][1]['inquiry_insert_attempts'] === 2, $x + ['state' => $s]);

// A2 — different customers, first RFQ of the year: the second insert waits on the first's uncommitted unique entry.
$reset(false);
$x = gated('a2', "$scratch/a2", $create($c1, 'a21') + ['pause_after' => $afterInsert], $create($c2, 'a22'), 'blocked');
$s = $state("$scratch/a2");
$check('A2', 'Dua customer berbeda (belum ada RFQ tahun ini): insert kedua menunggu entri unik pertama, lalu retry; 0001 & 0002',
    $created($x['responses'][0]) && $created($x['responses'][1]) && $s['numbers'] === [$prefix.'0001', $prefix.'0002'] && $s['unreferenced_files'] === []
    && is_object($x['second']) && str_starts_with($x['second']->query, 'insert into "inquiries"') && $x['responses'][1]['inquiry_insert_attempts'] === 2, $x + ['state' => $s]);

// E (= 11A E2a) — first RFQ of the year, the first request paused after reading, the second completes meanwhile.
$reset(false);
$x = gated('e', "$scratch/e", $create($c1, 'e1') + ['pause_after' => $afterSelect], $create($c2, 'e2'), 'finished');
$s = $state("$scratch/e");
$check('E', 'Reproduksi E2a 11A: request yang dijeda kehilangan 0001 ke request lain, retry, dan mendapat 0002 (kode lama: 500 + lampiran yatim)',
    $created($x['responses'][0]) && $created($x['responses'][1]) && $s['numbers'] === [$prefix.'0001', $prefix.'0002'] && $s['unreferenced_files'] === []
    && $x['responses'][0]['inquiry_insert_attempts'] === 2, $x + ['state' => $s]);

// B — the same customer twice: the 10F customer lock still serialises them before the RFQ read; no retry needed.
$reset(true);
$x = gated('b', "$scratch/b", $create($c1, 'b1') + ['pause_after' => $afterSelect], $create($c1, 'b2'), 'blocked');
$s = $state("$scratch/b");
$check('B', 'Customer yang sama: request kedua menunggu lock customer (10F), lalu membaca nomor terbaru tanpa retry; nomor berbeda',
    $created($x['responses'][0]) && $created($x['responses'][1]) && $s['numbers'] === [$prefix.'0001', $prefix.'0002', $prefix.'0003'] && $s['owners'][1] === $c1 && $s['owners'][2] === $c1
    && is_object($x['second']) && str_contains($x['second']->query, 'from "users"') && $x['responses'][1]['inquiry_insert_attempts'] === 1, $x + ['state' => $s]);

// C — public RFQ (guest, creates the account) concurrently with an authenticated customer: same namespace.
$reset(true);
$x = gated('c', "$scratch/c", $create($c1, 'c1') + ['pause_after' => $afterSelect], $public('publik.11e@example.test', 'c2'), 'blocked');
$s = $state("$scratch/c");
$publicUser = (int) DB::table('users')->where('email', 'publik.11e@example.test')->value('id');
$check('C', 'Public RFQ + customer terautentikasi bersamaan: keduanya berhasil, nomor berbeda, kepemilikan benar',
    $created($x['responses'][0]) && $created($x['responses'][1], 'Inquiry berhasil dikirim') && $distinct($s) && count($s['numbers']) === 3
    && $s['owners'] === [$seedOwner, $c1, $publicUser] && $s['unreferenced_files'] === [] && $x['responses'][1]['inquiry_insert_attempts'] === 2, $x + ['state' => $s]);

// D — injected failures after the attachment was stored.
$failures = [
    'D1' => ["'cp11e injected failure' USING ERRCODE = '23514'", 'customer', '23514', 1],
    'D2' => ["'duplicate key value violates unique constraint \"inquiries_document_number_unique\"' USING ERRCODE = '23505'", 'customer', '23505', 5],
    'D3' => ["'cp11e injected failure' USING ERRCODE = '23514'", 'public', '23514', 1],
];
foreach ($failures as $id => [$raise, $path, $sqlstate, $attempts]) {
    $disk = "$scratch/".strtolower($id);
    $reset(false);
    $historical($disk);
    $when = $path === 'customer' ? "NEW.customer_id = $c2" : "NEW.request_type = 'Pelatihan'";
    DB::unprepared("CREATE OR REPLACE FUNCTION cp11e_fail() RETURNS trigger AS \$\$ BEGIN RAISE EXCEPTION $raise; END \$\$ LANGUAGE plpgsql;
        CREATE TRIGGER cp11e_fail BEFORE INSERT ON inquiries FOR EACH ROW WHEN ($when) EXECUTE FUNCTION cp11e_fail();");
    try {
        $spec = $path === 'customer' ? $create($c2, strtolower($id)) : $public(strtolower($id).'.11e@example.test', strtolower($id), 'Pelatihan');
        $r = finish(start($spec + ['label' => strtolower($id), 'gate' => 0, 'disk_root' => $disk]));
    } finally {
        DB::unprepared('DROP TRIGGER IF EXISTS cp11e_fail ON inquiries;');
    }
    $s = $state($disk);
    $check($id, match ($id) {
        'D1' => 'Kegagalan lain setelah lampiran disimpan: 500 dengan SQLSTATE asli, tanpa retry, tanpa Inquiry, lampiran baru dihapus, lampiran historis tetap',
        'D2' => 'Konflik nomor yang terus berulang: retry terbatas (5) lalu 500 dengan 23505; tanpa Inquiry; lampiran baru dihapus',
        default => 'Public RFQ gagal setelah lampiran disimpan: 500 dengan SQLSTATE asli, tanpa Inquiry, lampiran baru dihapus (akun publik yang sudah dibuat tetap, perilaku existing)',
    }, ($r['http'] ?? null) === 500 && ($r['sqlstate'] ?? null) === $sqlstate && $r['inquiry_insert_attempts'] === $attempts && $s['numbers'] === []
        && $s['files_on_disk'] === ['inquiries/historis.pdf'], ['response' => $r, 'state' => $s]);
}
DB::unprepared('DROP FUNCTION IF EXISTS cp11e_fail();');

$flat = json_encode($report);
$triggers = (int) DB::selectOne("select count(*) n from pg_trigger where not tgisinternal and tgname = 'cp11e_fail'")->n;
$orphans = (int) DB::selectOne('select count(*) n from inquiries i left join users u on u.id = i.customer_id where u.id is null')->n;
$check('Z', 'Tanpa deadlock (40P01), tanpa Inquiry yatim, trigger uji terhapus', ! str_contains($flat, '40P01') && $orphans === 0 && $triggers === 0, ['orphans' => $orphans, 'triggers_left' => $triggers]);

echo json_encode(['database' => PMS_CONCURRENCY_DB, 'restrict_fks' => (int) $fks->r, 'passed' => count(array_filter(array_column($report, 'pass'))).'/'.count($report), 'scenarios' => $report],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
exit(count(array_filter(array_column($report, 'pass'))) === count($report) ? 0 : 1);
