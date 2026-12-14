<?php

/*
 * Phase 9 · Checkpoint 9A (AUDIT/DESIGN + ISOLATED VERIFICATION) — the five upstream FKs, on the isolated
 * PostgreSQL database `production_management_test` only (guarded in bootstrap.php).
 *
 * Configurations (all applied as temporary DDL):
 *   CURRENT       = development today: vendor ×2 + document ×4 RESTRICT, upstream ×5 CASCADE
 *   PROPOSED      = CURRENT + all five upstream FKs RESTRICT
 *   PROPOSED_VQC  = PROPOSED but vendor_quotations.inquiry_id stays CASCADE (option A of §8)
 * Phase A: deletion matrix per configuration inside ONE rolled-back transaction (savepoint per case).
 * Phase B: PROPOSED committed briefly; deterministic parallel races + existing harnesses; then the test-DB
 *          baseline (all 11 FKs CASCADE) is restored and compared. A shutdown hook restores it if the script dies.
 *
 * Run: php tests/Concurrency/pgsql/upstream-restrict-verify.php → evidence/phase-9/pgsql-upstream-restrict-verify.json
 */

use App\Http\Controllers\DpbInquiryController;
use App\Http\Controllers\DpbJobSheetController;
use App\Http\Controllers\DpbQuotationController;
use App\Http\Controllers\ProfileController;
use App\Models\Inquiry;
use App\Models\JobSheet;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

$app = require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';
config(['session.driver' => 'array', 'cache.default' => 'array']);

// name => [table, column, parent]
const FKS = [
    'outbound_pos_vendor_id_foreign' => ['outbound_pos', 'vendor_id', 'vendors'],
    'vendor_quotations_vendor_id_foreign' => ['vendor_quotations', 'vendor_id', 'vendors'],
    'receipts_invoice_id_foreign' => ['receipts', 'invoice_id', 'invoices'],
    'invoices_job_sheet_id_foreign' => ['invoices', 'job_sheet_id', 'job_sheets'],
    'outbound_pos_job_sheet_id_foreign' => ['outbound_pos', 'job_sheet_id', 'job_sheets'],
    'delivery_orders_job_sheet_id_foreign' => ['delivery_orders', 'job_sheet_id', 'job_sheets'],
    'inquiries_customer_id_foreign' => ['inquiries', 'customer_id', 'users'],
    'quotations_inquiry_id_foreign' => ['quotations', 'inquiry_id', 'inquiries'],
    'vendor_quotations_inquiry_id_foreign' => ['vendor_quotations', 'inquiry_id', 'inquiries'],
    'purchase_orders_quotation_id_foreign' => ['purchase_orders', 'quotation_id', 'quotations'],
    'job_sheets_po_id_foreign' => ['job_sheets', 'po_id', 'purchase_orders'],
];
const UPSTREAM = ['inquiries_customer_id_foreign', 'quotations_inquiry_id_foreign', 'vendor_quotations_inquiry_id_foreign', 'purchase_orders_quotation_id_foreign', 'job_sheets_po_id_foreign'];
$restrictSet = [
    'CURRENT' => array_slice(array_keys(FKS), 0, 6),
    'PROPOSED' => array_keys(FKS),
    'PROPOSED_VQC' => array_values(array_diff(array_keys(FKS), ['vendor_quotations_inquiry_id_foreign'])),
    'BASELINE_TEST' => [],
];
$ddl = fn (array $restrict) => implode("\n", array_map(fn ($n, $f) => "ALTER TABLE {$f[0]} DROP CONSTRAINT $n, ADD CONSTRAINT $n FOREIGN KEY ({$f[1]}) REFERENCES {$f[2]}(id) ON DELETE ".(in_array($n, $restrict, true) ? 'RESTRICT' : 'CASCADE').';', array_keys(FKS), FKS));
$catalog = fn () => collect(DB::select("select conname, pg_get_constraintdef(oid) def, confupdtype, confmatchtype, condeferrable, convalidated from pg_constraint where connamespace = 'public'::regnamespace order by conname"))->map(fn ($r) => (array) $r)->keyBy('conname')->all();
$rules = fn () => collect($catalog())->only(array_keys(FKS))->map(fn ($c) => substr($c['def'], strrpos($c['def'], ' ') + 1))->all();
$tables = ['users', 'inquiries', 'vendor_quotations', 'quotations', 'purchase_orders', 'job_sheets', 'outbound_pos', 'delivery_orders', 'invoices', 'receipts', 'vendors'];
$counts = fn () => collect($tables)->mapWithKeys(fn ($t) => [$t => DB::table($t)->count()])->all();

