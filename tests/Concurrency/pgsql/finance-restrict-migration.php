<?php

/*
 * Phase 9 · Checkpoint 8E — verifies the REAL migration
 * 2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete through Laravel's migrator, on the
 * isolated PostgreSQL database `production_management_test` only (guarded in bootstrap.php).
 * Baseline before and after: migration NOT applied, the four FKs ON DELETE CASCADE.
 *
 * Run: php tests/Concurrency/pgsql/finance-restrict-migration.php → evidence/phase-9/pgsql-finance-restrict-migration.json
 */

use App\Models\Invoice;
use App\Models\JobSheet;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';

const MIGRATION = 'database/migrations/2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete.php';
const MIGRATION_NAME = '2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete';
const FOUR = ['receipts_invoice_id_foreign', 'invoices_job_sheet_id_foreign', 'outbound_pos_job_sheet_id_foreign', 'delivery_orders_job_sheet_id_foreign'];

$results = [];
$check = function (string $name, bool $ok, mixed $detail = null) use (&$results) {
    $results[] = ['check' => $name, 'pass' => $ok, 'detail' => $detail];
};
$catalog = fn () => collect(DB::select("select conname, conrelid::regclass::text tbl, pg_get_constraintdef(oid) def, confupdtype, confmatchtype, condeferrable, condeferred, convalidated from pg_constraint where connamespace = 'public'::regnamespace order by conname"))->map(fn ($r) => (array) $r)->keyBy('conname')->all();
$rules = fn () => collect($catalog())->only(FOUR)->map(fn ($c) => substr($c['def'], strrpos($c['def'], 'ON DELETE ') + 10))->values()->all();
$recorded = fn () => DB::table('migrations')->where('migration', MIGRATION_NAME)->count();
$repo = fn () => DB::table('migrations')->orderBy('id')->get(['migration', 'batch'])->map(fn ($r) => "{$r->migration}#{$r->batch}")->all();
$snapshot = fn () => collect(['users', 'inquiries', 'vendor_quotations', 'quotations', 'purchase_orders', 'job_sheets', 'outbound_pos', 'delivery_orders', 'invoices', 'receipts', 'vendors'])
    ->mapWithKeys(fn ($t) => [$t => ($r = DB::selectOne("select count(*) n, md5(coalesce(string_agg(t::text, '|' order by t.id), '')) h from $t t")) ? "{$r->n}:{$r->h}" : null])->all();
$artisan = function (string $command, array $extra = []): array {
    try {
        $code = Artisan::call($command, ['--path' => MIGRATION, '--force' => true] + $extra);

        return ['code' => $code, 'error' => null, 'output' => preg_replace('/\s+/', ' ', trim(Artisan::output()))];
    } catch (Throwable $e) {
        $prev = $e instanceof QueryException ? $e : $e->getPrevious();

        return ['code' => 1, 'error' => ($prev instanceof QueryException ? ($prev->errorInfo[0] ?? '') : class_basename($e)).' '.mb_substr($e->getMessage(), 0, 160)];
    }
};
$restoreBaseline = function () use ($artisan, $recorded, $rules) {
    foreach (DB::select("select conname from pg_constraint where conname like '%\\_tmp8e'") as $c) {
        DB::statement("ALTER TABLE delivery_orders RENAME CONSTRAINT {$c->conname} TO delivery_orders_job_sheet_id_foreign");
    }
    if ($recorded()) {
        $artisan('migrate:rollback', ['--batch' => DB::table('migrations')->where('migration', MIGRATION_NAME)->value('batch')]);
    }

    return $rules();
};

// ── Baseline ──
$others = (int) DB::selectOne("select count(*) n from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()")->n;
$baseCatalog = $catalog();
$baseRepo = $repo();
$check('baseline: database test, tanpa sesi lain, migration belum tercatat, keempat FK CASCADE', DB::selectOne('select current_database() d')->d === 'production_management_test' && $others === 0 && $recorded() === 0 && $rules() === ['CASCADE', 'CASCADE', 'CASCADE', 'CASCADE'], ['other_sessions' => $others, 'rules' => $rules()]);
if ($recorded() || $rules() !== ['CASCADE', 'CASCADE', 'CASCADE', 'CASCADE'] || $others > 0) {
    fwrite(STDERR, "Baseline tidak sesuai; hentikan tanpa perubahan.\n");
    exit(1);
}
register_shutdown_function(fn () => $restoreBaseline());

