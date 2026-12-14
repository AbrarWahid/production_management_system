<?php

/*
 * Phase 9 · Checkpoint 9B — verifies the REAL migration 2026_12_11_000000_restrict_upstream_foreign_keys_on_delete
 * through Laravel's migrator on the isolated PostgreSQL database `production_management_test` only
 * (guarded in bootstrap.php). To mirror development, migrations 7C and 8E are applied first (real migrator),
 * then 9B. At the end all three are rolled back by --path + --batch: the test DB returns to its baseline
 * (none of 7C/8E/9B recorded, all 11 FKs CASCADE). A shutdown hook restores it if the script dies.
 *
 * Run: php tests/Concurrency/pgsql/upstream-restrict-migration.php → evidence/phase-9/pgsql-upstream-restrict-migration.json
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
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

$app = require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';
config(['session.driver' => 'array', 'cache.default' => 'array']);

const M = [
    '7C' => '2026_12_09_000000_restrict_vendor_foreign_keys_on_delete',
    '8E' => '2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete',
    '9B' => '2026_12_11_000000_restrict_upstream_foreign_keys_on_delete',
];
const UP = ['inquiries_customer_id_foreign', 'job_sheets_po_id_foreign', 'purchase_orders_quotation_id_foreign', 'quotations_inquiry_id_foreign', 'vendor_quotations_inquiry_id_foreign'];

$results = [];
$check = function (string $name, bool $ok, mixed $detail = null) use (&$results) {
    $results[] = ['check' => $name, 'pass' => $ok, 'detail' => $detail];
};
$path = fn (string $k) => 'database/migrations/'.M[$k].'.php';
$recorded = fn (string $k) => DB::table('migrations')->where('migration', M[$k])->count();
$batch = fn (string $k) => DB::table('migrations')->where('migration', M[$k])->value('batch');
$artisan = function (string $cmd, string $k, array $extra = []) use ($path): array {
    try {
        $code = Artisan::call($cmd, ['--path' => $path($k), '--force' => true] + $extra);

        return ['code' => $code, 'error' => null, 'output' => preg_replace('/\s+/', ' ', trim(Artisan::output()))];
    } catch (Throwable $e) {
        $prev = $e instanceof QueryException ? $e : $e->getPrevious();

        return ['code' => 1, 'error' => ($prev instanceof QueryException ? ($prev->errorInfo[0] ?? '') : class_basename($e)).' '.mb_substr($e->getMessage(), 0, 160)];
    }
};
$catalog = fn () => collect(DB::select("select conname, conrelid::regclass::text tbl, pg_get_constraintdef(oid) def, confupdtype, confmatchtype, condeferrable, condeferred, convalidated from pg_constraint where connamespace = 'public'::regnamespace order by conname"))->map(fn ($r) => (array) $r)->keyBy('conname')->all();
$rule = fn (array $c, string $n) => substr($c[$n]['def'], strrpos($c[$n]['def'], ' ') + 1);
$fkRules = fn () => collect($catalog())->filter(fn ($c) => str_starts_with($c['def'], 'FOREIGN KEY'))->map(fn ($c) => substr($c['def'], strrpos($c['def'], ' ') + 1))->all();
$repo = fn () => DB::table('migrations')->orderBy('id')->get(['migration', 'batch'])->map(fn ($r) => "{$r->migration}#{$r->batch}")->all();
$snapshot = fn () => collect(['users', 'inquiries', 'vendor_quotations', 'quotations', 'purchase_orders', 'job_sheets', 'outbound_pos', 'delivery_orders', 'invoices', 'receipts', 'vendors'])
    ->mapWithKeys(fn ($t) => [$t => ($r = DB::selectOne("select count(*) n, md5(coalesce(string_agg(t::text, '|' order by t.id), '')) h from $t t")) ? "{$r->n}:{$r->h}" : null])->all();
$restoreBaseline = function () use ($artisan, $recorded, $batch) {
    foreach (DB::select("select conname from pg_constraint where conname like '%\\_tmp9b'") as $c) {
        DB::statement("ALTER TABLE inquiries RENAME CONSTRAINT {$c->conname} TO inquiries_customer_id_foreign");
    }
    foreach (['9B', '8E', '7C'] as $k) {
        if ($recorded($k)) {
            $artisan('migrate:rollback', $k, ['--batch' => $batch($k)]);
        }
    }
};

// ── Baseline ──
$others = (int) DB::selectOne('select count(*) n from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()')->n;
$baseCatalog = $catalog();
$baseRepo = $repo();
$okBase = $others === 0 && ! $recorded('7C') && ! $recorded('8E') && ! $recorded('9B') && array_unique(array_values($fkRules())) === ['CASCADE'];
$check('baseline test DB: 0 sesi lain, 7C/8E/9B belum tercatat, 11 FK CASCADE', $okBase, ['other_sessions' => $others]);
if (! $okBase) {
    fwrite(STDERR, "Baseline tidak sesuai; hentikan tanpa perubahan.\n");
    exit(1);
}
register_shutdown_function(fn () => $restoreBaseline());

fixture(false);
DB::table('vendors')->where('name', 'like', 'Vendor 9B%')->delete();
foreach ([User::ROLE_STAFF_DPB, User::ROLE_STAFF_LOGISTIK] as $role) {
    User::firstOrCreate(['email' => "$role.9b@polman.test"], ['name' => $role, 'password' => bcrypt('x'), 'role' => $role]);
}
$data0 = $snapshot();

// ── Mirror development: 7C, 8E (real migrator) ──
$m7 = $artisan('migrate', '7C');
$m8 = $artisan('migrate', '8E');
$devMirror = $catalog();
$check('mirror development: 7C + 8E diterapkan (6 FK RESTRICT, 5 CASCADE)', $m7['code'] === 0 && $m8['code'] === 0 && array_count_values($fkRules()) == ['CASCADE' => 5, 'RESTRICT' => 6]);
$repoMirror = $repo();

// ── A–G: migrate 9B ──
$up = $artisan('migrate', '9B');
$after = $catalog();
$check('A migrate --path 9B exit 0', $up['code'] === 0, $up['output'] ?? $up['error']);
$check('B kelima FK hulu RESTRICT', collect(UP)->every(fn ($n) => $rule($after, $n) === 'RESTRICT'));
$check('C nama, tabel/kolom, ON UPDATE NO ACTION, MATCH SIMPLE, NOT DEFERRABLE, validated tetap', collect(UP)->every(fn ($n) => str_replace('ON DELETE RESTRICT', 'ON DELETE CASCADE', $after[$n]['def']) === $devMirror[$n]['def'] && array_diff_key($after[$n], ['def' => 1]) == array_diff_key($devMirror[$n], ['def' => 1])));
$check('D 9B tercatat tepat satu kali di batch baru', $recorded('9B') === 1 && $batch('9B') > $batch('8E'));
$check('E tidak ada migration lain yang ikut', count($repo()) === count($repoMirror) + 1 && array_slice($repo(), 0, count($repoMirror)) === $repoMirror);
$check('F data identik', $snapshot() === $data0);
$check('G enam FK RESTRICT sebelumnya & seluruh constraint lain identik; total 11 RESTRICT', collect($after)->except(UP)->all() == collect($devMirror)->except(UP)->all() && array_unique(array_values($fkRules())) === ['RESTRICT']);

// ── §6 upstream integrity matrix (rolled-back transaction, savepoint per case) ──
$customer = fn (string $t) => User::create(['name' => "Customer $t", 'email' => "c9b.$t.".uniqid().'@polman.test', 'password' => bcrypt('x'), 'role' => User::ROLE_CUSTOMER])->id;
$inquiry = fn (int $c, string $s = 'pending') => DB::table('inquiries')->insertGetId(['customer_id' => $c, 'document_number' => 'RFQ-9B-'.uniqid(), 'request_type' => 'Produksi Rekayasa', 'description' => 'uji', 'details' => '[]', 'feasibility_status' => $s, 'created_at' => now(), 'updated_at' => now()]);
$quotation = fn (int $i, string $s) => DB::table('quotations')->insertGetId(['inquiry_id' => $i, 'quotation_number' => 'Q-9B-'.uniqid(), 'products' => '[]', 'total_amount' => 10, 'status' => $s, 'created_at' => now(), 'updated_at' => now()]);
$po = fn (int $q) => DB::table('purchase_orders')->insertGetId(['quotation_id' => $q, 'po_number' => 'PO-9B-'.uniqid(), 'issued_date' => '2026-12-09', 'created_at' => now(), 'updated_at' => now()]);
$js = fn (int $p, string $s = 'pending') => DB::table('job_sheets')->insertGetId(['po_id' => $p, 'job_sheet_number' => 'JS-9B-'.uniqid(), 'execution_type' => 'outhouse', 'status' => $s, 'delivery_date' => '2026-12-09', 'created_at' => now(), 'updated_at' => now()]);
$vendor = fn () => DB::table('vendors')->where('name', 'Vendor 9B')->value('id') ?? DB::table('vendors')->insertGetId(['name' => 'Vendor 9B', 'created_at' => now(), 'updated_at' => now()]);
$vq = fn (int $i) => DB::table('vendor_quotations')->insertGetId(['inquiry_id' => $i, 'vendor_id' => $vendor(), 'amount' => 1, 'status' => 'pending', 'created_at' => now(), 'updated_at' => now()]);
$docs = function (int $j) use ($vendor) {
    $inv = DB::table('invoices')->insertGetId(['job_sheet_id' => $j, 'invoice_number' => 'Inv-9B-'.uniqid(), 'date' => '2026-12-09', 'products' => '[]', 'sub_total' => 0, 'down_payment' => 0, 'discount' => 0, 'dpp' => 0, 'tax_ppn' => 0, 'shipping_cost' => 0, 'grand_total' => 0, 'amount' => 0, 'status' => 'paid', 'created_at' => now(), 'updated_at' => now()]);
    DB::table('receipts')->insert(['invoice_id' => $inv, 'received_from' => 'x', 'amount' => 0, 'amount_text' => 'x', 'payment_for' => 'x', 'created_at' => now(), 'updated_at' => now()]);
    DB::table('outbound_pos')->insert(['job_sheet_id' => $j, 'vendor_id' => $vendor(), 'po_number' => 'POV-9B-'.uniqid(), 'status' => 'completed', 'amount' => 1, 'payment_status' => 'paid', 'created_at' => now(), 'updated_at' => now()]);
    DB::table('delivery_orders')->insert(['job_sheet_id' => $j, 'do_number' => 'DO-9B-'.uniqid(), 'delivery_date' => '2026-12-09', 'status' => 'delivered', 'quantity' => '1', 'description' => 'uji', 'created_at' => now(), 'updated_at' => now()]);
};
$dpb = fn () => User::where('email', 'staff_dpb.9b@polman.test')->firstOrFail();
$call = function (callable $fn, User $as) use ($app) {
    $r = Request::create('/', 'DELETE', ['password' => 'x']);
    $r->setLaravelSession($session = $app['session']->driver('array'));
    $session->flush();
    $r->setUserResolver(fn () => $as);
    $app->instance('request', $r);
    Auth::forgetGuards();
    Auth::setUser($as);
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
$try = function (callable $fn) {
    DB::statement('savepoint s');
    try {
        $note = $fn();
        $state = null;
    } catch (QueryException $e) {
        $state = $e->errorInfo[0] ?? 'unknown';
        $note = null;
    }
    DB::statement('rollback to savepoint s');

    return ['sqlstate' => $state, 'note' => $note];
};
$mx = [];
DB::beginTransaction();
try {
    $mx['1 akun tanpa transaksi (SQL)'] = $try(fn () => DB::delete('delete from users where id = ?', [$customer('1')]));
    $mx['1b akun tanpa transaksi (Eloquent)'] = $try(fn () => User::findOrFail($customer('1b'))->delete());
    $mx['2 akun dengan Inquiry (SQL)'] = $try(function () use ($customer, $inquiry) { $c = $customer('2'); $inquiry($c); return DB::delete('delete from users where id = ?', [$c]); });
    $mx['2b akun dengan Inquiry (Eloquent)'] = $try(function () use ($customer, $inquiry) { $c = $customer('2b'); $inquiry($c); return User::findOrFail($c)->delete(); });
    $mx['3 Inquiry tanpa anak (SQL)'] = $try(fn () => DB::delete('delete from inquiries where id = ?', [$inquiry($customer('3'))]));
    $mx['4 Inquiry dengan Quotation (SQL)'] = $try(function () use ($customer, $inquiry, $quotation) { $i = $inquiry($customer('4')); $quotation($i, 'pending_customer_approval'); return DB::delete('delete from inquiries where id = ?', [$i]); });
    $mx['4b Inquiry dengan Quotation (Eloquent)'] = $try(function () use ($customer, $inquiry, $quotation) { $i = $inquiry($customer('4b')); $quotation($i, 'pending_customer_approval'); return Inquiry::findOrFail($i)->delete(); });
    $mx['5 Inquiry dengan Vendor Quotation (SQL)'] = $try(function () use ($customer, $inquiry, $vq) { $i = $inquiry($customer('5'), 'feasible_outhouse'); $vq($i); return DB::delete('delete from inquiries where id = ?', [$i]); });
    $mx['5b Inquiry dengan Vendor Quotation (Eloquent)'] = $try(function () use ($customer, $inquiry, $vq) { $i = $inquiry($customer('5b'), 'feasible_outhouse'); $vq($i); return Inquiry::findOrFail($i)->delete(); });
    $mx['6 Quotation rejected tanpa PO (SQL)'] = $try(fn () => DB::delete('delete from quotations where id = ?', [$quotation($inquiry($customer('6')), 'rejected')]));
    $mx['7 Quotation dengan PO (SQL)'] = $try(function () use ($customer, $inquiry, $quotation, $po) { $q = $quotation($inquiry($customer('7')), 'approved'); $po($q); return DB::delete('delete from quotations where id = ?', [$q]); });
    $mx['7b Quotation dengan PO (Eloquent)'] = $try(function () use ($customer, $inquiry, $quotation, $po) { $q = $quotation($inquiry($customer('7b')), 'approved'); $po($q); return Quotation::findOrFail($q)->delete(); });
    $mx['8 PO customer dengan Job Sheet (SQL)'] = $try(function () use ($customer, $inquiry, $quotation, $po, $js) { $p = $po($quotation($inquiry($customer('8')), 'approved')); $js($p); return DB::delete('delete from purchase_orders where id = ?', [$p]); });
    $mx['8b PO customer dengan Job Sheet (Eloquent)'] = $try(function () use ($customer, $inquiry, $quotation, $po, $js) { $p = $po($quotation($inquiry($customer('8b')), 'approved')); $js($p); return PurchaseOrder::findOrFail($p)->delete(); });
    $mx['9 Job Sheet pending tanpa dokumen (SQL)'] = $try(fn () => DB::delete('delete from job_sheets where id = ?', [$js($po($quotation($inquiry($customer('9')), 'approved')))]));
    $mx['10 rantai berdokumen: hapus akun (SQL)'] = $try(function () use ($customer, $inquiry, $quotation, $po, $js, $docs) { $c = $customer('10'); $docs($js($po($quotation($inquiry($c), 'approved')), 'completed')); return DB::delete('delete from users where id = ?', [$c]); });
    $mx['10b rantai berdokumen: hapus Quotation (Eloquent)'] = $try(function () use ($customer, $inquiry, $quotation, $po, $js, $docs) { $q = $quotation($inquiry($customer('10b')), 'approved'); $docs($js($po($q), 'completed')); return Quotation::findOrFail($q)->delete(); });
    $mx['12a endpoint Profile: akun tanpa Inquiry'] = $try(fn () => $call(fn ($r) => app(ProfileController::class)->destroy($r), User::findOrFail($customer('12a'))));
    $mx['12b endpoint Profile: akun dengan Inquiry'] = $try(function () use ($customer, $inquiry, $call) { $u = User::findOrFail($customer('12b')); $inquiry($u->id); return $call(fn ($r) => app(ProfileController::class)->destroy($r), $u); });
    $mx['12c endpoint Inquiry: tanpa anak'] = $try(fn () => $call(fn () => app(DpbInquiryController::class)->destroy(Inquiry::findOrFail($inquiry($customer('12c')))), $dpb()));
    $mx['12d endpoint Inquiry: rejected + VQ'] = $try(function () use ($customer, $inquiry, $vq, $call, $dpb) { $i = $inquiry($customer('12d'), 'rejected'); $vq($i); return $call(fn () => app(DpbInquiryController::class)->destroy(Inquiry::findOrFail($i)), $dpb()); });
    $mx['12e endpoint Quotation: rejected tanpa PO'] = $try(fn () => $call(fn () => app(DpbQuotationController::class)->destroy(Quotation::findOrFail($quotation($inquiry($customer('12e')), 'rejected'))), $dpb()));
    $mx['12f endpoint Quotation: dengan PO'] = $try(function () use ($customer, $inquiry, $quotation, $po, $call, $dpb) { $q = $quotation($inquiry($customer('12f')), 'approved'); $po($q); return $call(fn () => app(DpbQuotationController::class)->destroy(Quotation::findOrFail($q)), $dpb()); });
    $mx['12g endpoint Job Sheet: pending tanpa dokumen'] = $try(fn () => $call(fn () => app(DpbJobSheetController::class)->destroy(JobSheet::findOrFail($js($po($quotation($inquiry($customer('12g')), 'approved'))))), $dpb()));
    $mx['13 insert/update normal'] = $try(function () use ($customer, $inquiry, $quotation, $po, $js, $vq) {
        $i = $inquiry($customer('13'), 'feasible_outhouse');
        $vq($i);
        $q = $quotation($i, 'pending_customer_approval');
        DB::table('quotations')->where('id', $q)->update(['status' => 'approved']);
        $j = $js($po($q));
        DB::table('job_sheets')->where('id', $j)->update(['status' => 'in_progress']);
        DB::table('inquiries')->where('id', $i)->update(['description' => 'ubah']);

        return 'ok';
    });
} finally {
    DB::rollBack();
}
$st = fn (string $k) => $mx[$k]['sqlstate'];
$check('§6.1 akun tanpa transaksi dapat dihapus (SQL & Eloquent)', $st('1 akun tanpa transaksi (SQL)') === null && $st('1b akun tanpa transaksi (Eloquent)') === null);
$check('§6.2 akun dengan Inquiry ditolak 23001 (SQL & Eloquent)', $st('2 akun dengan Inquiry (SQL)') === '23001' && $st('2b akun dengan Inquiry (Eloquent)') === '23001');
$check('§6.3 Inquiry tanpa anak dapat dihapus', $st('3 Inquiry tanpa anak (SQL)') === null);
$check('§6.4 Inquiry dengan Quotation ditolak 23001 (SQL & Eloquent)', $st('4 Inquiry dengan Quotation (SQL)') === '23001' && $st('4b Inquiry dengan Quotation (Eloquent)') === '23001');
$check('§6.5 Inquiry dengan Vendor Quotation ditolak 23001 (SQL & Eloquent)', $st('5 Inquiry dengan Vendor Quotation (SQL)') === '23001' && $st('5b Inquiry dengan Vendor Quotation (Eloquent)') === '23001');
$check('§6.6 Quotation rejected tanpa PO dapat dihapus', $st('6 Quotation rejected tanpa PO (SQL)') === null);
$check('§6.7 Quotation dengan PO ditolak 23001 (SQL & Eloquent)', $st('7 Quotation dengan PO (SQL)') === '23001' && $st('7b Quotation dengan PO (Eloquent)') === '23001');
$check('§6.8 PO customer dengan Job Sheet ditolak 23001 (SQL & Eloquent)', $st('8 PO customer dengan Job Sheet (SQL)') === '23001' && $st('8b PO customer dengan Job Sheet (Eloquent)') === '23001');
$check('§6.9 Job Sheet pending tanpa dokumen dapat dihapus', $st('9 Job Sheet pending tanpa dokumen (SQL)') === null);
$check('§6.10–11 rantai berdokumen terlindungi; SQL & Eloquent konsisten (23001)', $st('10 rantai berdokumen: hapus akun (SQL)') === '23001' && $st('10b rantai berdokumen: hapus Quotation (Eloquent)') === '23001');
$ep = collect($mx)->filter(fn ($v, $k) => str_starts_with($k, '12'));
$check('§6.12 empat endpoint hapus: tanpa SQLSTATE & tanpa 500; sah terhapus, berdokumen ditolak pesan aplikasi', $ep->every(fn ($v) => $v['sqlstate'] === null && ! str_starts_with((string) $v['note'], 'exception_500'))
    && str_starts_with($mx['12a endpoint Profile: akun tanpa Inquiry']['note'], 'deleted') && str_starts_with($mx['12b endpoint Profile: akun dengan Inquiry']['note'], 'rejected')
    && str_starts_with($mx['12c endpoint Inquiry: tanpa anak']['note'], 'deleted') && str_starts_with($mx['12d endpoint Inquiry: rejected + VQ']['note'], 'rejected')
    && str_starts_with($mx['12e endpoint Quotation: rejected tanpa PO']['note'], 'deleted') && str_starts_with($mx['12f endpoint Quotation: dengan PO']['note'], 'rejected')
    && str_starts_with($mx['12g endpoint Job Sheet: pending tanpa dokumen']['note'], 'deleted'), $ep->map(fn ($v) => mb_substr((string) $v['note'], 0, 60))->all());
$check('§6.13 insert/update normal berhasil', $mx['13 insert/update normal']['note'] === 'ok');
$check('§6 matriks tidak meninggalkan data', $snapshot() === $data0);

// ── §7 concurrency: five pairs × both orders ──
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
$sqlWorker = fn (string $sql) => $proc(['-r', 'require "'.__DIR__.'/bootstrap.php"; Illuminate\Support\Facades\DB::statement("SET application_name = \'cp9b-sql\'"); try { $n = Illuminate\Support\Facades\DB::affectingStatement("'.$sql.'"); echo "ok:$n"; } catch (Illuminate\Database\QueryException $e) { echo $e->errorInfo[0]; }']);
$race = function (array $held, array $worker, string $appName) use ($raw, $waitLock, $done) {
    $c = $raw();
    $c->beginTransaction();
    foreach ($held as $s) {
        $c->exec($s);
    }
    $blocked = $waitLock($appName);
    $c->commit();

    return ['blocked' => $blocked, 'result' => $done($worker)];
};
$cc = [];
$insInq = fn (int $c) => "insert into inquiries (customer_id, document_number, request_type, description, details, feasibility_status, created_at, updated_at) values ($c, 'RFQ-9B-".uniqid()."', 'Produksi Rekayasa', 'uji', '[]', 'pending', now(), now())";
$insQ = fn (int $i) => "insert into quotations (inquiry_id, quotation_number, products, total_amount, status, created_at, updated_at) values ($i, 'Q-9B-".uniqid()."', '[]', 1, 'pending_customer_approval', now(), now())";
$insVq = fn (int $i) => "insert into vendor_quotations (inquiry_id, vendor_id, amount, status, created_at, updated_at) values ($i, ".$vendor().", 1, 'pending', now(), now())";

// 1. customer deletion vs inquiry creation
$c = $customer('k1a');
$cc['1A insert Inquiry ditahan → endpoint hapus akun (R4)'] = $race([$insInq($c)], $proc([__DIR__.'/guard-worker.php', 'profile', (string) $c]), 'cp9a-guard-worker') + ['akun_ada' => DB::table('users')->where('id', $c)->exists(), 'inquiry_ada' => DB::table('inquiries')->where('customer_id', $c)->exists()];
$c = $customer('k1a2');
$cc['1A2 insert Inquiry ditahan → DELETE akun (SQL)'] = $race([$insInq($c)], $sqlWorker("delete from users where id = $c"), 'cp9b-sql') + ['inquiry_ada' => DB::table('inquiries')->where('customer_id', $c)->exists()];
$c = $customer('k1b');
$cc['1B DELETE akun ditahan → customer membuat Inquiry (InquiryController::store)'] = $race(["select id from users where id = $c for update", "delete from users where id = $c"], $proc([__DIR__.'/create-worker.php', 'inquiry', (string) $c]), 'cp9b-create-worker') + ['inquiry_yatim' => DB::table('inquiries')->where('customer_id', $c)->exists()];
// 2. inquiry deletion vs quotation creation
$i = $inquiry($customer('k2a'));
$cc['2A insert Quotation ditahan → endpoint hapus Inquiry (R2)'] = $race([$insQ($i)], $proc([__DIR__.'/guard-worker.php', 'inquiry', (string) $i]), 'cp9a-guard-worker') + ['inquiry_ada' => DB::table('inquiries')->where('id', $i)->exists(), 'quotation_ada' => DB::table('quotations')->where('inquiry_id', $i)->exists()];
$i = $inquiry($customer('k2b'), 'feasible_inhouse');
$cc['2B DELETE Inquiry ditahan → DPB membuat Quotation (DpbQuotationController::store)'] = $race(["select id from inquiries where id = $i for update", "delete from inquiries where id = $i"], $proc([__DIR__.'/create-worker.php', 'quotation', (string) $i]), 'cp9b-create-worker') + ['quotation_yatim' => DB::table('quotations')->where('inquiry_id', $i)->exists()];
// 3. inquiry deletion vs vendor quotation creation
$i = $inquiry($customer('k3a'), 'rejected');
$cc['3A insert Vendor Quotation ditahan → endpoint hapus Inquiry (R2)'] = $race([$insVq($i)], $proc([__DIR__.'/guard-worker.php', 'inquiry', (string) $i]), 'cp9a-guard-worker') + ['inquiry_ada' => DB::table('inquiries')->where('id', $i)->exists(), 'vq_ada' => DB::table('vendor_quotations')->where('inquiry_id', $i)->exists()];
$i = $inquiry($customer('k3b'));
$cc['3B DELETE Inquiry ditahan → DPB kelayakan outhouse membuat VQ (DpbInquiryController::updateFeasibility)'] = $race(["select id from inquiries where id = $i for update", "delete from inquiries where id = $i"], $proc([__DIR__.'/create-worker.php', 'vendor_quotation', (string) $i]), 'cp9b-create-worker') + ['vq_yatim' => DB::table('vendor_quotations')->where('inquiry_id', $i)->exists()];
// 4. quotation deletion vs customer PO creation
$q = $quotation($inquiry($customer('k4a')), 'pending_customer_approval');
$cc['4A approval + PO ditahan → endpoint hapus Quotation (8B)'] = $race(["select id from quotations where id = $q for update", "update quotations set status = 'approved' where id = $q", "insert into purchase_orders (quotation_id, po_number, issued_date, created_at, updated_at) values ($q, 'PO-9B-K4A', '2026-12-09', now(), now())"],
    $proc([__DIR__.'/delete-worker.php', 'quotation', (string) $q]), 'cp8b-delete-worker') + ['quotation_ada' => DB::table('quotations')->where('id', $q)->exists(), 'po_ada' => DB::table('purchase_orders')->where('quotation_id', $q)->exists()];
$q = $quotation($inquiry($customer('k4b')), 'pending_customer_approval');
$cc['4B DELETE Quotation ditahan → customer menyetujui + PO (CustomerQuotationController::updateStatus)'] = $race(["select id from quotations where id = $q for update", "delete from quotations where id = $q"], $proc([__DIR__.'/create-worker.php', 'customer_po', (string) $q]), 'cp9b-create-worker') + ['po_yatim' => DB::table('purchase_orders')->where('quotation_id', $q)->exists()];
// 5. customer PO deletion vs job sheet creation
$p = $po($quotation($inquiry($customer('k5a'), 'feasible_inhouse'), 'approved'));
$cc['5A insert Job Sheet ditahan → DELETE PO customer (SQL; tidak ada endpoint)'] = $race(["insert into job_sheets (po_id, job_sheet_number, execution_type, status, delivery_date, created_at, updated_at) values ($p, 'JS-9B-K5A', 'inhouse', 'pending', '2026-12-09', now(), now())"], $sqlWorker("delete from purchase_orders where id = $p"), 'cp9b-sql') + ['job_sheet_ada' => DB::table('job_sheets')->where('po_id', $p)->exists()];
$p = $po($quotation($inquiry($customer('k5b'), 'feasible_inhouse'), 'approved'));
$cc['5B DELETE PO customer ditahan → DPB membuat Job Sheet (DpbJobSheetController::store)'] = $race(["select id from purchase_orders where id = $p for update", "delete from purchase_orders where id = $p"], $proc([__DIR__.'/create-worker.php', 'job_sheet', (string) $p]), 'cp9b-create-worker') + ['job_sheet_yatim' => DB::table('job_sheets')->where('po_id', $p)->exists()];

$r = fn (string $k) => $cc[$k];
$check('K1A R4 menunggu lalu menolak (pesan aplikasi); akun & Inquiry tetap', $r('1A insert Inquiry ditahan → endpoint hapus akun (R4)')['blocked'] && str_starts_with($r('1A insert Inquiry ditahan → endpoint hapus akun (R4)')['result'], 'rejected') && $r('1A insert Inquiry ditahan → endpoint hapus akun (R4)')['akun_ada'] && $r('1A insert Inquiry ditahan → endpoint hapus akun (R4)')['inquiry_ada']);
$check('K1A2 DELETE akun (SQL) menunggu lalu 23001; Inquiry tetap', $r('1A2 insert Inquiry ditahan → DELETE akun (SQL)')['blocked'] && $r('1A2 insert Inquiry ditahan → DELETE akun (SQL)')['result'] === '23001' && $r('1A2 insert Inquiry ditahan → DELETE akun (SQL)')['inquiry_ada']);
$check('K2A R2 menunggu lalu menolak; Inquiry & Quotation tetap', $r('2A insert Quotation ditahan → endpoint hapus Inquiry (R2)')['blocked'] && str_starts_with($r('2A insert Quotation ditahan → endpoint hapus Inquiry (R2)')['result'], 'rejected') && $r('2A insert Quotation ditahan → endpoint hapus Inquiry (R2)')['quotation_ada']);
$check('K3A R2 menunggu lalu menolak; Inquiry & VQ tetap', $r('3A insert Vendor Quotation ditahan → endpoint hapus Inquiry (R2)')['blocked'] && str_starts_with($r('3A insert Vendor Quotation ditahan → endpoint hapus Inquiry (R2)')['result'], 'rejected') && $r('3A insert Vendor Quotation ditahan → endpoint hapus Inquiry (R2)')['vq_ada']);
$check('K4A 8B menunggu lalu menolak; Quotation & PO tetap', $r('4A approval + PO ditahan → endpoint hapus Quotation (8B)')['blocked'] && str_starts_with($r('4A approval + PO ditahan → endpoint hapus Quotation (8B)')['result'], 'rejected') && $r('4A approval + PO ditahan → endpoint hapus Quotation (8B)')['po_ada']);
$check('K5A DELETE PO (SQL) menunggu lalu 23001; Job Sheet tetap', $r('5A insert Job Sheet ditahan → DELETE PO customer (SQL; tidak ada endpoint)')['blocked'] && $r('5A insert Job Sheet ditahan → DELETE PO customer (SQL; tidak ada endpoint)')['result'] === '23001' && $r('5A insert Job Sheet ditahan → DELETE PO customer (SQL; tidak ada endpoint)')['job_sheet_ada']);
$bOrder = collect($cc)->filter(fn ($v, $k) => preg_match('/^\dB /', $k));
$check('K*B urutan delete-dulu: pembuat menunggu lock; tidak ada data yatim (hasil HTTP dicatat apa adanya, §11)', $bOrder->every(fn ($v) => $v['blocked'] && collect($v)->filter(fn ($x, $kk) => str_ends_with($kk, '_yatim'))->every(fn ($x) => $x === false)), $bOrder->map(fn ($v) => $v['result'])->all());
$check('K* tanpa deadlock (40P01)', ! str_contains(json_encode($cc), '40P01'));
$report500 = $bOrder->filter(fn ($v) => str_starts_with($v['result'], 'exception_500'))->map(fn ($v) => $v['result'])->all();

// ── J/K: rollback 9B (--path + --batch) ──
$down = $artisan('migrate:rollback', '9B', ['--batch' => $batch('9B')]);
$check('J rollback 9B: kelima FK kembali CASCADE; seluruh katalog = mirror development (6 RESTRICT tetap)', $down['code'] === 0 && $catalog() == $devMirror, $down['output'] ?? $down['error']);
$check('K repository kembali ke kondisi sebelum 9B', $repo() === $repoMirror);
// ── L: reapply ──
$re = $artisan('migrate', '9B');
$check('L reapply 9B → kelima FK RESTRICT lagi', $re['code'] === 0 && collect(UP)->every(fn ($n) => $rule($catalog(), $n) === 'RESTRICT') && $recorded('9B') === 1);
$artisan('migrate:rollback', '9B', ['--batch' => $batch('9B')]);
// ── H: wrong baseline on the 5th constraint → atomic failure ──
DB::statement('ALTER TABLE inquiries RENAME CONSTRAINT inquiries_customer_id_foreign TO inquiries_customer_id_foreign_tmp9b');
$h = $artisan('migrate', '9B');
$hRules = collect($catalog())->only(['job_sheets_po_id_foreign', 'purchase_orders_quotation_id_foreign', 'quotations_inquiry_id_foreign', 'vendor_quotations_inquiry_id_foreign'])->map(fn ($c) => substr($c['def'], -7))->values()->all();
DB::statement('ALTER TABLE inquiries RENAME CONSTRAINT inquiries_customer_id_foreign_tmp9b TO inquiries_customer_id_foreign');
$check('H FK ke-5 tidak sesuai: gagal setelah 4 ALTER, tidak tercatat, keempat FK pertama tetap CASCADE', $h['code'] !== 0 && $recorded('9B') === 0 && $hRules === ['CASCADE', 'CASCADE', 'CASCADE', 'CASCADE'] && $catalog() == $devMirror, $h['error']);
// ── I: lock timeout ──
$other = $raw();
$other->beginTransaction();
$other->query('select count(*) from inquiries')->fetchAll();
$t0 = microtime(true);
$i5 = $artisan('migrate', '9B');
$waited = round(microtime(true) - $t0, 2);
$other->rollBack();
$other = null;
$check('I lock_timeout: 55P03 setelah ±5 s, tidak tercatat, tanpa perubahan parsial', $i5['code'] !== 0 && str_starts_with((string) $i5['error'], '55P03') && $recorded('9B') === 0 && $catalog() == $devMirror && $waited >= 4.5 && $waited < 15, ['waited_s' => $waited]);

// ── Cleanup ──
$restoreBaseline();
fixture(false);
DB::table('vendors')->where('name', 'like', 'Vendor 9B%')->delete();
DB::table('users')->where('email', 'like', '%.9b@polman.test')->orWhere('email', 'like', 'c9b.%')->delete();
$check('cleanup: 7C/8E/9B tidak tercatat; 11 FK CASCADE; katalog & repository = baseline', ! $recorded('7C') && ! $recorded('8E') && ! $recorded('9B') && $catalog() == $baseCatalog && $repo() === $baseRepo);

file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-upstream-restrict-migration.json', json_encode(['migrate' => $up, 'rollback' => $down, 'matrix' => $mx, 'concurrency' => $cc, 'http_500_defects' => $report500, 'results' => $results], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
foreach ($cc as $k => $v) {
    echo '   '.$k.': '.mb_substr(json_encode($v, JSON_UNESCAPED_UNICODE), 0, 230)."\n";
}
$pass = 0;
foreach ($results as $x) {
    $pass += $x['pass'] ? 1 : 0;
    echo ($x['pass'] ? 'PASS ' : 'FAIL ').$x['check'].($x['pass'] || $x['detail'] === null ? '' : '  '.mb_substr(json_encode($x['detail'], JSON_UNESCAPED_UNICODE), 0, 300))."\n";
}
echo "{$pass}/".count($results)." pemeriksaan lulus\n";
exit($pass === count($results) ? 0 : 1);