$baseline = $catalog();
if (array_unique(array_values($rules())) !== ['CASCADE']) {
    fwrite(STDERR, "Baseline test DB bukan 11 FK CASCADE; hentikan.\n");
    exit(1);
}
register_shutdown_function(function () use ($rules, $ddl) {
    if (array_unique(array_values($rules())) !== ['CASCADE']) {
        DB::unprepared('BEGIN; '.$ddl([]).' COMMIT;');
    }
});
$report = [];
$checks = [];
$check = function (string $name, bool $ok, mixed $detail = null) use (&$checks) {
    $checks[] = ['check' => $name, 'pass' => $ok, 'detail' => $detail];
};

// ── Fixture builders (test DB only) ──
$now = fn () => now();
$customer = fn (string $tag) => User::create(['name' => "Customer $tag", 'email' => "c9a.$tag.".uniqid().'@polman.test', 'password' => bcrypt('x'), 'role' => User::ROLE_CUSTOMER])->id;
$inquiry = fn (int $cust, string $status = 'pending') => DB::table('inquiries')->insertGetId(['customer_id' => $cust, 'document_number' => 'RFQ-9A-'.uniqid(), 'request_type' => 'Produksi Rekayasa', 'description' => 'uji', 'details' => '[]', 'feasibility_status' => $status, 'created_at' => now(), 'updated_at' => now()]);
$quotation = fn (int $inq, string $status) => DB::table('quotations')->insertGetId(['inquiry_id' => $inq, 'quotation_number' => 'Q-9A-'.uniqid(), 'products' => '[]', 'total_amount' => 10, 'status' => $status, 'created_at' => now(), 'updated_at' => now()]);
$po = fn (int $q) => DB::table('purchase_orders')->insertGetId(['quotation_id' => $q, 'po_number' => 'PO-9A-'.uniqid(), 'issued_date' => '2026-12-09', 'created_at' => now(), 'updated_at' => now()]);
$js = fn (int $p, string $status = 'pending') => DB::table('job_sheets')->insertGetId(['po_id' => $p, 'job_sheet_number' => 'JS-9A-'.uniqid(), 'execution_type' => 'outhouse', 'status' => $status, 'delivery_date' => '2026-12-09', 'created_at' => now(), 'updated_at' => now()]);
$vendorId = fn () => DB::table('vendors')->where('name', 'Vendor 9A')->value('id') ?? DB::table('vendors')->insertGetId(['name' => 'Vendor 9A', 'created_at' => now(), 'updated_at' => now()]);
$vq = fn (int $inq) => DB::table('vendor_quotations')->insertGetId(['inquiry_id' => $inq, 'vendor_id' => $vendorId(), 'amount' => 1, 'status' => 'pending', 'created_at' => now(), 'updated_at' => now()]);
$docs = function (int $j) use ($vendorId) {
    $inv = DB::table('invoices')->insertGetId(['job_sheet_id' => $j, 'invoice_number' => 'Inv-9A-'.uniqid(), 'date' => '2026-12-09', 'products' => '[]', 'sub_total' => 0, 'down_payment' => 0, 'discount' => 0, 'dpp' => 0, 'tax_ppn' => 0, 'shipping_cost' => 0, 'grand_total' => 0, 'amount' => 0, 'status' => 'paid', 'created_at' => now(), 'updated_at' => now()]);
    DB::table('receipts')->insert(['invoice_id' => $inv, 'received_from' => 'x', 'amount' => 0, 'amount_text' => 'x', 'payment_for' => 'x', 'created_at' => now(), 'updated_at' => now()]);
    DB::table('outbound_pos')->insert(['job_sheet_id' => $j, 'vendor_id' => $vendorId(), 'po_number' => 'POV-9A-'.uniqid(), 'status' => 'completed', 'amount' => 1, 'payment_status' => 'paid', 'created_at' => now(), 'updated_at' => now()]);
    DB::table('delivery_orders')->insert(['job_sheet_id' => $j, 'do_number' => 'DO-9A-'.uniqid(), 'delivery_date' => '2026-12-09', 'status' => 'delivered', 'quantity' => '1', 'description' => 'uji', 'created_at' => now(), 'updated_at' => now()]);
};
$staff = fn (string $role) => User::firstOrCreate(['email' => "$role.9a@polman.test"], ['name' => $role, 'password' => bcrypt('x'), 'role' => $role]);
$call = function (callable $fn, ?User $as) use ($app) {
    $r = Request::create('/', 'DELETE', ['password' => 'x']);
    $r->setLaravelSession($session = $app['session']->driver('array'));
    $session->flush();
    $app->instance('request', $r);
    Auth::forgetGuards();
    if ($as) {
        Auth::setUser($as);
        $r->setUserResolver(fn () => $as);
    }
    try {
        $fn($r);

        return $session->get('status') ? 'deleted: '.$session->get('status') : ($session->get('error') ? 'rejected: '.$session->get('error') : 'deleted');
    } catch (ValidationException $e) {
        return 'rejected: '.implode(' ', array_merge(...array_values($e->errors())));
    } catch (QueryException $e) {
        throw $e;
    } catch (Throwable $e) {
        return 'exception_500: '.class_basename($e);
    }
};

