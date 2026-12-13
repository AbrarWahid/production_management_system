<?php

/*
 * Phase 9 · Checkpoint 12D — Job Sheet, Delivery Order and Invoice number allocation for DIFFERENT parents, through
 * real HTTP requests in separate processes/connections (residual-audit-worker.php). Per generator: A two parents with
 * the same pre-generated number (first commits, second retries), C first rolls back at commit (second keeps the
 * number), D an unrelated unique violation (not retried), E the number conflict persisting (retry exhausted). Requires
 * an EMPTY isolated `production_management_test` whose 11 FKs are RESTRICT. Waits are blocker edges in
 * pg_stat_activity / pg_blocking_pids, never elapsed time. Temporary triggers are dropped in `finally`; rows are
 * truncated at the end.
 *
 * Run: php tests/Concurrency/pgsql/document-number-race.php > evidence.json
 */

use App\Models\User;
use App\Support\LegacyInvoiceCalculator;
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
$dropTriggers = fn () => DB::unprepared('DROP TRIGGER IF EXISTS cp12d_fail ON job_sheets; DROP TRIGGER IF EXISTS cp12d_fail ON delivery_orders; DROP TRIGGER IF EXISTS cp12d_fail ON invoices;');
register_shutdown_function(function () use ($tables, $dropTriggers) {
    $dropTriggers();
    DB::unprepared('DROP FUNCTION IF EXISTS cp12d_fail();');
    DB::statement('TRUNCATE '.implode(', ', $tables).' RESTART IDENTITY CASCADE'); // verified empty above
});
$scratch = sys_get_temp_dir().'/cp12d-'.bin2hex(random_bytes(4)); // nothing is uploaded on these paths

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

function finish(Process $p, string $table, string $column): array
{
    $p->wait();
    $r = json_decode(trim($p->getOutput()), true) ?? ['raw' => trim($p->getOutput().$p->getErrorOutput())];
    // Failed statements emit no QueryExecuted event: attempts are counted by the number check starting each one.
    $r['number_attempts'] = count(array_filter($r['trace'] ?? [], fn ($sql) => str_starts_with($sql, "select exists(select * from \"$table\" where \"$column\"")));

    return array_intersect_key($r, array_flip(['http', 'status', 'error', 'errors', 'sqlstate', 'constraint', 'exception', 'number_attempts', 'raw']));
}

/** First request pauses after its insert (holding the new unique entry); the second must wait on it. */
function gated(string $tag, array $first, array $second, string $table, string $column): array
{
    $gate = random_int(1, 2147483647);
    $leader = (int) DB::selectOne('select pg_backend_pid() pid, pg_advisory_lock(?) l', [$gate])->pid;
    try {
        $w1 = start($first + ['label' => "$tag-1", 'gate' => $gate, 'pause_after' => "/^insert into \"$table\"/"]);
        $paused = until(fn () => $w1->isRunning() ? edge("$tag-1", $leader) : 'exited', "$tag-1 paused");
        if ($paused === 'exited') {
            return ['first_paused' => null, 'second' => null, 'responses' => [finish($w1, $table, $column), finish(start($second + ['label' => "$tag-2", 'gate' => 0]), $table, $column)]];
        }
        $w2 = start($second + ['label' => "$tag-2", 'gate' => 0]);
        $secondEdge = until(fn () => edge("$tag-2", (int) $paused->pid), "$tag-2 blocked by $tag-1");
    } finally {
        DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
    }

    return ['first_paused' => $paused, 'second' => $secondEdge, 'responses' => [finish($w1, $table, $column), finish($w2, $table, $column)]];
}