// Fixture: completed/outhouse job sheet with paid vendor PO, DO, paid invoice + receipt
fixture(true);
DB::table('vendors')->where('name', 'Vendor CP8E')->delete();
$now = now();
$jsId = DB::table('job_sheets')->value('id');
$invoiceId = DB::table('invoices')->value('id');
$poId = DB::table('purchase_orders')->value('id');
DB::table('job_sheets')->where('id', $jsId)->update(['execution_type' => 'outhouse']);
DB::table('invoices')->where('id', $invoiceId)->update(['status' => 'paid']);
$vendor = DB::table('vendors')->insertGetId(['name' => 'Vendor CP8E', 'created_at' => $now, 'updated_at' => $now]);
DB::table('outbound_pos')->insert(['job_sheet_id' => $jsId, 'vendor_id' => $vendor, 'po_number' => 'POV-8E', 'status' => 'completed', 'amount' => 1, 'payment_status' => 'paid', 'created_at' => $now, 'updated_at' => $now]);
DB::table('receipts')->insert(['invoice_id' => $invoiceId, 'received_from' => 'PT Uji', 'amount' => '1110000.00', 'amount_text' => 'Satu Juta Seratus Sepuluh Ribu Rupiah', 'payment_for' => 'Pelunasan', 'payment_method' => 'Transfer', 'created_at' => $now, 'updated_at' => $now]);
foreach (['dpb.8e@polman.test' => User::ROLE_STAFF_DPB, 'log.8e@polman.test' => User::ROLE_STAFF_LOGISTIK] as $email => $role) {
    User::firstOrCreate(['email' => $email], ['name' => $role, 'password' => bcrypt('x'), 'role' => $role]);
}
$mk = fn (string $status, string $type = 'inhouse') => DB::table('job_sheets')->insertGetId(['po_id' => $poId, 'job_sheet_number' => 'JS-8E-'.uniqid(), 'execution_type' => $type, 'status' => $status, 'delivery_date' => '2026-12-09', 'created_at' => now(), 'updated_at' => now()]);
$data0 = $snapshot();
$invoiceRow0 = (array) DB::table('invoices')->where('id', $invoiceId)->first();

// ── A–F: migrate ──
$up = $artisan('migrate');
$after = $catalog();
$check('A keempat FK RESTRICT', $up['code'] === 0 && $rules() === ['RESTRICT', 'RESTRICT', 'RESTRICT', 'RESTRICT'], $up['output'] ?? $up['error']);
$attrsKept = collect(FOUR)->every(fn ($n) => str_replace('ON DELETE RESTRICT', 'ON DELETE CASCADE', $after[$n]['def']) === $baseCatalog[$n]['def'] && array_diff_key($after[$n], ['def' => 1]) == array_diff_key($baseCatalog[$n], ['def' => 1]));
$check('B/C nama, tabel/kolom referensi, ON UPDATE NO ACTION, MATCH SIMPLE, NOT DEFERRABLE, validated tetap', $attrsKept);
$check('D migration tercatat tepat satu kali di batch baru', $recorded() === 1);
$check('E tidak ada migration lain yang ikut', count($repo()) === count($baseRepo) + 1 && array_slice($repo(), 0, count($baseRepo)) === $baseRepo);
$check('F data identik', $snapshot() === $data0);
$check('L constraint lain (termasuk FK vendor dan unique CP5B) tidak berubah', collect($after)->except(FOUR)->all() == collect($baseCatalog)->except(FOUR)->all());

