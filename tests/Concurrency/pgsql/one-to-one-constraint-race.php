<?php

/*
 * Phase 9 · Checkpoint 12J — migration 2026_12_12_000000 (five one-to-one UNIQUE constraints) on an EMPTY isolated
 * `production_management_test` with 11 RESTRICT FKs and WITHOUT the new constraints: M1 apply, M2 duplicate rejected
 * (exact constraint), M3 different parents accepted, M4 fail-closed on duplicates (per relation, no partial schema, no
 * data change), M5 rollback drops only the five, M6 reapply, M7 every other constraint unchanged; then, with the
 * constraints applied, H the five endpoints answer the exact 23505 with their existing "already created" response and
 * an unrelated 23505 stays a 500 (real HTTP requests, residual-audit-worker.php). The migration is left APPLIED at the
 * end; rows are truncated. Application-level lock waits: approval/quotation/job-sheet/do races and run.php.
 *
 * Run: php tests/Concurrency/pgsql/one-to-one-constraint-race.php > evidence.json
 */

use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;

require __DIR__.'/bootstrap.php';

$tables = ['receipts', 'invoices', 'delivery_orders', 'outbound_pos', 'job_sheets', 'purchase_orders', 'quotations', 'vendor_quotations', 'inquiries', 'vendors', 'users'];
$fks = fn () => DB::selectOne("select count(*) n, count(*) filter (where confdeltype = 'r' and convalidated) r from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace");
$names = array_keys(App\Support\OneToOneConflict::CONSTRAINTS);
$present = fn () => array_column(DB::select("select conname from pg_constraint where contype = 'u' and conname = any(?) order by 1", ['{'.implode(',', $names).'}']), 'conname');
if ((int) $fks()->r !== 11 || $present() !== [] || array_sum(array_map(fn ($t) => DB::table($t)->count(), $tables)) !== 0) {
    fwrite(STDERR, "Required: empty isolated database with 11 validated RESTRICT FKs and without the 12J constraints.\n");
    exit(2);
}
register_shutdown_function(fn () => DB::statement('TRUNCATE '.implode(', ', $tables).' RESTART IDENTITY CASCADE'));
$migration = require __DIR__.'/../../../database/migrations/2026_12_12_000000_add_unique_one_to_one_foreign_keys.php';
$up = fn () => DB::transaction(fn () => $migration->up());      // as Laravel's migrator on PostgreSQL
$down = fn () => DB::transaction(fn () => $migration->down());
$others = fn () => DB::select("select conname, contype, pg_get_constraintdef(oid) def from pg_constraint where connamespace = 'public'::regnamespace and not (conname = any(?)) order by 1", ['{'.implode(',', $names).'}']);
$counts = fn () => array_combine($tables, array_map(fn ($t) => DB::table($t)->count(), $tables));
$report = [];
$check = function (string $id, string $claim, bool $pass, array $evidence = []) use (&$report) {
    $report[$id] = ['claim' => $claim, 'pass' => $pass] + $evidence;
};
$attempt = function (callable $sql): array {
    DB::beginTransaction();
    try {
        $sql();
        DB::rollBack();

        return ['accepted' => true];
    } catch (QueryException $e) {
        DB::rollBack();

        return ['accepted' => false, 'sqlstate' => $e->errorInfo[0] ?? null, 'constraint' => preg_match('/constraint "([^"]+)"/', $e->getMessage(), $m) ? $m[1] : null];
    }
};

