<?php

/*
 * Phase 9 · Checkpoint 8D (DESIGN + ISOLATED VERIFICATION) — ON DELETE CASCADE → RESTRICT for
 * receipts.invoice_id, invoices.job_sheet_id, outbound_pos.job_sheet_id, delivery_orders.job_sheet_id,
 * on the isolated PostgreSQL database `production_management_test` only (guarded in bootstrap.php).
 *
 *  Phase A: sequential matrix inside ONE transaction that is rolled back (savepoint per scenario).
 *  Phase B: the same DDL is COMMITTED briefly on the test DB so that independent connections see it;
 *           real parallel scenarios + the existing harnesses run against it; then CASCADE is restored and
 *           the catalog is compared with the baseline. A shutdown hook restores CASCADE if the script dies.
 *
 * Run: php tests/Concurrency/pgsql/finance-restrict-verify.php → evidence/phase-9/pgsql-finance-restrict-verify.json
 */

use App\Http\Controllers\DpbJobSheetController;
use App\Models\Invoice;
use App\Models\JobSheet;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

$app = require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';

const FKS = [
    'receipts' => ['receipts_invoice_id_foreign', 'invoice_id', 'invoices'],
    'invoices' => ['invoices_job_sheet_id_foreign', 'job_sheet_id', 'job_sheets'],
    'outbound_pos' => ['outbound_pos_job_sheet_id_foreign', 'job_sheet_id', 'job_sheets'],
    'delivery_orders' => ['delivery_orders_job_sheet_id_foreign', 'job_sheet_id', 'job_sheets'],
];
$ddl = fn (string $rule) => implode("\n", array_map(fn ($t, $f) => "ALTER TABLE $t DROP CONSTRAINT {$f[0]}, ADD CONSTRAINT {$f[0]} FOREIGN KEY ({$f[1]}) REFERENCES {$f[2]}(id) ON DELETE $rule;", array_keys(FKS), FKS));
$catalog = fn () => collect(DB::select("select conname, pg_get_constraintdef(oid) def, confupdtype, confmatchtype, condeferrable, condeferred, convalidated from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace order by conname"))->map(fn ($r) => (array) $r)->keyBy('conname')->all();
$rules = fn () => collect($catalog())->only(array_column(FKS, 0))->map(fn ($c) => substr($c['def'], strrpos($c['def'], 'ON DELETE ') + 10))->all();
$tables = ['users', 'inquiries', 'vendor_quotations', 'quotations', 'purchase_orders', 'job_sheets', 'outbound_pos', 'delivery_orders', 'invoices', 'receipts', 'vendors'];
$counts = fn () => collect($tables)->mapWithKeys(fn ($t) => [$t => DB::table($t)->count()])->all();

$baseline = $catalog();
if (array_values($rules()) !== ['CASCADE', 'CASCADE', 'CASCADE', 'CASCADE']) {
    fwrite(STDERR, "Baseline test DB bukan CASCADE untuk keempat FK; hentikan.\n");
    exit(1);
}
register_shutdown_function(function () use ($rules, $ddl) {
    if (array_values($rules()) !== ['CASCADE', 'CASCADE', 'CASCADE', 'CASCADE']) {
        DB::unprepared("BEGIN; {$ddl('CASCADE')} COMMIT;"); // never leave the test DB half-way
    }
});
$report = ['baseline_rules' => $rules()];
$checks = [];
$check = function (string $name, bool $ok, mixed $detail = null) use (&$checks) {
    $checks[] = ['check' => $name, 'pass' => $ok, 'detail' => $detail];
};