// ══ Phase A ══
fixture(false);
$staff(User::ROLE_STAFF_DPB);
$before = $counts();
DB::beginTransaction();
try {
    $try = function (callable $fn) use ($counts) {
        DB::statement('savepoint s');
        $c0 = $counts();
        try {
            $note = $fn();
            $state = null;
        } catch (QueryException $e) {
            $state = $e->errorInfo[0] ?? 'unknown';
            $note = null;
            DB::statement('rollback to savepoint s');
            DB::statement('savepoint s');
        }
        $c1 = $counts();
        DB::statement('rollback to savepoint s');

        return ['sqlstate' => $state, 'note' => $note, 'delta' => collect($c1)->map(fn ($n, $t) => $n - $c0[$t])->filter()->all()];
    };
    $scenarios = [
        'A pelanggan tanpa transaksi (SQL)' => function () use ($customer) { $c = $customer('a'); return DB::delete('delete from users where id = ?', [$c]); },
        'A2 pelanggan tanpa transaksi (Eloquent)' => function () use ($customer) { $c = $customer('a2'); return User::findOrFail($c)->delete(); },
        'B pelanggan dengan Inquiry (SQL)' => function () use ($customer, $inquiry) { $c = $customer('b'); $inquiry($c); return DB::delete('delete from users where id = ?', [$c]); },
        'B2 pelanggan dengan Inquiry (Eloquent)' => function () use ($customer, $inquiry) { $c = $customer('b2'); $inquiry($c); return User::findOrFail($c)->delete(); },
        'C Inquiry tanpa Quotation (SQL)' => function () use ($customer, $inquiry) { $i = $inquiry($customer('c')); return DB::delete('delete from inquiries where id = ?', [$i]); },
        'D Inquiry dengan Quotation (SQL)' => function () use ($customer, $inquiry, $quotation) { $i = $inquiry($customer('d')); $quotation($i, 'pending_customer_approval'); return DB::delete('delete from inquiries where id = ?', [$i]); },
        'D2 Inquiry dengan Quotation (Eloquent)' => function () use ($customer, $inquiry, $quotation) { $i = $inquiry($customer('d2')); $quotation($i, 'pending_customer_approval'); return Inquiry::findOrFail($i)->delete(); },
        'E Inquiry dengan Vendor Quotation saja (SQL)' => function () use ($customer, $inquiry, $vq) { $i = $inquiry($customer('e'), 'feasible_outhouse'); $vq($i); return DB::delete('delete from inquiries where id = ?', [$i]); },
        'F Quotation rejected tanpa PO (SQL)' => function () use ($customer, $inquiry, $quotation) { $q = $quotation($inquiry($customer('f')), 'rejected'); return DB::delete('delete from quotations where id = ?', [$q]); },
        'G Quotation dengan PO (SQL)' => function () use ($customer, $inquiry, $quotation, $po) { $q = $quotation($inquiry($customer('g')), 'approved'); $po($q); return DB::delete('delete from quotations where id = ?', [$q]); },
        'G2 Quotation dengan PO (Eloquent)' => function () use ($customer, $inquiry, $quotation, $po) { $q = $quotation($inquiry($customer('g2')), 'approved'); $po($q); return Quotation::findOrFail($q)->delete(); },
        'H PO dengan Job Sheet (SQL)' => function () use ($customer, $inquiry, $quotation, $po, $js) { $p = $po($quotation($inquiry($customer('h')), 'approved')); $js($p); return DB::delete('delete from purchase_orders where id = ?', [$p]); },
        'H2 PO dengan Job Sheet (Eloquent)' => function () use ($customer, $inquiry, $quotation, $po, $js) { $p = $po($quotation($inquiry($customer('h2')), 'approved')); $js($p); return PurchaseOrder::findOrFail($p)->delete(); },
        'I Job Sheet tanpa dokumen (SQL)' => function () use ($customer, $inquiry, $quotation, $po, $js) { $j = $js($po($quotation($inquiry($customer('i')), 'approved'))); return DB::delete('delete from job_sheets where id = ?', [$j]); },
        'J rantai berdokumen: hapus pelanggan (SQL)' => function () use ($customer, $inquiry, $quotation, $po, $js, $docs) { $c = $customer('j'); $docs($js($po($quotation($inquiry($c), 'approved')), 'completed')); return DB::delete('delete from users where id = ?', [$c]); },
        'J2 rantai berdokumen: hapus Inquiry (SQL)' => function () use ($customer, $inquiry, $quotation, $po, $js, $docs) { $i = $inquiry($customer('j2')); $docs($js($po($quotation($i, 'approved')), 'completed')); return DB::delete('delete from inquiries where id = ?', [$i]); },
        'J3 rantai berdokumen: hapus PO (Eloquent)' => function () use ($customer, $inquiry, $quotation, $po, $js, $docs) { $p = $po($quotation($inquiry($customer('j3')), 'approved')); $docs($js($p, 'completed')); return PurchaseOrder::findOrFail($p)->delete(); },
        'L1 endpoint Profile: akun tanpa Inquiry' => function () use ($customer, $call) { $u = User::findOrFail($customer('l1')); return $call(fn ($r) => app(ProfileController::class)->destroy($r), $u); },
        'L2 endpoint Profile: akun dengan Inquiry (R4)' => function () use ($customer, $inquiry, $call) { $u = User::findOrFail($customer('l2')); $inquiry($u->id); return $call(fn ($r) => app(ProfileController::class)->destroy($r), $u); },
        'L3 endpoint Inquiry: pending tanpa Quotation (R2)' => function () use ($customer, $inquiry, $call, $staff) { $i = $inquiry($customer('l3')); return $call(fn () => app(DpbInquiryController::class)->destroy(Inquiry::findOrFail($i)), $staff(User::ROLE_STAFF_DPB)); },
        'L4 endpoint Inquiry: dengan Quotation (R2)' => function () use ($customer, $inquiry, $quotation, $call, $staff) { $i = $inquiry($customer('l4')); $quotation($i, 'rejected'); return $call(fn () => app(DpbInquiryController::class)->destroy(Inquiry::findOrFail($i)), $staff(User::ROLE_STAFF_DPB)); },
        'L5 endpoint Inquiry: rejected dengan Vendor Quotation (R2)' => function () use ($customer, $inquiry, $vq, $call, $staff) { $i = $inquiry($customer('l5'), 'rejected'); $vq($i); return $call(fn () => app(DpbInquiryController::class)->destroy(Inquiry::findOrFail($i)), $staff(User::ROLE_STAFF_DPB)); },
        'L6 endpoint Quotation: rejected tanpa PO (8B)' => function () use ($customer, $inquiry, $quotation, $call, $staff) { $q = $quotation($inquiry($customer('l6')), 'rejected'); return $call(fn () => app(DpbQuotationController::class)->destroy(Quotation::findOrFail($q)), $staff(User::ROLE_STAFF_DPB)); },
        'L7 endpoint Quotation: dengan PO (8B)' => function () use ($customer, $inquiry, $quotation, $po, $call, $staff) { $q = $quotation($inquiry($customer('l7')), 'approved'); $po($q); return $call(fn () => app(DpbQuotationController::class)->destroy(Quotation::findOrFail($q)), $staff(User::ROLE_STAFF_DPB)); },
        'L8 endpoint Job Sheet: pending tanpa dokumen (8B)' => function () use ($customer, $inquiry, $quotation, $po, $js, $call, $staff) { $j = $js($po($quotation($inquiry($customer('l8')), 'approved'))); return $call(fn () => app(DpbJobSheetController::class)->destroy(JobSheet::findOrFail($j)), $staff(User::ROLE_STAFF_DPB)); },
        'M insert/update normal' => function () use ($customer, $inquiry, $quotation, $po, $js, $vq) {
            $i = $inquiry($customer('m'), 'feasible_outhouse');
            $vq($i);
            $q = $quotation($i, 'pending_customer_approval');
            DB::table('quotations')->where('id', $q)->update(['status' => 'approved']);
            $j = $js($po($q));
            DB::table('job_sheets')->where('id', $j)->update(['status' => 'in_progress']);
            DB::table('inquiries')->where('id', $i)->update(['description' => 'ubah']);

            return 'ok';
        },
    ];
    foreach (['CURRENT', 'PROPOSED', 'PROPOSED_VQC'] as $config) {
        DB::unprepared($ddl($restrictSet[$config]));
        foreach ($scenarios as $name => $fn) {
            if ($config === 'PROPOSED_VQC' && ! preg_match('/^(E|L5) /', $name)) {
                continue; // option A only differs on vendor_quotations.inquiry_id
            }
            $report['phase_a'][$config][$name] = $try($fn);
        }
    }
} finally {
    DB::rollBack();
}
$check('N1 Phase A rollback: katalog FK = baseline test (11 CASCADE), data identik', $catalog() == $baseline && $counts() === $before);