$user = fn (string $role, string $tag) => User::create(['name' => $tag, 'email' => "$tag.12d@example.test", 'password' => bcrypt('x'), 'role' => $role])->id;
[$customer, $dpb, $logistik, $finance] = [$user(User::ROLE_CUSTOMER, 'c'), $user(User::ROLE_STAFF_DPB, 'dpb'), $user(User::ROLE_STAFF_LOGISTIK, 'log'), $user(User::ROLE_STAFF_FINANCE, 'fin')];
$products = [['name' => 'Poros', 'quantity' => 1, 'material' => null, 'unit_price' => 1000000, 'total_price' => 1000000]];
$row = fn (string $t, array $v) => DB::table($t)->insertGetId($v + ['created_at' => now(), 'updated_at' => now()]);
$n = 0;
/** Chain up to the parent each generator needs: 'po' | 'completed' (Job Sheet, no DO) | 'delivered' (Job Sheet + DO). */
$parent = function (string $stage) use ($row, $user, $products, &$n) {
    $n++;
    $customer = $user(User::ROLE_CUSTOMER, "c$n"); // one customer per chain: the invoice address update locks the customer row
    $i = $row('inquiries', ['customer_id' => $customer, 'document_number' => "RFQ-12D-$n", 'request_type' => 'Produksi Rekayasa', 'description' => 'uji', 'details' => '[]', 'feasibility_status' => 'feasible_inhouse']);
    $q = $row('quotations', ['inquiry_id' => $i, 'quotation_number' => "Q-12D-$n", 'products' => json_encode($products), 'total_amount' => 1000000, 'status' => 'approved']);
    $po = $row('purchase_orders', ['quotation_id' => $q, 'po_number' => "PO-12D-$n", 'issued_date' => '2026-12-13']);
    if ($stage === 'po') {
        return $po;
    }
    $js = $row('job_sheets', ['po_id' => $po, 'job_sheet_number' => "JS-12D-$n", 'execution_type' => 'inhouse', 'status' => 'completed', 'delivery_date' => '2026-12-13']);
    if ($stage === 'delivered') {
        $row('delivery_orders', ['job_sheet_id' => $js, 'do_number' => "DO-12D-$n", 'delivery_date' => '2026-12-13', 'status' => 'delivered', 'quantity' => '1', 'description' => 'uji']);
    }

    return $js;
};
$generators = [
    'job_sheet' => ['table' => 'job_sheets', 'column' => 'job_sheet_number', 'parent_column' => 'po_id', 'stage' => 'po', 'constraint' => 'job_sheets_job_sheet_number_unique',
        'other' => 'cp12d_other_unique', 'number' => 'PO'.date('y').'.0.0001', 'next' => 'PO'.date('y').'.0.0002', 'flash' => 'Job Sheet berhasil diregistrasi.',
        'request' => fn (int $p, string $no) => ['user' => $dpb, 'method' => 'POST', 'uri' => "/dpb/job-sheets/$p", 'referer' => "/dpb/job-sheets/$p/create",
            'data' => ['job_sheet_number' => $no, 'pic' => 'Uji', 'delivery_date' => '2026-12-20']]],
    'delivery_order' => ['table' => 'delivery_orders', 'column' => 'do_number', 'parent_column' => 'job_sheet_id', 'stage' => 'completed', 'constraint' => 'delivery_orders_do_number_unique',
        'other' => 'cp12d_other_unique', 'number' => 'DO'.date('y').'.0001', 'next' => 'DO'.date('y').'.0002', 'flash' => 'Delivery Order berhasil diterbitkan.',
        'request' => fn (int $p, string $no) => ['user' => $logistik, 'method' => 'POST', 'uri' => "/logistik/delivery-orders/$p", 'referer' => "/logistik/delivery-orders/$p/create",
            'data' => ['do_number' => $no, 'delivery_date' => '2026-12-20', 'quantity' => '1 unit', 'description' => 'Poros', 'forwarding_instructions' => '']]], // the UI always sends this key
    'invoice' => ['table' => 'invoices', 'column' => 'invoice_number', 'parent_column' => 'job_sheet_id', 'stage' => 'delivered', 'constraint' => 'invoices_invoice_number_unique',
        'other' => 'invoices_job_sheet_id_unique', 'number' => 'Inv-'.date('y').'.'.date('m').'.0001', 'next' => 'Inv-'.date('y').'.'.date('m').'.0002', 'flash' => 'Invoice berhasil diterbitkan.',
        'request' => fn (int $p, string $no) => ['user' => $finance, 'method' => 'POST', 'uri' => "/finance/invoices/$p", 'referer' => "/finance/invoices/$p/create",
            'data' => ['address' => 'Jl. Uji 12D', 'invoice_number' => $no, 'date' => '2026-12-20', 'down_payment' => '0', 'discount' => '0', 'shipping_cost' => '0']]],
];
$expectedGrandTotal = LegacyInvoiceCalculator::calculate($products, 0, 0, 0)['grand_total'];
$report = [];
$check = function (string $id, string $claim, bool $pass, array $evidence) use (&$report) {
    $report[$id] = ['claim' => $claim, 'pass' => $pass] + $evidence;
};
$trigger = function (string $table, string $when, string $raise, bool $deferred) {
    DB::unprepared("CREATE OR REPLACE FUNCTION cp12d_fail() RETURNS trigger AS \$\$ BEGIN RAISE EXCEPTION $raise; END \$\$ LANGUAGE plpgsql;");
    DB::unprepared($deferred
        ? "CREATE CONSTRAINT TRIGGER cp12d_fail AFTER INSERT ON $table DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN ($when) EXECUTE FUNCTION cp12d_fail();"
        : "CREATE TRIGGER cp12d_fail BEFORE INSERT ON $table FOR EACH ROW WHEN ($when) EXECUTE FUNCTION cp12d_fail();");
};