// ── §5 document protection (inside a rolled-back transaction, savepoint per case) ──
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
DB::beginTransaction();
try {
    $doc = [];
    $doc['1 invoice berkuitansi (SQL)'] = $try(fn () => DB::delete('delete from invoices where id = ?', [$invoiceId]));
    $doc['1b invoice berkuitansi (Eloquent)'] = $try(fn () => Invoice::findOrFail($invoiceId)->delete());
    $withChild = fn (string $sql) => $try(function () use ($mk, $sql) {
        $j = $mk('completed');
        DB::statement(str_replace('{js}', (string) $j, $sql));
        DB::delete('delete from job_sheets where id = ?', [$j]);
    });
    $doc['2 Job Sheet dengan invoice'] = $withChild("insert into invoices (job_sheet_id, invoice_number, date, products, sub_total, down_payment, discount, dpp, tax_ppn, shipping_cost, grand_total, amount, status, created_at, updated_at) values ({js}, 'Inv-8E-".uniqid()."', '2026-12-09', '[]', 0, 0, 0, 0, 0, 0, 0, 0, 'unpaid', now(), now())");
    $doc['3 Job Sheet dengan PO Vendor'] = $withChild("insert into outbound_pos (job_sheet_id, vendor_id, po_number, status, amount, payment_status, created_at, updated_at) values ({js}, $vendor, 'POV-8E-".uniqid()."', 'pending', 1, 'unpaid', now(), now())");
    $doc['4 Job Sheet dengan DO'] = $withChild("insert into delivery_orders (job_sheet_id, do_number, delivery_date, status, quantity, description, created_at, updated_at) values ({js}, 'DO-8E-".uniqid()."', '2026-12-09', 'delivered', '1', 'uji', now(), now())");
    $doc['5 Job Sheet completed dengan semua dokumen (SQL)'] = $try(fn () => DB::delete('delete from job_sheets where id = ?', [$jsId]));
    $doc['5b Job Sheet completed dengan semua dokumen (Eloquent)'] = $try(fn () => JobSheet::findOrFail($jsId)->delete());
    $doc['6 hulu: quotation'] = $try(fn () => DB::delete('delete from quotations'));
    $doc['6b hulu: akun customer'] = $try(fn () => DB::delete('delete from users where role = ?', [User::ROLE_CUSTOMER]));
    $doc['7 Job Sheet pending tanpa dokumen'] = $try(fn () => DB::delete('delete from job_sheets where id = ?', [$mk('pending')]));
    $doc['8 insert/update normal'] = $try(function () use ($mk, $vendor, $invoiceId) {
        $j = $mk('completed');
        $inv = DB::table('invoices')->insertGetId(['job_sheet_id' => $j, 'invoice_number' => 'Inv-8E-N', 'date' => '2026-12-09', 'products' => '[]', 'sub_total' => 0, 'down_payment' => 0, 'discount' => 0, 'dpp' => 0, 'tax_ppn' => 0, 'shipping_cost' => 0, 'grand_total' => 0, 'amount' => 0, 'status' => 'unpaid', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('receipts')->insert(['invoice_id' => $inv, 'received_from' => 'x', 'amount' => 0, 'amount_text' => 'x', 'payment_for' => 'x', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('outbound_pos')->insert(['job_sheet_id' => $j, 'vendor_id' => $vendor, 'po_number' => 'POV-8E-N', 'status' => 'pending', 'amount' => 1, 'payment_status' => 'unpaid', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('delivery_orders')->insert(['job_sheet_id' => $j, 'do_number' => 'DO-8E-N', 'delivery_date' => '2026-12-09', 'status' => 'delivered', 'quantity' => '1', 'description' => 'uji', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('invoices')->where('id', $inv)->update(['status' => 'paid']);
        DB::table('outbound_pos')->where('po_number', 'POV-8E-N')->update(['status' => 'completed', 'payment_status' => 'paid']);

        return 'ok';
    });
} finally {
    DB::rollBack();
}
$r23001 = fn (string $k) => $doc[$k]['sqlstate'] === '23001';
$check('§5.1 invoice berkuitansi tidak dapat dihapus (SQL & Eloquent) — 23001', $r23001('1 invoice berkuitansi (SQL)') && $r23001('1b invoice berkuitansi (Eloquent)'));
$check('§5.2–5.4 Job Sheet dengan invoice / PO Vendor / DO — 23001', $r23001('2 Job Sheet dengan invoice') && $r23001('3 Job Sheet dengan PO Vendor') && $r23001('4 Job Sheet dengan DO'));
$check('§5.5 Job Sheet completed dengan semua dokumen (SQL & Eloquent) — 23001', $r23001('5 Job Sheet completed dengan semua dokumen (SQL)') && $r23001('5b Job Sheet completed dengan semua dokumen (Eloquent)'));
$check('§5.6 hapus hulu (quotation, akun customer) tidak dapat menghapus dokumen — 23001', $r23001('6 hulu: quotation') && $r23001('6b hulu: akun customer'));
$check('§5.7 Job Sheet pending tanpa dokumen tetap dapat dihapus', $doc['7 Job Sheet pending tanpa dokumen']['sqlstate'] === null && $doc['7 Job Sheet pending tanpa dokumen']['note'] === 1);
$check('§5.8 insert/update normal berhasil', $doc['8 insert/update normal']['note'] === 'ok');
$check('§5.9 nilai Finance invoice tidak berubah', (array) DB::table('invoices')->where('id', $invoiceId)->first() == $invoiceRow0 && $snapshot() === $data0);

// ── §6 concurrency with the migration applied ──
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
$waitLock = function (string $app, int $n = 1): bool {
    $deadline = microtime(true) + 15;
    do {
        if ((int) DB::selectOne('select count(*) n from pg_stat_activity where application_name = ? and wait_event_type = ?', [$app, 'Lock'])->n >= $n) {
            return true;
        }
        usleep(20000);
    } while (microtime(true) < $deadline);

    return false;
};
$sqlWorker = fn (string $app, string $sql) => $proc(['-r', 'require "'.__DIR__.'/bootstrap.php"; Illuminate\Support\Facades\DB::statement("SET application_name = \''.$app.'\'"); try { $n = Illuminate\Support\Facades\DB::affectingStatement("'.$sql.'"); echo "ok:$n"; } catch (Illuminate\Database\QueryException $e) { echo $e->errorInfo[0]; }']);
$hold = function (array $stmts) use ($raw) {
    $c = $raw();
    $c->beginTransaction();
    foreach ($stmts as $s) {
        $c->exec($s);
    }

    return $c;
};
$conc = [];
$invoiceSql = fn (int $j, string $no) => "insert into invoices (job_sheet_id, invoice_number, date, products, sub_total, down_payment, discount, dpp, tax_ppn, shipping_cost, grand_total, amount, status, created_at, updated_at) values ($j, '$no', '2026-12-09', '[]', 0, 0, 0, 0, 0, 0, 0, 0, 'unpaid', now(), now())";

$j = $mk('completed');
$c = $hold([$invoiceSql($j, 'Inv-8E-C1')]);
$w = $sqlWorker('cp8e-sql', "delete from job_sheets where id = $j");
$b = $waitLock('cp8e-sql');
$c->commit();
$conc['C1 insert invoice ditahan vs DELETE Job Sheet'] = ['blocked' => $b, 'delete' => $done($w), 'invoice_ada' => DB::table('invoices')->where('job_sheet_id', $j)->exists()];

$j = $mk('completed');
$inv = DB::table('invoices')->insertGetId(['job_sheet_id' => $j, 'invoice_number' => 'Inv-8E-C2', 'date' => '2026-12-09', 'products' => '[]', 'sub_total' => 0, 'down_payment' => 0, 'discount' => 0, 'dpp' => 0, 'tax_ppn' => 0, 'shipping_cost' => 0, 'grand_total' => 0, 'amount' => 0, 'status' => 'pending_verification', 'created_at' => now(), 'updated_at' => now()]);
$c = $hold(["select id from invoices where id = $inv for update", "insert into receipts (invoice_id, received_from, amount, amount_text, payment_for, created_at, updated_at) values ($inv, 'x', 0, 'x', 'x', now(), now())"]);
$w = $sqlWorker('cp8e-sql', "delete from invoices where id = $inv");
$b = $waitLock('cp8e-sql');
$c->commit();
$conc['C2a insert kuitansi ditahan vs DELETE invoice'] = ['blocked' => $b, 'delete' => $done($w), 'kuitansi_ada' => DB::table('receipts')->where('invoice_id', $inv)->exists()];

$j = $mk('completed');
$inv = DB::table('invoices')->insertGetId(['job_sheet_id' => $j, 'invoice_number' => 'Inv-8E-C2b', 'date' => '2026-12-09', 'products' => '[]', 'sub_total' => 0, 'down_payment' => 0, 'discount' => 0, 'dpp' => 0, 'tax_ppn' => 0, 'shipping_cost' => 0, 'grand_total' => 0, 'amount' => 0, 'status' => 'pending_verification', 'created_at' => now(), 'updated_at' => now()]);
$c = $hold(["delete from invoices where id = $inv"]);
$w = $sqlWorker('cp8e-sql', "insert into receipts (invoice_id, received_from, amount, amount_text, payment_for, created_at, updated_at) values ($inv, 'x', 0, 'x', 'x', now(), now())");
$b = $waitLock('cp8e-sql');
$c->commit();
$conc['C2b DELETE invoice ditahan vs insert kuitansi'] = ['blocked' => $b, 'insert' => $done($w), 'kuitansi_yatim' => DB::table('receipts')->where('invoice_id', $inv)->exists()];

$j = $mk('completed');
$c = $hold(["delete from job_sheets where id = $j"]);
$w = $proc([__DIR__.'/do-worker.php', (string) $j, 'DO-8E-C3']);
$b = $waitLock('cp8c-do-worker');
$c->commit();
$conc['C3a DELETE Job Sheet ditahan vs request DO'] = ['blocked' => $b, 'do' => $done($w)];

$j = $mk('pending');
$c = $hold(["select id from job_sheets where id = $j for update", "insert into delivery_orders (job_sheet_id, do_number, delivery_date, status, quantity, description, created_at, updated_at) values ($j, 'DO-8E-C3b', '2026-12-09', 'delivered', '1', 'uji', now(), now())"]);
$w = $proc([__DIR__.'/delete-worker.php', 'jobsheet', (string) $j]);
$b = $waitLock('cp8b-delete-worker');
$c->commit();
$conc['C3b pembuatan DO ditahan vs DELETE Job Sheet (DPB)'] = ['blocked' => $b, 'delete' => $done($w), 'do_ada' => DB::table('delivery_orders')->where('job_sheet_id', $j)->exists()];

$j = $mk('pending', 'outhouse');
$c = $hold(["delete from job_sheets where id = $j"]);
$w = $proc([__DIR__.'/po-worker.php', (string) $j, (string) $vendor, 'POV-8E-C4']);
$b = $waitLock('cp8e-po-worker');
$c->commit();
$conc['C4a DELETE Job Sheet ditahan vs request PO Vendor'] = ['blocked' => $b, 'po' => $done($w), 'po_yatim' => DB::table('outbound_pos')->where('po_number', 'POV-8E-C4')->exists()];

$j = $mk('pending', 'outhouse');
$c = $hold(["select id from job_sheets where id = $j for update", "insert into outbound_pos (job_sheet_id, vendor_id, po_number, status, amount, payment_status, created_at, updated_at) values ($j, $vendor, 'POV-8E-C4b', 'pending', 1, 'unpaid', now(), now())", "update job_sheets set status = 'in_progress' where id = $j"]);
$w = $proc([__DIR__.'/delete-worker.php', 'jobsheet', (string) $j]);
$b = $waitLock('cp8b-delete-worker');
$c->commit();
$conc['C4b pembuatan PO Vendor ditahan vs DELETE Job Sheet (DPB)'] = ['blocked' => $b, 'delete' => $done($w), 'po_ada' => DB::table('outbound_pos')->where('po_number', 'POV-8E-C4b')->exists()];

$j = $mk('completed');
DB::statement($invoiceSql($j, 'Inv-8E-C5'));
$gate = $hold(["select id from job_sheets where id = $j for update"]);
$w1 = $sqlWorker('cp8e-sql', "delete from job_sheets where id = $j");
$w2 = $sqlWorker('cp8e-sql', "delete from job_sheets where id = $j");
$b = $waitLock('cp8e-sql', 2);
$gate->rollBack();
$conc['C5a dua DELETE paralel Job Sheet berinvoice'] = ['blocked' => $b, 'deletes' => [$done($w1), $done($w2)], 'invoice_ada' => DB::table('invoices')->where('job_sheet_id', $j)->exists()];

$j = $mk('pending');
$gate = $hold(["select id from job_sheets where id = $j for update"]);
$w1 = $proc([__DIR__.'/delete-worker.php', 'jobsheet', (string) $j]);
$w2 = $proc([__DIR__.'/delete-worker.php', 'jobsheet', (string) $j]);
$b = $waitLock('cp8b-delete-worker', 2);
$gate->rollBack();
$conc['C5b dua DELETE DPB paralel Job Sheet pending tanpa dokumen'] = ['blocked' => $b, 'deletes' => [$done($w1), $done($w2)]];

$flat = json_encode($conc);
$check('C1 DELETE Job Sheet menunggu lalu 23001; invoice tetap', $conc['C1 insert invoice ditahan vs DELETE Job Sheet']['blocked'] && $conc['C1 insert invoice ditahan vs DELETE Job Sheet']['delete'] === '23001' && $conc['C1 insert invoice ditahan vs DELETE Job Sheet']['invoice_ada']);
$check('C2a DELETE invoice menunggu lalu 23001; kuitansi tetap', $conc['C2a insert kuitansi ditahan vs DELETE invoice']['blocked'] && $conc['C2a insert kuitansi ditahan vs DELETE invoice']['delete'] === '23001' && $conc['C2a insert kuitansi ditahan vs DELETE invoice']['kuitansi_ada']);
$check('C2b insert kuitansi menunggu lalu 23503; tanpa yatim', $conc['C2b DELETE invoice ditahan vs insert kuitansi']['blocked'] && $conc['C2b DELETE invoice ditahan vs insert kuitansi']['insert'] === '23503' && ! $conc['C2b DELETE invoice ditahan vs insert kuitansi']['kuitansi_yatim']);
$check('C3a request DO ditolak terkontrol (tanpa 500)', $conc['C3a DELETE Job Sheet ditahan vs request DO']['blocked'] && str_starts_with($conc['C3a DELETE Job Sheet ditahan vs request DO']['do'], 'rejected: Job Sheet sudah tidak tersedia.'));
$check('C3b DELETE DPB ditolak, DO tetap', $conc['C3b pembuatan DO ditahan vs DELETE Job Sheet (DPB)']['blocked'] && str_starts_with($conc['C3b pembuatan DO ditahan vs DELETE Job Sheet (DPB)']['delete'], 'rejected: Job Sheet yang sudah memiliki') && $conc['C3b pembuatan DO ditahan vs DELETE Job Sheet (DPB)']['do_ada']);
$check('C4a request PO Vendor → 404 (ModelNotFoundException), tanpa 500 & tanpa PO yatim', $conc['C4a DELETE Job Sheet ditahan vs request PO Vendor']['blocked'] && str_starts_with($conc['C4a DELETE Job Sheet ditahan vs request PO Vendor']['po'], 'not_found_404') && ! $conc['C4a DELETE Job Sheet ditahan vs request PO Vendor']['po_yatim'], $conc['C4a DELETE Job Sheet ditahan vs request PO Vendor']['po']);
$check('C4b DELETE DPB ditolak, PO Vendor tetap', $conc['C4b pembuatan PO Vendor ditahan vs DELETE Job Sheet (DPB)']['blocked'] && str_starts_with($conc['C4b pembuatan PO Vendor ditahan vs DELETE Job Sheet (DPB)']['delete'], 'rejected') && $conc['C4b pembuatan PO Vendor ditahan vs DELETE Job Sheet (DPB)']['po_ada']);
$check('C5a dua DELETE paralel → keduanya 23001; invoice tetap', $conc['C5a dua DELETE paralel Job Sheet berinvoice']['blocked'] && $conc['C5a dua DELETE paralel Job Sheet berinvoice']['deletes'] === ['23001', '23001'] && $conc['C5a dua DELETE paralel Job Sheet berinvoice']['invoice_ada']);
$c5b = $conc['C5b dua DELETE DPB paralel Job Sheet pending tanpa dokumen']['deletes'];
$check('C5b dua DELETE DPB → satu berhasil, satu "sudah tidak tersedia"', $conc['C5b dua DELETE DPB paralel Job Sheet pending tanpa dokumen']['blocked'] && count(array_filter($c5b, fn ($r) => str_starts_with($r, 'deleted'))) === 1 && count(array_filter($c5b, fn ($r) => str_contains($r, 'sudah tidak tersedia'))) === 1, $c5b);
$check('C* tanpa deadlock (40P01) dan tanpa exception_500', ! str_contains($flat, '40P01') && ! str_contains($flat, 'exception_500'));

// ── I/J: rollback through Laravel (--path + --batch) ──
$batch = DB::table('migrations')->where('migration', MIGRATION_NAME)->value('batch');
$down = $artisan('migrate:rollback', ['--batch' => $batch]);
$check('I rollback: keempat FK kembali CASCADE; seluruh katalog identik baseline', $down['code'] === 0 && $catalog() == $baseCatalog, $down['output'] ?? $down['error']);
$check('J migration repository kembali sesuai baseline', $repo() === $baseRepo);

// ── K: reapply, then roll back again ──
$re = $artisan('migrate');
$check('K reapply → RESTRICT lagi', $re['code'] === 0 && $rules() === ['RESTRICT', 'RESTRICT', 'RESTRICT', 'RESTRICT'] && $recorded() === 1);
$artisan('migrate:rollback', ['--batch' => DB::table('migrations')->where('migration', MIGRATION_NAME)->value('batch')]);

// ── G: the 4th constraint does not match → whole migration fails, nothing partial ──
DB::statement('ALTER TABLE delivery_orders RENAME CONSTRAINT delivery_orders_job_sheet_id_foreign TO delivery_orders_job_sheet_id_foreign_tmp8e');
$g = $artisan('migrate');
$gRules = collect($catalog())->only(['receipts_invoice_id_foreign', 'invoices_job_sheet_id_foreign', 'outbound_pos_job_sheet_id_foreign'])->map(fn ($c) => substr($c['def'], -7))->values()->all();
DB::statement('ALTER TABLE delivery_orders RENAME CONSTRAINT delivery_orders_job_sheet_id_foreign_tmp8e TO delivery_orders_job_sheet_id_foreign');
$check('G FK ke-4 tidak sesuai: gagal setelah 3 ALTER, tidak tercatat, ketiga FK pertama tetap CASCADE', $g['code'] !== 0 && $recorded() === 0 && $gRules === ['CASCADE', 'CASCADE', 'CASCADE'] && $catalog() == $baseCatalog, $g['error']);

// ── H: another transaction holds a lock on the last table → lock_timeout, nothing partial ──
$other = $raw();
$other->beginTransaction();
$other->query('select count(*) from delivery_orders')->fetchAll();
$t0 = microtime(true);
$h = $artisan('migrate');
$waited = round(microtime(true) - $t0, 2);
$other->rollBack();
$other = null;
$check('H lock_timeout: 55P03 setelah ±5 s, tidak tercatat, tidak ada perubahan parsial', $h['code'] !== 0 && str_starts_with((string) $h['error'], '55P03') && $recorded() === 0 && $catalog() == $baseCatalog && $waited >= 4.5 && $waited < 15, ['waited_s' => $waited]);

// ── Cleanup to the documented baseline ──
$final = $restoreBaseline();
fixture(false);
DB::table('vendors')->where('name', 'Vendor CP8E')->delete();
DB::table('users')->whereIn('email', ['dpb.8e@polman.test', 'log.8e@polman.test'])->delete();
$check('cleanup: tidak tercatat, keempat FK CASCADE, katalog & repository = baseline', $recorded() === 0 && $final === ['CASCADE', 'CASCADE', 'CASCADE', 'CASCADE'] && $catalog() == $baseCatalog && $repo() === $baseRepo);

file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-finance-restrict-migration.json', json_encode(['migrate' => $up, 'rollback' => $down, 'documents' => $doc, 'concurrency' => $conc, 'results' => $results], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
foreach ($conc as $k => $v) {
    echo '   '.$k.': '.json_encode($v, JSON_UNESCAPED_UNICODE)."\n";
}
$pass = 0;
foreach ($results as $r) {
    $pass += $r['pass'] ? 1 : 0;
    echo ($r['pass'] ? 'PASS ' : 'FAIL ').$r['check'].($r['detail'] !== null ? '  '.mb_substr(json_encode($r['detail'], JSON_UNESCAPED_UNICODE), 0, 200) : '')."\n";
}
echo "{$pass}/".count($results)." pemeriksaan lulus\n";
exit($pass === count($results) ? 0 : 1);