$A = $report['phase_a'];
// array_key_exists, not ??: a null SQLSTATE means "allowed" and must not be treated as missing
$is = fn (string $cfg, string $k, ?string $state) => isset($A[$cfg][$k]) && array_key_exists('sqlstate', $A[$cfg][$k]) && $A[$cfg][$k]['sqlstate'] === $state;
$check('A pelanggan tanpa transaksi dapat dihapus (SQL & Eloquent) di CURRENT dan PROPOSED', $is('CURRENT', 'A pelanggan tanpa transaksi (SQL)', null) && $is('PROPOSED', 'A pelanggan tanpa transaksi (SQL)', null) && $is('PROPOSED', 'A2 pelanggan tanpa transaksi (Eloquent)', null));
$check('B pelanggan dengan Inquiry: CURRENT menghapus berantai; PROPOSED 23001 (SQL & Eloquent)', $A['CURRENT']['B pelanggan dengan Inquiry (SQL)']['note'] === 1 && $is('CURRENT', 'B pelanggan dengan Inquiry (SQL)', null) && $is('PROPOSED', 'B pelanggan dengan Inquiry (SQL)', '23001') && $is('PROPOSED', 'B2 pelanggan dengan Inquiry (Eloquent)', '23001'));
$check('C Inquiry tanpa Quotation dapat dihapus di PROPOSED', $is('PROPOSED', 'C Inquiry tanpa Quotation (SQL)', null));
$check('D Inquiry dengan Quotation: PROPOSED 23001 (SQL & Eloquent)', $is('PROPOSED', 'D Inquiry dengan Quotation (SQL)', '23001') && $is('PROPOSED', 'D2 Inquiry dengan Quotation (Eloquent)', '23001'));
$check('E Inquiry dengan VQ: PROPOSED 23001; opsi A (VQ CASCADE) menghapus VQ berantai', $is('PROPOSED', 'E Inquiry dengan Vendor Quotation saja (SQL)', '23001') && $is('PROPOSED_VQC', 'E Inquiry dengan Vendor Quotation saja (SQL)', null));
$check('F Quotation rejected tanpa PO dapat dihapus di PROPOSED', $is('PROPOSED', 'F Quotation rejected tanpa PO (SQL)', null));
$check('G Quotation dengan PO: PROPOSED 23001 (SQL & Eloquent)', $is('PROPOSED', 'G Quotation dengan PO (SQL)', '23001') && $is('PROPOSED', 'G2 Quotation dengan PO (Eloquent)', '23001'));
$check('H PO dengan Job Sheet: PROPOSED 23001 (SQL & Eloquent)', $is('PROPOSED', 'H PO dengan Job Sheet (SQL)', '23001') && $is('PROPOSED', 'H2 PO dengan Job Sheet (Eloquent)', '23001'));
$check('I Job Sheet tanpa dokumen tetap dapat dihapus di PROPOSED', $is('PROPOSED', 'I Job Sheet tanpa dokumen (SQL)', null));
$check('J rantai berdokumen: 23001 di CURRENT (8E) dan PROPOSED', collect(['J rantai berdokumen: hapus pelanggan (SQL)', 'J2 rantai berdokumen: hapus Inquiry (SQL)', 'J3 rantai berdokumen: hapus PO (Eloquent)'])->every(fn ($k) => $is('CURRENT', $k, '23001') && $is('PROPOSED', $k, '23001')));
$sameEndpoint = collect(array_filter(array_keys($scenarios), fn ($k) => str_starts_with($k, 'L')))->every(fn ($k) => $A['CURRENT'][$k]['note'] === $A['PROPOSED'][$k]['note'] && $A['PROPOSED'][$k]['sqlstate'] === null && ! str_starts_with((string) $A['PROPOSED'][$k]['note'], 'exception_500'));
$check('L endpoint (R2/R4/8B): respons identik CURRENT vs PROPOSED, tanpa 500', $sameEndpoint, collect($A['PROPOSED'])->filter(fn ($v, $k) => str_starts_with($k, 'L'))->map(fn ($v) => mb_substr((string) $v['note'], 0, 60))->all());
$check('M insert/update normal berhasil di PROPOSED', $A['PROPOSED']['M insert/update normal']['note'] === 'ok');