foreach ($generators as $g => $c) {
    ['table' => $t, 'column' => $col, 'parent_column' => $pc] = $c;
    $docs = fn (array $parents) => DB::table($t)->whereIn($pc, $parents)->orderBy('id')->get([$pc, $col])->map(fn ($r) => (array) $r)->all();
    $ok = fn (array $r) => ($r['http'] ?? null) === 302 && ($r['status'] ?? null) === $c['flash'] && ($r['sqlstate'] ?? null) === null;

    // A — two parents, same pre-generated number: the second insert waits on the first's unique entry, then retries.
    DB::table($t)->delete();
    [$p1, $p2] = [$parent($c['stage']), $parent($c['stage'])];
    $x = gated("$g-a", ($c['request'])($p1, $c['number']), ($c['request'])($p2, $c['number']), $t, $col);
    $d = $docs([$p1, $p2]);
    $extra = $g === 'invoice' ? DB::table('invoices')->whereIn('job_sheet_id', [$p1, $p2])->pluck('grand_total')->all() : null;
    $check("$g-A", "$g: dua parent, nomor sama — request kedua menunggu entri unik, retry, keduanya berhasil dengan nomor berbeda",
        $ok($x['responses'][0]) && $ok($x['responses'][1]) && array_column($d, $col) === [$c['number'], $c['next']] && is_object($x['second'])
        && str_starts_with($x['second']->query, "insert into \"$t\"") && $x['responses'][1]['number_attempts'] === 2
        && ($extra === null || $extra === [$expectedGrandTotal, $expectedGrandTotal]), $x + ['documents' => $d, 'invoice_grand_totals' => $extra]);

    // C — the first request rolls back at commit (deferred trigger): the waiting second keeps the submitted number.
    DB::table($t)->delete();
    [$p1, $p2] = [$parent($c['stage']), $parent($c['stage'])];
    $trigger($t, "NEW.$pc = $p1", "'cp12d injected commit failure' USING ERRCODE = '23514'", true);
    try {
        $x = gated("$g-c", ($c['request'])($p1, $c['number']), ($c['request'])($p2, $c['number']), $t, $col);
    } finally {
        $dropTriggers();
    }
    $d = $docs([$p1, $p2]);
    $check("$g-C", "$g: request pertama rollback saat commit — request kedua tetap konsisten dengan nomor yang dikirim, tanpa retry",
        ($x['responses'][0]['http'] ?? null) === 500 && ($x['responses'][0]['sqlstate'] ?? null) === '23514' && $ok($x['responses'][1])
        && $d === [[$pc => $p2, $col => $c['number']]] && $x['responses'][1]['number_attempts'] === 1, $x + ['documents' => $d]);

    // D / E — unrelated unique violation (no retry) and a persisting number conflict (retry exhausted).
    foreach (['D' => [$c['other'], 1], 'E' => [$c['constraint'], 5]] as $id => [$constraint, $attempts]) {
        DB::table($t)->delete();
        $p = $parent($c['stage']);
        $trigger($t, "NEW.$pc = $p", "'duplicate key value violates unique constraint \"$constraint\"' USING ERRCODE = '23505'", false);
        try {
            $r = finish(start(($c['request'])($p, $c['number']) + ['label' => strtolower("$g-$id"), 'gate' => 0]), $t, $col);
        } finally {
            $dropTriggers();
        }
        $d = $docs([$p]);
        $check("$g-$id", $id === 'D' ? "$g: 23505 dari constraint lain ($constraint) tidak diretry; 500 dengan error asli; tanpa dokumen"
            : "$g: konflik nomor terus-menerus — 5 percobaan lalu 500 23505; tanpa dokumen parsial",
            ($r['http'] ?? null) === 500 && ($r['sqlstate'] ?? null) === '23505' && ($r['constraint'] ?? null) === $constraint && $r['number_attempts'] === $attempts && $d === [],
            ['response' => $r, 'documents' => $d]);
    }
}

$flat = json_encode($report);
$triggers = (int) DB::selectOne("select count(*) n from pg_trigger where not tgisinternal and tgname = 'cp12d_fail'")->n;
$dupes = (int) DB::selectOne('select (select count(*) from (select po_id from job_sheets group by 1 having count(*) > 1) a) + (select count(*) from (select job_sheet_id from delivery_orders group by 1 having count(*) > 1) b) + (select count(*) from (select job_sheet_id from invoices group by 1 having count(*) > 1) c) n')->n;
$check('Z', 'Tanpa deadlock (40P01), tanpa parent dengan dokumen ganda, trigger uji terhapus', ! str_contains($flat, '40P01') && $dupes === 0 && $triggers === 0, ['duplicate_children' => $dupes, 'triggers_left' => $triggers]);

echo json_encode(['database' => PMS_CONCURRENCY_DB, 'restrict_fks' => (int) $fks->r, 'passed' => count(array_filter(array_column($report, 'pass'))).'/'.count($report), 'scenarios' => $report],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
exit(count(array_filter(array_column($report, 'pass'))) === count($report) ? 0 : 1);