// ── Shared fixture: completed/outhouse job sheet with paid vendor PO, DO, paid invoice + receipt; plus a pending job sheet without documents ──
$build = function () {
    fixture(true);
    DB::table('vendors')->where('name', 'Vendor CP8D')->delete();
    $now = now();
    $jsId = DB::table('job_sheets')->value('id');
    $invoiceId = DB::table('invoices')->value('id');
    DB::table('job_sheets')->where('id', $jsId)->update(['execution_type' => 'outhouse']);
    DB::table('invoices')->where('id', $invoiceId)->update(['status' => 'paid']);
    $vendor = DB::table('vendors')->insertGetId(['name' => 'Vendor CP8D', 'created_at' => $now, 'updated_at' => $now]);
    DB::table('outbound_pos')->insert(['job_sheet_id' => $jsId, 'vendor_id' => $vendor, 'po_number' => 'POV-8D', 'status' => 'completed', 'amount' => 1, 'payment_status' => 'paid', 'created_at' => $now, 'updated_at' => $now]);
    DB::table('receipts')->insert(['invoice_id' => $invoiceId, 'received_from' => 'PT Uji', 'amount' => '1110000.00', 'amount_text' => 'Satu Juta Seratus Sepuluh Ribu Rupiah', 'payment_for' => 'Pelunasan', 'payment_method' => 'Transfer', 'created_at' => $now, 'updated_at' => $now]);
    $poId = DB::table('purchase_orders')->value('id');
    $mk = fn (string $s) => DB::table('job_sheets')->insertGetId(['po_id' => $poId, 'job_sheet_number' => 'JS-8D-'.uniqid(), 'execution_type' => 'inhouse', 'status' => $s, 'delivery_date' => '2026-12-09', 'created_at' => $now, 'updated_at' => $now]);
    foreach (['dpb.8d@polman.test' => User::ROLE_STAFF_DPB, 'log.8d@polman.test' => User::ROLE_STAFF_LOGISTIK] as $email => $role) {
        User::firstOrCreate(['email' => $email], ['name' => $role, 'password' => bcrypt('x'), 'role' => $role]);
    }

    return [$jsId, $invoiceId, $vendor, $poId, $mk];
};