$row = fn (string $t, array $v) => DB::table($t)->insertGetId($v + ['created_at' => now(), 'updated_at' => now()]);
$n = 0;
$roles = [];
foreach ([User::ROLE_CUSTOMER, User::ROLE_STAFF_DPB, User::ROLE_STAFF_LOGISTIK] as $role) {
    $roles[$role] = $row('users', ['name' => $role, 'email' => "$role.12j@example.test", 'password' => bcrypt('x'), 'role' => $role]);
}
$vendor = $row('vendors', ['name' => 'Vendor 12J']);
/** A fresh parent chain; returns [inquiry, quotation(approved), po, job sheet]. */
$chain = function (string $jsStatus = 'completed', string $execution = 'outhouse', bool $withQuotation = true) use ($row, $roles, &$n) {
    $n++;
    $i = $row('inquiries', ['customer_id' => $roles[User::ROLE_CUSTOMER], 'document_number' => "RFQ-12J-$n", 'request_type' => 'Produksi Rekayasa', 'description' => 'x', 'details' => '[]', 'feasibility_status' => "feasible_$execution"]);
    if (! $withQuotation) {
        return [$i, null, null, null];
    }
    $q = $row('quotations', ['inquiry_id' => $i, 'quotation_number' => "Q-12J-$n", 'products' => json_encode([['name' => 'Poros', 'quantity' => 1, 'material' => null, 'unit_price' => 1000, 'total_price' => 1000]]), 'total_amount' => 1000, 'status' => 'approved']);
    $po = $row('purchase_orders', ['quotation_id' => $q, 'po_number' => "PO-12J-$n", 'issued_date' => '2026-12-13']);
    $js = $row('job_sheets', ['po_id' => $po, 'job_sheet_number' => "JS-12J-$n", 'execution_type' => $execution, 'status' => $jsStatus, 'delivery_date' => '2026-12-13']);

    return [$i, $q, $po, $js];
};
$child = [ // second child for the given chain
    'quotations_inquiry_id_unique' => fn ($c, $k) => $row('quotations', ['inquiry_id' => $c[0], 'quotation_number' => "Q-DUP-$k", 'products' => '[]', 'total_amount' => 1, 'status' => 'pending_customer_approval']),
    'purchase_orders_quotation_id_unique' => fn ($c, $k) => $row('purchase_orders', ['quotation_id' => $c[1], 'po_number' => "PO-DUP-$k", 'issued_date' => '2026-12-13']),
    'job_sheets_po_id_unique' => fn ($c, $k) => $row('job_sheets', ['po_id' => $c[2], 'job_sheet_number' => "JS-DUP-$k", 'execution_type' => 'outhouse', 'status' => 'pending', 'delivery_date' => '2026-12-13']),
    'delivery_orders_job_sheet_id_unique' => fn ($c, $k) => $row('delivery_orders', ['job_sheet_id' => $c[3], 'do_number' => "DO-DUP-$k", 'delivery_date' => '2026-12-13', 'status' => 'delivered']),
    'outbound_pos_job_sheet_id_unique' => fn ($c, $k) => $row('outbound_pos', ['job_sheet_id' => $c[3], 'vendor_id' => $vendor, 'po_number' => "VPO-DUP-$k", 'amount' => 1, 'status' => 'pending']),
];

$othersBefore = $others();
$fksBefore = $fks();

// M1
$up();
$check('M1', 'Migrasi pada schema bersih: kelima UNIQUE ada', count($present()) === 5, ['present' => $present()]);

// M2 / M3
$c1 = $chain();
$c2 = $chain();
foreach (['delivery_orders_job_sheet_id_unique', 'outbound_pos_job_sheet_id_unique'] as $name) {
    $child[$name]($c1, "a-$name"); // first DO / vendor PO; the chain already holds the first quotation, PO and job sheet
}
$m2 = $m3 = [];
foreach ($child as $name => $make) {
    $m2[$name] = $attempt(fn () => $make($c1, "b-$name"));
}
$check('M2', 'Anak kedua untuk induk yang sama ditolak 23505 dengan constraint yang tepat (5/5)', count(array_filter($m2, fn ($r, $k) => ! $r['accepted'] && $r['sqlstate'] === '23505' && $r['constraint'] === $k, ARRAY_FILTER_USE_BOTH)) === 5, ['results' => $m2]);
foreach (['delivery_orders_job_sheet_id_unique', 'outbound_pos_job_sheet_id_unique'] as $name) {
    $m3[$name] = $attempt(fn () => $child[$name]($c2, "c-$name"));
}
$c3 = $chain();
$m3['R1-R3 independent chains (quotation, PO, job sheet per parent)'] = ['accepted' => DB::table('job_sheets')->whereIn('po_id', [$c1[2], $c2[2], $c3[2]])->count() === 3];
$check('M3', 'Anak pada induk berbeda diterima (5/5)', count(array_filter($m3, fn ($r) => $r['accepted'])) === 3, ['results' => $m3]);
DB::statement('TRUNCATE '.implode(', ', array_diff($tables, ['users', 'vendors'])).' RESTART IDENTITY CASCADE');

// M5 rollback (before M4, which needs the constraints absent)
$dataBefore = $counts();
$down();
$check('M5', 'Rollback hanya menghapus kelima UNIQUE; FK RESTRICT, unique 5B, constraint lain & data utuh',
    $present() === [] && $others() == $othersBefore && (int) $fks()->r === 11 && $counts() === $dataBefore);