// ══ Phase B: PROPOSED committed; deterministic parallel races; existing harnesses ══
$cfg = config('database.connections.pgsql');
$raw = fn () => new PDO("pgsql:host={$cfg['host']};port={$cfg['port']};dbname={$cfg['database']}", $cfg['username'], $cfg['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$proc = function (array $args) {
    $p = proc_open(array_merge([PHP_BINARY], $args), [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);

    return [$p, $pipes];
};
$done = function (array $w): string {
    [$p, $pipes] = $w;
    $o = trim(stream_get_contents($pipes[1])).trim(stream_get_contents($pipes[2]));
    proc_close($p);

    return (string) (json_decode($o, true)['result'] ?? $o);
};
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
$sqlWorker = fn (string $sql) => $proc(['-r', 'require "'.__DIR__.'/bootstrap.php"; Illuminate\Support\Facades\DB::statement("SET application_name = \'cp9a-sql\'"); try { $n = Illuminate\Support\Facades\DB::affectingStatement("'.$sql.'"); echo "ok:$n"; } catch (Illuminate\Database\QueryException $e) { echo $e->errorInfo[0]; }']);
$hold = function (array $stmts) use ($raw) {
    $c = $raw();
    $c->beginTransaction();
    foreach ($stmts as $s) {
        $c->exec($s);
    }

    return $c;
};
$race = function (string $name, array $held, array $worker, string $appName, callable $verify) use ($hold, $waitLock, $done, &$report) {
    $c = $hold($held);
    $w = $worker;
    $blocked = $waitLock($appName);
    $c->commit();
    $res = $done($w);
    $report['phase_b'][$name] = ['blocked' => $blocked, 'result' => $res] + $verify($res);

    return $report['phase_b'][$name];
};

DB::unprepared("BEGIN; SET LOCAL lock_timeout = '5s'; ".$ddl($restrictSet['PROPOSED']).' COMMIT;');
$check('B0 PROPOSED ter-commit di test DB (11 RESTRICT)', array_unique(array_values($rules())) === ['RESTRICT']);
try {
    fixture(false);
    $staff(User::ROLE_STAFF_DPB);
    $insQ = fn (int $i) => "insert into quotations (inquiry_id, quotation_number, products, total_amount, status, created_at, updated_at) values ($i, 'Q-9A-".uniqid()."', '[]', 1, 'pending_customer_approval', now(), now())";

    $i = $inquiry($customer('p1'));
    $x = $race('P1 insert Quotation ditahan vs DELETE Inquiry (SQL)', [$insQ($i)], $sqlWorker("delete from inquiries where id = $i"), 'cp9a-sql', fn ($r) => ['quotation_ada' => DB::table('quotations')->where('inquiry_id', $i)->exists()]);
    $check('P1 DELETE Inquiry menunggu lalu 23001; Quotation tetap', $x['blocked'] && $x['result'] === '23001' && $x['quotation_ada'], $x);

    $q = $quotation($inquiry($customer('p2')), 'pending_customer_approval');
    $x = $race('P2 approval (lock + approved + PO) ditahan vs DELETE Quotation (SQL)', ["select id from quotations where id = $q for update", "update quotations set status = 'approved' where id = $q", "insert into purchase_orders (quotation_id, po_number, issued_date, created_at, updated_at) values ($q, 'PO-9A-P2', '2026-12-09', now(), now())"],
        $sqlWorker("delete from quotations where id = $q"), 'cp9a-sql', fn ($r) => ['po_ada' => DB::table('purchase_orders')->where('quotation_id', $q)->exists()]);
    $check('P2 DELETE Quotation menunggu lalu 23001; PO tetap', $x['blocked'] && $x['result'] === '23001' && $x['po_ada'], $x);

    $p = $po($quotation($inquiry($customer('p3')), 'approved'));
    $x = $race('P3 insert Job Sheet ditahan vs DELETE PO (SQL)', ["insert into job_sheets (po_id, job_sheet_number, execution_type, status, delivery_date, created_at, updated_at) values ($p, 'JS-9A-P3', 'inhouse', 'pending', '2026-12-09', now(), now())"],
        $sqlWorker("delete from purchase_orders where id = $p"), 'cp9a-sql', fn ($r) => ['job_sheet_ada' => DB::table('job_sheets')->where('po_id', $p)->exists()]);
    $check('P3 DELETE PO menunggu lalu 23001; Job Sheet tetap', $x['blocked'] && $x['result'] === '23001' && $x['job_sheet_ada'], $x);

    $c = $customer('p4');
    $x = $race('P4 insert Inquiry ditahan vs DELETE akun (SQL)', ["insert into inquiries (customer_id, document_number, request_type, description, details, feasibility_status, created_at, updated_at) values ($c, 'RFQ-9A-P4', 'Produksi Rekayasa', 'uji', '[]', 'pending', now(), now())"],
        $sqlWorker("delete from users where id = $c"), 'cp9a-sql', fn ($r) => ['inquiry_ada' => DB::table('inquiries')->where('customer_id', $c)->exists()]);
    $check('P4 DELETE akun menunggu lalu 23001; Inquiry tetap', $x['blocked'] && $x['result'] === '23001' && $x['inquiry_ada'], $x);

    $i = $inquiry($customer('p5'), 'feasible_outhouse');
    $vid = $vendorId();
    $x = $race('P5 insert Vendor Quotation ditahan vs DELETE Inquiry (SQL)', ["insert into vendor_quotations (inquiry_id, vendor_id, amount, status, created_at, updated_at) values ($i, $vid, 1, 'pending', now(), now())"],
        $sqlWorker("delete from inquiries where id = $i"), 'cp9a-sql', fn ($r) => ['vq_ada' => DB::table('vendor_quotations')->where('inquiry_id', $i)->exists()]);
    $check('P5 DELETE Inquiry menunggu lalu 23001; Vendor Quotation tetap', $x['blocked'] && $x['result'] === '23001' && $x['vq_ada'], $x);

    $i = $inquiry($customer('p6'));
    $x = $race('P6 DELETE Inquiry (tanpa anak) ditahan vs insert Quotation', ["delete from inquiries where id = $i"], $sqlWorker($insQ($i)), 'cp9a-sql', fn ($r) => ['quotation_yatim' => DB::table('quotations')->where('inquiry_id', $i)->exists()]);
    $check('P6 insert Quotation menunggu lalu 23503; tanpa yatim (sama seperti CASCADE)', $x['blocked'] && $x['result'] === '23503' && ! $x['quotation_yatim'], $x);

    $i = $inquiry($customer('p7'));
    $x = $race('P7 insert Quotation ditahan vs endpoint hapus Inquiry (R2)', [$insQ($i)], $proc([__DIR__.'/guard-worker.php', 'inquiry', (string) $i]), 'cp9a-guard-worker', fn ($r) => ['inquiry_ada' => DB::table('inquiries')->where('id', $i)->exists()]);
    $check('P7 R2 menunggu lalu menolak dengan pesan aplikasi (tanpa 500)', $x['blocked'] && str_starts_with($x['result'], 'rejected: Inquiry ini tidak dapat dihapus') && $x['inquiry_ada'], $x);

    $c = $customer('p8');
    $x = $race('P8 insert Inquiry ditahan vs endpoint hapus akun (R4)', ["insert into inquiries (customer_id, document_number, request_type, description, details, feasibility_status, created_at, updated_at) values ($c, 'RFQ-9A-P8', 'Produksi Rekayasa', 'uji', '[]', 'pending', now(), now())"],
        $proc([__DIR__.'/guard-worker.php', 'profile', (string) $c]), 'cp9a-guard-worker', fn ($r) => ['akun_ada' => DB::table('users')->where('id', $c)->exists()]);
    $check('P8 R4 menunggu lalu menolak dengan pesan aplikasi (tanpa 500)', $x['blocked'] && str_starts_with($x['result'], 'rejected:') && $x['akun_ada'], $x);

    $check('P* tanpa deadlock (40P01) dan tanpa exception_500', ! str_contains(json_encode($report['phase_b']), '40P01') && ! str_contains(json_encode($report['phase_b']), 'exception_500'));

    foreach (['run.php' => 'concurrency', 'delete-race.php' => 'delete race 8B', 'do-race.php' => 'DO race 8C', 'precision-persistence.php' => 'precision'] as $script => $label) {
        $out = trim((string) shell_exec(escapeshellarg(PHP_BINARY).' '.escapeshellarg(__DIR__."/$script").' 2>&1'));
        $last = trim(substr($out, (strrpos($out, "\n") ?: -1) + 1));
        $report['phase_b_harness'][$label] = $last;
        $check("B harness $label lulus dengan PROPOSED", (bool) preg_match('/^(\d+)\/\1 /', $last), $last);
    }
    $int = (string) shell_exec(escapeshellarg(base_path('vendor/bin/phpunit')).' '.escapeshellarg(base_path('tests/PgsqlIntegration')).' 2>&1');
    $report['phase_b_harness']['pgsql integration'] = trim(substr(trim($int), (strrpos(trim($int), "\n") ?: -1) + 1));
    $check('B harness PgsqlIntegration lulus dengan PROPOSED', str_contains($int, '"result":"passed"') || str_contains($int, 'OK ('), $report['phase_b_harness']['pgsql integration']);
} finally {
    fixture(false);
    DB::table('vendors')->where('name', 'Vendor 9A')->delete();
    DB::table('users')->where('email', 'like', '%.9a@polman.test')->orWhere('email', 'like', 'c9a.%')->delete();
    DB::unprepared("BEGIN; SET LOCAL lock_timeout = '5s'; ".$ddl([]).' COMMIT;');
}
$check('N2 baseline test dipulihkan: seluruh katalog constraint identik (11 FK CASCADE)', $catalog() == $baseline, array_count_values($rules()));

$report['checks'] = $checks;
file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-upstream-restrict-verify.json', json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
foreach ($report['phase_a'] as $cfgName => $rows) {
    echo "── $cfgName\n";
    foreach ($rows as $k => $v) {
        echo '   '.str_pad($k, 58).' → '.($v['sqlstate'] ? "DITOLAK {$v['sqlstate']}" : 'OK').' '.mb_substr(json_encode(['note' => $v['note'], 'delta' => $v['delta']], JSON_UNESCAPED_UNICODE), 0, 150)."\n";
    }
}
$pass = 0;
foreach ($checks as $c) {
    $pass += $c['pass'] ? 1 : 0;
    echo ($c['pass'] ? 'PASS ' : 'FAIL ').$c['check'].($c['pass'] ? '' : '  '.mb_substr(json_encode($c['detail'], JSON_UNESCAPED_UNICODE), 0, 300))."\n";
}
echo "{$pass}/".count($checks)." pemeriksaan lulus\n";
exit($pass === count($checks) ? 0 : 1);
