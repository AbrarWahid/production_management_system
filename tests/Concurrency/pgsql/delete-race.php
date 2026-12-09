<?php

/*
 * Phase 9 · Checkpoint 8B — deterministic race tests for DpbQuotationController::destroy and
 * DpbJobSheetController::destroy on the isolated PostgreSQL database `production_management_test`.
 *
 * Coordination (no sleep-based timing): a raw second connection performs the competing write and keeps it
 * UNCOMMITTED; the DELETE runs in a separate process; the harness polls pg_stat_activity until that process
 * is waiting on a lock, then commits (or rolls back) the competing write and collects the DELETE result.
 *
 * Run: php tests/Concurrency/pgsql/delete-race.php → docs/redesign/evidence/phase-9/pgsql-delete-race.json
 */

use App\Models\User;
use Illuminate\Support\Facades\DB;

require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';

$cfg = config('database.connections.pgsql');
$raw = fn () => new PDO("pgsql:host={$cfg['host']};port={$cfg['port']};dbname={$cfg['database']}", $cfg['username'], $cfg['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$start = function (string $kind, int $id) {
    $p = proc_open([PHP_BINARY, __DIR__.'/delete-worker.php', $kind, (string) $id], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);

    return [$p, $pipes];
};
$finish = function (array $w): array {
    [$p, $pipes] = $w;
    $out = trim(stream_get_contents($pipes[1])).trim(stream_get_contents($pipes[2]));
    proc_close($p);

    return json_decode($out, true) ?? ['result' => 'raw: '.$out];
};
/** Blocks until $n delete workers are waiting on a lock (or 15 s elapsed). Returns observed count. */
$waitForBlocked = function (int $n): int {
    $deadline = microtime(true) + 15;
    do {
        $c = (int) DB::selectOne("select count(*) n from pg_stat_activity where application_name = 'cp8b-delete-worker' and wait_event_type = 'Lock'")->n;
        if ($c >= $n) {
            return $c;
        }
        usleep(20000); // polling interval only; the decision is the observed lock wait
    } while (microtime(true) < $deadline);

    return $c;
};

// ── Fixtures ──
$setup = function () {
    fixture(false);
    $customer = User::where('role', User::ROLE_CUSTOMER)->value('id');
    User::firstOrCreate(['email' => 'dpb.8b@polman.test'], ['name' => 'Staff DPB 8B', 'password' => bcrypt('x'), 'role' => User::ROLE_STAFF_DPB]);
    $vendor = DB::table('vendors')->where('name', 'Vendor CP8B')->value('id') ?? DB::table('vendors')->insertGetId(['name' => 'Vendor CP8B', 'created_at' => now(), 'updated_at' => now()]);

    return [$customer, $vendor];
};
$newQuotation = function (int $customer, string $status) {
    $inq = DB::table('inquiries')->insertGetId(['customer_id' => $customer, 'document_number' => 'RFQ-8B-'.uniqid(), 'request_type' => 'Produksi Rekayasa', 'description' => 'uji', 'details' => '[]', 'feasibility_status' => 'feasible_inhouse', 'created_at' => now(), 'updated_at' => now()]);

    return DB::table('quotations')->insertGetId(['inquiry_id' => $inq, 'quotation_number' => 'Q-8B-'.uniqid(), 'products' => '[]', 'total_amount' => 10, 'status' => $status, 'created_at' => now(), 'updated_at' => now()]);
};
$newPo = fn (int $q) => DB::table('purchase_orders')->insertGetId(['quotation_id' => $q, 'po_number' => 'PO-8B-'.uniqid(), 'issued_date' => '2026-12-09', 'created_at' => now(), 'updated_at' => now()]);
$newJobSheet = function (int $customer, string $status) use ($newQuotation, $newPo) {
    $po = $newPo($newQuotation($customer, 'approved'));

    return DB::table('job_sheets')->insertGetId(['po_id' => $po, 'job_sheet_number' => 'JS-8B-'.uniqid(), 'execution_type' => 'outhouse', 'status' => $status, 'delivery_date' => '2026-12-09', 'created_at' => now(), 'updated_at' => now()]);
};
$sqlOutbound = fn (int $js, int $vendor) => "insert into outbound_pos (job_sheet_id, vendor_id, po_number, status, amount, payment_status, created_at, updated_at) values ($js, $vendor, 'POV-8B-".uniqid()."', 'pending', 1, 'unpaid', now(), now())";
$sqlDo = fn (int $js) => "insert into delivery_orders (job_sheet_id, do_number, delivery_date, status, quantity, description, created_at, updated_at) values ($js, 'DO-8B-".uniqid()."', '2026-12-09', 'delivered', '1', 'uji', now(), now())";
$sqlInvoice = fn (int $js) => "insert into invoices (job_sheet_id, invoice_number, date, products, sub_total, down_payment, discount, dpp, tax_ppn, shipping_cost, grand_total, amount, status, created_at, updated_at) values ($js, 'Inv-8B-".uniqid()."', '2026-12-09', '[]', 0, 0, 0, 0, 0, 0, 0, 0, 'unpaid', now(), now())";

$report = [];
$check = function (string $name, bool $ok, array $detail) use (&$report) {
    $report[] = ['scenario' => $name, 'pass' => $ok, 'detail' => $detail];
};
$deleted = fn (string $r) => str_starts_with($r, 'deleted');
$rejected = fn (string $r) => str_starts_with($r, 'rejected');
$exists = fn (string $table, int $id) => DB::table($table)->where('id', $id)->exists();

/** Competing write held uncommitted while the DELETE waits; then committed. */
$race = function (string $kind, int $id, array $statements) use ($raw, $start, $finish, $waitForBlocked) {
    $b = $raw();
    $b->beginTransaction();
    foreach ($statements as $sql) {
        $b->exec($sql);
    }
    $w = $start($kind, $id);
    $blocked = $waitForBlocked(1);
    $b->commit();

    return ['delete' => $finish($w), 'delete_was_blocked' => $blocked >= 1];
};

[$customer, $vendor] = $setup();

// ── Quotation ──
$q = $newQuotation($customer, 'pending_customer_approval');
$r = $finish($start('quotation', $q));
$check('A quotation pending tanpa PO → terhapus', $deleted($r['result']) && ! $exists('quotations', $q), $r);
$q = $newQuotation($customer, 'rejected');
$r = $finish($start('quotation', $q));
$check('B quotation rejected tanpa PO → terhapus', $deleted($r['result']) && ! $exists('quotations', $q), $r);
$q = $newQuotation($customer, 'approved');
$po = $newPo($q);
$r = $finish($start('quotation', $q));
$check('C quotation approved → ditolak', $rejected($r['result']) && $exists('quotations', $q) && $exists('purchase_orders', $po), $r);
$q = $newQuotation($customer, 'pending_customer_approval');
$po = $newPo($q);
$r = $finish($start('quotation', $q));
$check('D quotation pending tetapi sudah punya PO → ditolak', $rejected($r['result']) && $exists('quotations', $q) && $exists('purchase_orders', $po), $r);
$q = $newQuotation($customer, 'pending_customer_approval');
$x = $race('quotation', $q, ["select id from quotations where id = $q for update", "update quotations set status = 'approved' where id = $q",
    "insert into purchase_orders (quotation_id, po_number, issued_date, created_at, updated_at) values ($q, 'PO-8B-E', '2026-12-09', now(), now())"]); // = CustomerQuotationController approval
$check('E approval (lock + approved + PO) commit sebelum DELETE mendapat lock → DELETE ditolak', $x['delete_was_blocked'] && $rejected($x['delete']['result']) && $exists('quotations', $q) && DB::table('purchase_orders')->where('quotation_id', $q)->exists(), $x);
$q = $newQuotation($customer, 'pending_customer_approval');
$x = $race('quotation', $q, ["insert into purchase_orders (quotation_id, po_number, issued_date, created_at, updated_at) values ($q, 'PO-8B-F', '2026-12-09', now(), now())"]); // PO insert only (FK key-share lock)
$check('F PO dibuat (tanpa ubah status) sebelum DELETE mendapat lock → DELETE ditolak', $x['delete_was_blocked'] && $rejected($x['delete']['result']) && $exists('quotations', $q) && DB::table('purchase_orders')->where('quotation_id', $q)->exists(), $x);

// ── Job Sheet ──
$js = $newJobSheet($customer, 'pending');
$r = $finish($start('jobsheet', $js));
$check('G Job Sheet pending tanpa dokumen → terhapus', $deleted($r['result']) && ! $exists('job_sheets', $js), $r);
foreach (['in_progress' => 'H', 'completed' => 'I'] as $status => $letter) {
    $js = $newJobSheet($customer, $status);
    $r = $finish($start('jobsheet', $js));
    $check("$letter Job Sheet $status → ditolak", $rejected($r['result']) && $exists('job_sheets', $js), $r);
}
foreach (['J' => ['PO Vendor', $sqlOutbound], 'K' => ['Delivery Order', fn ($j) => $sqlDo($j)], 'L' => ['Invoice', fn ($j) => $sqlInvoice($j)]] as $letter => [$label, $sql]) {
    $js = $newJobSheet($customer, 'pending');
    DB::statement($sql($js, $vendor));
    $r = $finish($start('jobsheet', $js));
    $check("$letter Job Sheet pending tetapi punya $label → ditolak", $rejected($r['result']) && $exists('job_sheets', $js) && str_contains($r['result'], 'PO Vendor, Delivery Order, atau Invoice'), $r);
}
$js = $newJobSheet($customer, 'pending');
$x = $race('jobsheet', $js, ["select id from job_sheets where id = $js for update", "update job_sheets set status = 'in_progress' where id = $js"]); // PPC transition
$check('M status → in_progress commit sebelum DELETE mendapat lock → DELETE ditolak', $x['delete_was_blocked'] && $rejected($x['delete']['result']) && $exists('job_sheets', $js), $x);
$js = $newJobSheet($customer, 'pending');
$x = $race('jobsheet', $js, ["select id from job_sheets where id = $js for update", $sqlOutbound($js, $vendor), "update job_sheets set status = 'in_progress' where id = $js"]); // = LogistikOutboundPoController::store
$check('N PO Vendor dibuat (Logistik) sebelum DELETE mendapat lock → DELETE ditolak, PO Vendor tetap', $x['delete_was_blocked'] && $rejected($x['delete']['result']) && $exists('job_sheets', $js) && DB::table('outbound_pos')->where('job_sheet_id', $js)->exists(), $x);
$js = $newJobSheet($customer, 'pending');
$x = $race('jobsheet', $js, [$sqlDo($js)]); // DO insert without a Job Sheet row lock (FK key-share only)
$check('N2 DO dibuat tanpa lock Job Sheet (FK key-share) → DELETE menunggu lalu ditolak', $x['delete_was_blocked'] && $rejected($x['delete']['result']) && DB::table('delivery_orders')->where('job_sheet_id', $js)->exists(), $x);
$js = $newJobSheet($customer, 'pending');
$x = $race('jobsheet', $js, [$sqlInvoice($js)]);
$check('N3 invoice dibuat sebelum DELETE mendapat lock → DELETE ditolak, invoice tetap', $x['delete_was_blocked'] && $rejected($x['delete']['result']) && DB::table('invoices')->where('job_sheet_id', $js)->exists(), $x);

// ── O. Two DELETE requests at once ──
foreach (['quotation' => fn () => $newQuotation($customer, 'pending_customer_approval'), 'jobsheet' => fn () => $newJobSheet($customer, 'pending')] as $kind => $make) {
    $id = $make();
    $table = $kind === 'quotation' ? 'quotations' : 'job_sheets';
    $gate = $raw();
    $gate->beginTransaction();
    $gate->exec("select id from $table where id = $id for update"); // both requests bind their model, then queue on the lock
    $w1 = $start($kind, $id);
    $w2 = $start($kind, $id);
    $blocked = $waitForBlocked(2);
    $gate->rollBack();
    $rs = [$finish($w1), $finish($w2)];
    $results = array_column($rs, 'result');
    $check("O dua DELETE $kind bersamaan → tepat satu sukses, satu 'sudah tidak tersedia'", $blocked >= 2 && count(array_filter($results, $deleted)) === 1
        && count(array_filter($results, fn ($r) => str_contains($r, 'sudah tidak tersedia'))) === 1 && ! $exists($table, $id), ['blocked' => $blocked, 'results' => $rs]);
}

// ── P. Nothing operational/financial lost: every rejected scenario kept its rows ──
$check('P tidak ada dokumen hilang akibat race (lihat flag exists pada E/F/M/N/N2/N3)', collect($report)->filter(fn ($r) => preg_match('/^[EFMN]/', $r['scenario']))->every(fn ($r) => $r['pass']), []);

fixture(false);
DB::table('users')->where('email', 'dpb.8b@polman.test')->delete();
DB::table('vendors')->where('name', 'Vendor CP8B')->delete();

file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-delete-race.json', json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
$pass = 0;
foreach ($report as $r) {
    $pass += $r['pass'] ? 1 : 0;
    $d = $r['detail'];
    $short = isset($d['delete']) ? ['blocked' => $d['delete_was_blocked'], 'result' => $d['delete']['result'], 'ms' => $d['delete']['ms']] : (isset($d['results']) ? $d : ($d['result'] ?? ''));
    echo ($r['pass'] ? 'PASS ' : 'FAIL ').$r['scenario'].'  '.mb_substr(json_encode($short, JSON_UNESCAPED_UNICODE), 0, 230)."\n";
}
echo "{$pass}/".count($report)." skenario lulus\n";
exit($pass === count($report) ? 0 : 1);