// M4 fail-closed per relation
$m4 = [];
foreach ($child as $name => $make) {
    $c = $chain();
    if (in_array($name, ['delivery_orders_job_sheet_id_unique', 'outbound_pos_job_sheet_id_unique'], true)) {
        $make($c, "x-$name");
    }
    $make($c, "y-$name"); // duplicate (no constraint yet)
    $before = $counts();
    try {
        $up();
        $outcome = 'applied';
    } catch (RuntimeException $e) {
        $outcome = substr($e->getMessage(), 0, 120);
    }
    $m4[$name] = ['outcome' => $outcome, 'constraints_after' => $present(), 'data_unchanged' => $counts() === $before];
    DB::statement('TRUNCATE '.implode(', ', array_diff($tables, ['users', 'vendors'])).' RESTART IDENTITY CASCADE');
}
$check('M4', 'Duplikat pada tiap relasi: migrasi gagal terkendali sebelum DDL, tanpa constraint parsial, tanpa perubahan data (5/5)',
    count(array_filter($m4, fn ($r) => str_starts_with($r['outcome'], 'Duplikat') && $r['constraints_after'] === [] && $r['data_unchanged'])) === 5, ['results' => $m4]);

// M6 reapply + M7
$up();
$check('M6', 'Migrasi ulang pada data bersih: kelima UNIQUE aktif kembali', count($present()) === 5);
$check('M7', 'Constraint lain (FK RESTRICT 7C/8E/9B, unique 5B, unique nomor dokumen, pkey) identik sebelum/sesudah', $others() == $othersBefore && (int) $fks()->r === (int) $fksBefore->r);
try {
    $up();
    $again = 'applied twice';
} catch (RuntimeException $e) {
    $again = substr($e->getMessage(), 0, 80);
}
$check('M8', 'Migrasi kedua kali (drift) ditolak tanpa IF NOT EXISTS', str_contains($again, 'sudah ada'), ['outcome' => $again]);