// ══ Phase A: sequential, inside one rolled-back transaction ══
[$jsId, $invoiceId, $vendor, $poId, $mk] = $build();
$before = $counts();
DB::beginTransaction();
try {
    DB::unprepared($ddl('RESTRICT'));
    $report['phase_a_rules'] = $rules();
    $check('A0 keempat FK RESTRICT di dalam transaksi; atribut lain identik', array_values($rules()) === ['RESTRICT', 'RESTRICT', 'RESTRICT', 'RESTRICT']
        && collect(array_column(FKS, 0))->every(fn ($n) => array_diff_key($catalog()[$n], ['def' => 1]) == array_diff_key($baseline[$n], ['def' => 1]))
        && collect($catalog())->except(array_column(FKS, 0))->all() == collect($baseline)->except(array_column(FKS, 0))->all());

    $try = function (callable $fn) use ($counts) {
        DB::statement('savepoint s');
        $c0 = $counts();
        try {
            $note = $fn();
            $state = null;
            $c1 = $counts();
            $removed = collect($c0)->map(fn ($n, $t) => $n - $c1[$t])->filter()->all();
        } catch (QueryException $e) {
            $state = $e->errorInfo[0] ?? 'unknown';
            $note = null;
            DB::statement('rollback to savepoint s'); // the failed statement aborted the transaction
            $c1 = $counts();
            $removed = collect($c0)->map(fn ($n, $t) => $n - $c1[$t])->filter()->all();
        }
        DB::statement('rollback to savepoint s');

        return ['sqlstate' => $state, 'removed' => $removed, 'note' => $note];
    };
    $m = [];
    $m['1 invoice dengan kuitansi (SQL)'] = $try(fn () => DB::delete('delete from invoices where id = ?', [$invoiceId]));
    $m['1b invoice dengan kuitansi (Eloquent)'] = $try(fn () => Invoice::findOrFail($invoiceId)->delete());
    $onlyChild = function (string $child) use ($try, $mk, $vendor) {
        return $try(function () use ($child, $mk, $vendor) {
            $j = $mk('completed');
            match ($child) {
                'invoice' => DB::table('invoices')->insert(['job_sheet_id' => $j, 'invoice_number' => 'Inv-8D-'.uniqid(), 'date' => '2026-12-09', 'products' => '[]', 'sub_total' => 0, 'down_payment' => 0, 'discount' => 0, 'dpp' => 0, 'tax_ppn' => 0, 'shipping_cost' => 0, 'grand_total' => 0, 'amount' => 0, 'status' => 'unpaid', 'created_at' => now(), 'updated_at' => now()]),
                'outbound_po' => DB::table('outbound_pos')->insert(['job_sheet_id' => $j, 'vendor_id' => $vendor, 'po_number' => 'POV-8D-'.uniqid(), 'status' => 'pending', 'amount' => 1, 'payment_status' => 'unpaid', 'created_at' => now(), 'updated_at' => now()]),
                'do' => DB::table('delivery_orders')->insert(['job_sheet_id' => $j, 'do_number' => 'DO-8D-'.uniqid(), 'delivery_date' => '2026-12-09', 'status' => 'delivered', 'quantity' => '1', 'description' => 'uji', 'created_at' => now(), 'updated_at' => now()]),
            };
            DB::delete('delete from job_sheets where id = ?', [$j]);
        });
    };
    $m['2 Job Sheet hanya dengan invoice (SQL)'] = $onlyChild('invoice');
    $m['3 Job Sheet hanya dengan PO Vendor (SQL)'] = $onlyChild('outbound_po');
    $m['4 Job Sheet hanya dengan DO (SQL)'] = $onlyChild('do');
    $m['5 Job Sheet dengan semua dokumen, completed/paid (SQL)'] = $try(fn () => DB::delete('delete from job_sheets where id = ?', [$jsId]));
    $m['5b Job Sheet dengan semua dokumen (Eloquent)'] = $try(fn () => JobSheet::findOrFail($jsId)->delete());
    $m['6 hulu: PO customer dengan rantai berdokumen (SQL)'] = $try(fn () => DB::delete('delete from purchase_orders where id = ?', [$poId]));
    $m['6b hulu: akun customer dengan rantai berdokumen (SQL)'] = $try(fn () => DB::delete('delete from users where role = ?', [User::ROLE_CUSTOMER]));
    $m['7 kuitansi saja (anak, SQL)'] = $try(fn () => DB::delete('delete from receipts'));
    $m['8 invoice tanpa kuitansi (SQL)'] = $try(function () use ($invoiceId) {
        DB::delete('delete from receipts');

        return DB::delete('delete from invoices where id = ?', [$invoiceId]);
    });
    $m['9 Job Sheet pending tanpa dokumen (SQL)'] = $try(fn () => DB::delete('delete from job_sheets where id = ?', [$mk('pending')]));
    $m['10 insert/update normal (invoice/kuitansi/PO Vendor/DO + status)'] = $try(function () use ($mk, $vendor, $jsId, $invoiceId) {
        $j = $mk('completed');
        $inv = DB::table('invoices')->insertGetId(['job_sheet_id' => $j, 'invoice_number' => 'Inv-8D-N', 'date' => '2026-12-09', 'products' => '[]', 'sub_total' => 0, 'down_payment' => 0, 'discount' => 0, 'dpp' => 0, 'tax_ppn' => 0, 'shipping_cost' => 0, 'grand_total' => 0, 'amount' => 0, 'status' => 'unpaid', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('receipts')->insert(['invoice_id' => $inv, 'received_from' => 'x', 'amount' => 0, 'amount_text' => 'x', 'payment_for' => 'x', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('outbound_pos')->insert(['job_sheet_id' => $j, 'vendor_id' => $vendor, 'po_number' => 'POV-8D-N', 'status' => 'pending', 'amount' => 1, 'payment_status' => 'unpaid', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('delivery_orders')->insert(['job_sheet_id' => $j, 'do_number' => 'DO-8D-N', 'delivery_date' => '2026-12-09', 'status' => 'delivered', 'quantity' => '1', 'description' => 'uji', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('invoices')->where('id', $invoiceId)->update(['status' => 'paid']);
        DB::table('outbound_pos')->where('job_sheet_id', $jsId)->update(['payment_status' => 'paid', 'status' => 'completed']);
        DB::table('job_sheets')->where('id', $j)->update(['status' => 'completed', 'pic' => 'Uji']);

        return 'ok';
    });
    $m['11 pindah anak ke Job Sheet tidak ada (update FK)'] = $try(fn () => DB::table('delivery_orders')->limit(1)->update(['job_sheet_id' => 999999]));

    // Controller paths
    $call = function (callable $fn) use ($app) {
        $r = Request::create('/', 'DELETE');
        $r->setLaravelSession($session = $app['session']->driver('array'));
        $session->flush();
        $app->instance('request', $r);
        Auth::setUser(User::where('email', 'dpb.8d@polman.test')->firstOrFail());
        $fn();

        return $session->get('status') ?: 'error: '.$session->get('error');
    };
    $m['12 controller destroy Job Sheet completed berdokumen'] = $try(fn () => $call(fn () => app(DpbJobSheetController::class)->destroy(JobSheet::findOrFail($jsId))));
    $m['13 controller destroy Job Sheet pending tanpa dokumen'] = $try(fn () => $call(fn () => app(DpbJobSheetController::class)->destroy(JobSheet::findOrFail($mk('pending')))));
    $report['phase_a'] = $m;

    $isRestrict = fn ($k) => $m[$k]['sqlstate'] === '23001' && $m[$k]['removed'] === [];
    $check('A1 invoice berkuitansi ditolak 23001 (SQL & Eloquent)', $isRestrict('1 invoice dengan kuitansi (SQL)') && $isRestrict('1b invoice dengan kuitansi (Eloquent)'));
    $check('A2–A4 Job Sheet dengan invoice / PO Vendor / DO ditolak 23001', $isRestrict('2 Job Sheet hanya dengan invoice (SQL)') && $isRestrict('3 Job Sheet hanya dengan PO Vendor (SQL)') && $isRestrict('4 Job Sheet hanya dengan DO (SQL)'));
    $check('A5 Job Sheet completed dengan semua dokumen paid ditolak 23001 (SQL & Eloquent)', $isRestrict('5 Job Sheet dengan semua dokumen, completed/paid (SQL)') && $isRestrict('5b Job Sheet dengan semua dokumen (Eloquent)'));
    $check('A6 hapus hulu (PO customer, akun customer) ikut ditolak karena rantai berdokumen', $isRestrict('6 hulu: PO customer dengan rantai berdokumen (SQL)') && $isRestrict('6b hulu: akun customer dengan rantai berdokumen (SQL)'));
    $check('A7 hapus dokumen anak tetap diizinkan (kuitansi; invoice tanpa kuitansi)', $m['7 kuitansi saja (anak, SQL)']['sqlstate'] === null && $m['8 invoice tanpa kuitansi (SQL)']['sqlstate'] === null);
    // created and deleted inside the same savepoint → net row change 0; the DELETE itself must report 1 row
    $check('A8 Job Sheet pending tanpa dokumen tetap dapat dihapus', $m['9 Job Sheet pending tanpa dokumen (SQL)']['sqlstate'] === null && $m['9 Job Sheet pending tanpa dokumen (SQL)']['note'] === 1);
    $check('A9 insert/update normal tidak terdampak', $m['10 insert/update normal (invoice/kuitansi/PO Vendor/DO + status)']['note'] === 'ok');
    $check('A10 update FK ke induk tidak ada tetap 23503', $m['11 pindah anak ke Job Sheet tidak ada (update FK)']['sqlstate'] === '23503');
    $check('A11 controller: completed ditolak pesan aplikasi; pending tanpa dokumen terhapus', str_starts_with((string) $m['12 controller destroy Job Sheet completed berdokumen']['note'], 'error: Hanya Job Sheet dengan status Pending')
        && $m['13 controller destroy Job Sheet pending tanpa dokumen']['note'] === 'Job Sheet berhasil dihapus secara permanen.');
} finally {
    DB::rollBack();
}
$check('A12 rollback: keempat FK kembali CASCADE identik baseline; data identik', $catalog() == $baseline && $counts() === $before);

// ══ Phase B: committed DDL on the test DB, real parallel connections, existing harnesses ══
$cfg = config('database.connections.pgsql');
$raw = fn () => new PDO("pgsql:host={$cfg['host']};port={$cfg['port']};dbname={$cfg['database']}", $cfg['username'], $cfg['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$waitLock = function (string $appName): bool {
    $deadline = microtime(true) + 15;
    do {
        if ((int) DB::selectOne('select count(*) n from pg_stat_activity where application_name = ? and wait_event_type = ?', [$appName, 'Lock'])->n > 0) {
            return true;
        }
        usleep(20000);
    } while (microtime(true) < $deadline);

    return false;
};
$sub = function (array $args) {
    $p = proc_open(array_merge([PHP_BINARY], $args), [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);

    return [$p, $pipes];
};
$collect = function (array $w): string {
    [$p, $pipes] = $w;
    $o = trim(stream_get_contents($pipes[1])).trim(stream_get_contents($pipes[2]));
    proc_close($p);

    return $o;
};

DB::unprepared("BEGIN; SET LOCAL lock_timeout = '5s'; {$ddl('RESTRICT')} COMMIT;");
$check('B0 DDL RESTRICT ter-commit di test DB', array_values($rules()) === ['RESTRICT', 'RESTRICT', 'RESTRICT', 'RESTRICT']);
try {
    // B1: invoice insert held uncommitted; a parallel raw DELETE of the job sheet waits, then fails 23001 (CASCADE would delete both)
    [$jsId, $invoiceId, $vendor, $poId, $mk] = $build();
    $j = $mk('completed');
    $ins = $raw();
    $ins->beginTransaction();
    $ins->exec("insert into invoices (job_sheet_id, invoice_number, date, products, sub_total, down_payment, discount, dpp, tax_ppn, shipping_cost, grand_total, amount, status, created_at, updated_at) values ($j, 'Inv-8D-P', '2026-12-09', '[]', 0, 0, 0, 0, 0, 0, 0, 0, 'unpaid', now(), now())");
    $del = $sub(['-r', 'require "'.__DIR__.'/bootstrap.php"; Illuminate\Support\Facades\DB::statement("SET application_name = \'cp8d-del\'"); try { Illuminate\Support\Facades\DB::delete("delete from job_sheets where id = '.$j.'"); echo "deleted"; } catch (Illuminate\Database\QueryException $e) { echo $e->errorInfo[0]; }']);
    $blocked = $waitLock('cp8d-del');
    $ins->commit();
    $r1 = $collect($del);
    $check('B1 paralel: insert invoice ditahan → DELETE Job Sheet menunggu lalu 23001; invoice & Job Sheet tetap', $blocked && $r1 === '23001' && DB::table('invoices')->where('job_sheet_id', $j)->exists(), ['blocked' => $blocked, 'delete' => $r1]);

    // B2: DELETE of a pending job sheet without documents held; real DO request (CP8C) waits, then gets the controlled rejection
    $j2 = $mk('completed');
    $d = $raw();
    $d->beginTransaction();
    $d->exec("delete from job_sheets where id = $j2");
    $doW = $sub([__DIR__.'/do-worker.php', (string) $j2, 'DO-8D-P']);
    $blocked2 = $waitLock('cp8c-do-worker');
    $d->commit();
    $r2 = json_decode($collect($doW), true)['result'] ?? '';
    $check('B2 paralel: DELETE Job Sheet ditahan → request DO menunggu lalu ditolak terkontrol (tanpa 500)', $blocked2 && str_starts_with($r2, 'rejected: Job Sheet sudah tidak tersedia.'), ['blocked' => $blocked2, 'do' => $r2]);

    // B3: invoice delete held (invoice without receipt) vs. receipt insert → insert waits, then 23503 (no orphan)
    $j3 = $mk('completed');
    $inv3 = DB::table('invoices')->insertGetId(['job_sheet_id' => $j3, 'invoice_number' => 'Inv-8D-R', 'date' => '2026-12-09', 'products' => '[]', 'sub_total' => 0, 'down_payment' => 0, 'discount' => 0, 'dpp' => 0, 'tax_ppn' => 0, 'shipping_cost' => 0, 'grand_total' => 0, 'amount' => 0, 'status' => 'pending_verification', 'created_at' => now(), 'updated_at' => now()]);
    $d3 = $raw();
    $d3->beginTransaction();
    $d3->exec("delete from invoices where id = $inv3");
    $rc = $sub(['-r', 'require "'.__DIR__.'/bootstrap.php"; Illuminate\Support\Facades\DB::statement("SET application_name = \'cp8d-rcpt\'"); try { Illuminate\Support\Facades\DB::table("receipts")->insert(["invoice_id" => '.$inv3.', "received_from" => "x", "amount" => 0, "amount_text" => "x", "payment_for" => "x"]); echo "inserted"; } catch (Illuminate\Database\QueryException $e) { echo $e->errorInfo[0]; }']);
    $blocked3 = $waitLock('cp8d-rcpt');
    $d3->commit();
    $r3 = $collect($rc);
    $check('B3 paralel: DELETE invoice ditahan → insert kuitansi menunggu lalu 23503 (tanpa yatim; sama seperti CASCADE)', $blocked3 && $r3 === '23503' && ! DB::table('receipts')->where('invoice_id', $inv3)->exists(), ['blocked' => $blocked3, 'receipt' => $r3]);

    // B4: existing harnesses against committed RESTRICT (workflow & concurrency unaffected)
    foreach (['run.php' => 'concurrency', 'delete-race.php' => 'delete race 8B', 'do-race.php' => 'DO race 8C', 'precision-persistence.php' => 'precision'] as $script => $label) {
        $out = $collect($sub([__DIR__."/$script"]));
        $last = trim(substr($out, strrpos(rtrim($out), "\n") ?: 0));
        $report['phase_b_harness'][$label] = $last;
        $check("B4 harness $label lulus dengan RESTRICT", (bool) preg_match('/^(\d+)\/\1 /', $last), $last);
    }
} finally {
    fixture(false);
    DB::table('vendors')->where('name', 'Vendor CP8D')->delete();
    DB::table('users')->whereIn('email', ['dpb.8d@polman.test', 'log.8d@polman.test'])->delete();
    DB::unprepared("BEGIN; SET LOCAL lock_timeout = '5s'; {$ddl('CASCADE')} COMMIT;");
}
$check('B5 CASCADE dipulihkan; seluruh katalog FK identik baseline', $catalog() == $baseline, $rules());

$report['checks'] = $checks;
file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-finance-restrict-verify.json', json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
foreach ($report['phase_a'] as $k => $v) {
    echo str_pad($k, 66).' → '.($v['sqlstate'] ? "DITOLAK {$v['sqlstate']}" : 'OK').' '.json_encode(['removed' => $v['removed'], 'note' => $v['note']], JSON_UNESCAPED_UNICODE)."\n";
}
$pass = 0;
foreach ($checks as $c) {
    $pass += $c['pass'] ? 1 : 0;
    echo ($c['pass'] ? 'PASS ' : 'FAIL ').$c['check'].($c['detail'] !== null ? '  '.json_encode($c['detail'], JSON_UNESCAPED_UNICODE) : '')."\n";
}
echo "{$pass}/".count($checks)." pemeriksaan lulus\n";
exit($pass === count($checks) ? 0 : 1);