// H — HTTP: the exact constraint (raised by a trigger, as if the guard had been bypassed) vs an unrelated one.
$scratch = sys_get_temp_dir().'/cp12j-'.bin2hex(random_bytes(4));
$run = function (array $spec, string $label) use ($scratch) {
    $p = new Process([PHP_BINARY, __DIR__.'/residual-audit-worker.php', base64_encode(json_encode($spec + ['label' => $label, 'gate' => 0, 'disk_root' => $scratch]))]);
    $p->setTimeout(60);
    $p->run();

    return array_intersect_key(json_decode(trim($p->getOutput()), true) ?? ['raw' => $p->getErrorOutput()], array_flip(['http', 'status', 'error', 'sqlstate', 'constraint', 'raw']));
};
$endpoints = [
    'quotations_inquiry_id_unique' => ['quotations', 'Quotation untuk Inquiry ini sudah dibuat.', function () use ($chain, $roles) {
        [$i] = $chain('completed', 'outhouse', false);

        return [['user' => $roles[User::ROLE_STAFF_DPB], 'method' => 'POST', 'uri' => "/dpb/quotations/$i", 'referer' => "/dpb/quotations/$i/create",
            'data' => ['quotation_number' => 'Q26.0001', 'products' => [['name' => 'Poros', 'quantity' => 1, 'material' => null, 'unit_price' => 1000, 'total_price' => 1000]]]], fn () => DB::table('quotations')->where('inquiry_id', $i)->count()];
    }],
    'purchase_orders_quotation_id_unique' => ['purchase_orders', 'Penawaran ini sudah diproses sebelumnya.', function () use ($row, $roles, &$n) {
        $n++;
        $i = $row('inquiries', ['customer_id' => $roles[User::ROLE_CUSTOMER], 'document_number' => "RFQ-12J-H$n", 'request_type' => 'Produksi Rekayasa', 'description' => 'x', 'details' => '[]', 'feasibility_status' => 'feasible_outhouse']);
        $q = $row('quotations', ['inquiry_id' => $i, 'quotation_number' => "Q-12J-H$n", 'products' => '[]', 'total_amount' => 1, 'status' => 'pending_customer_approval']);

        return [['user' => $roles[User::ROLE_CUSTOMER], 'method' => 'POST', 'uri' => "/quotations/$q/status", 'referer' => "/quotations/$q", 'data' => ['status' => 'approved', 'po_number' => "PO-H$n"]],
            fn () => DB::table('purchase_orders')->where('quotation_id', $q)->count() + (DB::table('quotations')->where('id', $q)->value('status') === 'approved' ? 10 : 0)];
    }],
    'job_sheets_po_id_unique' => ['job_sheets', 'Job Sheet untuk Purchase Order ini sudah dibuat.', function () use ($row, $chain, $roles, &$n) {
        $po = $row('purchase_orders', ['quotation_id' => $row('quotations', ['inquiry_id' => $chain('completed', 'outhouse', false)[0], 'quotation_number' => 'Q-12J-J'.(++$n), 'products' => '[]', 'total_amount' => 1, 'status' => 'approved']), 'po_number' => "PO-12J-J$n", 'issued_date' => '2026-12-13']);

        return [['user' => $roles[User::ROLE_STAFF_DPB], 'method' => 'POST', 'uri' => "/dpb/job-sheets/$po", 'referer' => "/dpb/job-sheets/$po/create", 'data' => ['job_sheet_number' => 'PO26.0.0001', 'pic' => 'Uji', 'delivery_date' => '2026-12-20']],
            fn () => DB::table('job_sheets')->where('po_id', $po)->count()];
    }],
    'delivery_orders_job_sheet_id_unique' => ['delivery_orders', 'Delivery Order untuk Job Sheet ini sudah ada.', function () use ($chain, $roles) {
        [, , , $js] = $chain('completed', 'inhouse');

        return [['user' => $roles[User::ROLE_STAFF_LOGISTIK], 'method' => 'POST', 'uri' => "/logistik/delivery-orders/$js", 'referer' => "/logistik/delivery-orders/$js/create",
            'data' => ['do_number' => 'DO26.0001', 'delivery_date' => '2026-12-20', 'quantity' => '1', 'description' => 'Poros']], fn () => DB::table('delivery_orders')->where('job_sheet_id', $js)->count()];
    }],
    'outbound_pos_job_sheet_id_unique' => ['outbound_pos', 'Outbound PO untuk Job Sheet ini sudah diterbitkan.', function () use ($chain, $roles, $vendor) {
        [, , , $js] = $chain('pending', 'outhouse');

        return [['user' => $roles[User::ROLE_STAFF_LOGISTIK], 'method' => 'POST', 'uri' => "/logistik/outbound-pos/$js", 'referer' => '/logistik/outbound-pos', 'data' => ['vendor_id' => $vendor, 'po_number' => 'VPO-12J', 'amount' => '1000']],
            fn () => DB::table('outbound_pos')->where('job_sheet_id', $js)->count() + (DB::table('job_sheets')->where('id', $js)->value('status') !== 'pending' ? 10 : 0)];
    }],
];
$h = [];
foreach ($endpoints as $name => [$table, $message, $setup]) {
    foreach (['exact' => $name, 'unrelated' => 'cp12j_other_unique'] as $kind => $raised) {
        [$spec, $children] = $setup();
        DB::unprepared("CREATE OR REPLACE FUNCTION cp12j_fail() RETURNS trigger AS \$\$ BEGIN RAISE EXCEPTION 'duplicate key value violates unique constraint \"$raised\"' USING ERRCODE = '23505'; END \$\$ LANGUAGE plpgsql;
            CREATE TRIGGER cp12j_fail BEFORE INSERT ON $table FOR EACH ROW EXECUTE FUNCTION cp12j_fail();");
        try {
            $r = $run($spec, "h-$table-$kind");
        } finally {
            DB::unprepared("DROP TRIGGER IF EXISTS cp12j_fail ON $table; DROP FUNCTION IF EXISTS cp12j_fail();");
        }
        $ok = $kind === 'exact'
            ? ($r['http'] ?? null) === 302 && ($r['error'] ?? null) === $message && ($r['status'] ?? null) === null
            : ($r['http'] ?? null) === 500 && ($r['sqlstate'] ?? null) === '23505' && ($r['constraint'] ?? null) === 'cp12j_other_unique';
        $h["$name/$kind"] = ['ok' => $ok && $children() === 0, 'response' => $r, 'children_or_side_effects' => $children()];
    }
}
$check('H', 'HTTP: 23505 constraint relasi yang tepat → respons "sudah dibuat" existing tanpa perubahan parsial (5/5); 23505 constraint lain tetap 500 asli (5/5)',
    count(array_filter($h, fn ($x) => $x['ok'])) === 10, ['results' => $h]);

echo json_encode(['database' => PMS_CONCURRENCY_DB, 'migration_left_applied' => count($present()) === 5, 'passed' => count(array_filter(array_column($report, 'pass'))).'/'.count($report), 'scenarios' => $report],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES).PHP_EOL;
exit(count(array_filter(array_column($report, 'pass'))) === count($report) ? 0 : 1);
