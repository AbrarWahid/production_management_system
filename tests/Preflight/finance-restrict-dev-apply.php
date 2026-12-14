<?php

/*
 * Phase 9 · Checkpoint 8H — controlled application of migration 8E on the DEVELOPMENT database
 * `production_management` (explicitly approved; development only). Stops without migrating on any failed
 * precondition. Runs the migration once, via --path, without --force; no automatic retry or rollback.
 * Smoke tests are in-process HTTP requests with session/cache in memory (no database writes).
 * Credentials are never printed.
 *
 * Run: php tests/Preflight/finance-restrict-dev-apply.php → docs/redesign/evidence/phase-9/dev-finance-restrict-apply.json
 */

use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Contracts\Http\Kernel as HttpKernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

const DEV_DB = 'production_management';
const MIGRATION_PATH = 'database/migrations/2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete.php';
const MIGRATION_NAME = '2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete';
const BACKUP = '/pms-backups/production_management-pre-cp8e-20261209-031248.dump';
const BACKUP_SHA = 'a0bea0edf5ef8358646562227cf8d9f70070f91a3abce2589f9e3082bf4e2e10';
const FOUR = ['delivery_orders_job_sheet_id_foreign' => ['delivery_orders', 'job_sheet_id', 'job_sheets'], 'invoices_job_sheet_id_foreign' => ['invoices', 'job_sheet_id', 'job_sheets'],
    'outbound_pos_job_sheet_id_foreign' => ['outbound_pos', 'job_sheet_id', 'job_sheets'], 'receipts_invoice_id_foreign' => ['receipts', 'invoice_id', 'invoices']];

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
config(['session.driver' => 'array', 'cache.default' => 'array']);

$r = ['approval' => 'Persetujuan terbatas pengguna (CP8H): terapkan migration 8E pada development production_management saja'];
$checks = [];
$check = function (string $name, bool $ok, mixed $detail = null) use (&$checks) {
    $checks[] = ['check' => $name, 'pass' => $ok, 'detail' => $detail];

    return $ok;
};
$finish = function (int $code) use (&$r, &$checks) {
    $r['checks'] = $checks;
    file_put_contents(__DIR__.'/../../docs/redesign/evidence/phase-9/dev-finance-restrict-apply.json', json_encode($r, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    $pass = 0;
    foreach ($checks as $c) {
        $pass += $c['pass'] ? 1 : 0;
        echo ($c['pass'] ? 'PASS ' : 'FAIL ').$c['check'].($c['detail'] !== null ? '  '.mb_substr(json_encode($c['detail'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), 0, 220) : '')."\n";
    }
    echo "{$pass}/".count($checks)." pemeriksaan lulus\n";
    exit($code);
};

$constraints = fn () => collect(DB::select("select conname, conrelid::regclass::text tbl, pg_get_constraintdef(oid) def, confupdtype, confmatchtype, condeferrable, condeferred, convalidated from pg_constraint where connamespace = 'public'::regnamespace order by conname"))->map(fn ($x) => (array) $x)->keyBy('conname')->all();
$indexes = fn () => array_column(DB::select("select indexdef from pg_indexes where schemaname = 'public' order by indexname"), 'indexdef');
$columns = fn () => array_map(fn ($x) => implode(' ', (array) $x), DB::select("select table_name, column_name, data_type, is_nullable, coalesce(column_default, '') from information_schema.columns where table_schema = 'public' order by 1, 2"));
$repo = fn () => DB::table('migrations')->orderBy('id')->get(['migration', 'batch'])->map(fn ($x) => "{$x->migration}#{$x->batch}")->all();
$data = function () {
    $out = [];
    foreach (array_column(DB::select("select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1"), 'table_name') as $t) {
        $s = DB::selectOne("select count(*)::int n, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) h from \"$t\" t");
        $out[$t] = "{$s->n}:{$s->h}";
    }

    return $out;
};
$orphans = fn () => array_sum(array_map(fn ($f) => (int) DB::selectOne("select count(*) n from {$f[0]} c left join {$f[2]} p on p.id = c.{$f[1]} where p.id is null")->n, FOUR));

// ── 1. Preconditions ──
$files = collect(glob(base_path('database/migrations/*.php')))->map(fn ($f) => basename($f, '.php'));
$ran = DB::table('migrations')->pluck('migration');
$c0 = $constraints();
$activity = DB::select('select pid from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()');
$ok = $check('APP_ENV=local, database production_management, PostgreSQL 18.7 lokal', app()->environment() === 'local' && DB::selectOne('select current_database() d')->d === DEV_DB
        && str_starts_with(DB::selectOne("select current_setting('server_version') v")->v, '18.7') && in_array(config('database.connections.pgsql.host'), ['127.0.0.1', 'localhost'], true))
    & $check('31 file, 30 tercatat, hanya 8E pending', $files->count() === 31 && $ran->count() === 30 && $files->diff($ran)->values()->all() === [MIGRATION_NAME])
    & $check('keempat FK dokumen CASCADE (atribut baseline)', collect(FOUR)->every(fn ($f, $n) => ($c0[$n]['def'] ?? '') === "FOREIGN KEY ({$f[1]}) REFERENCES {$f[2]}(id) ON DELETE CASCADE" && $c0[$n]['confupdtype'] === 'a' && $c0[$n]['confmatchtype'] === 's' && ! $c0[$n]['condeferrable'] && $c0[$n]['convalidated']))
    & $check('FK vendor RESTRICT ×2, unique 5B ada', str_ends_with($c0['outbound_pos_vendor_id_foreign']['def'], 'ON DELETE RESTRICT') && str_ends_with($c0['vendor_quotations_vendor_id_foreign']['def'], 'ON DELETE RESTRICT')
        && isset($c0['invoices_job_sheet_id_unique'], $c0['receipts_invoice_id_unique']))
    & $check('tanpa orphan', $orphans() === 0)
    & $check('tidak ada sesi lain', $activity === [], count($activity));

// ── 2. Backup still valid and matching (read-only on file; development unchanged since the 8G snapshot) ──
$file = getenv('HOME').BACKUP;
$sha = is_file($file) ? hash_file('sha256', $file) : null;
exec('pg_restore --list '.escapeshellarg($file).' > /dev/null 2>&1', $o, $tocExit);
$ok = $ok & $check('backup ada, SHA-256 cocok, mode 600, dapat dibaca', $sha === BACKUP_SHA && substr(sprintf('%o', fileperms($file)), -3) === '600' && $tocExit === 0, $sha);
$snap8g = json_decode(shell_exec('git -C '.escapeshellarg(base_path()).' show fcd7af0:docs/redesign/evidence/phase-9/dev-finance-restrict-preflight.json'), true)['snapshot'] ?? [];
$data0 = $data();
$ok = $ok & $check('data development identik dengan snapshot saat backup 8G (20 tabel, jumlah + md5)', count($snap8g) === 20 && collect($snap8g)->every(fn ($v, $t) => ($data0[$t] ?? null) === "{$v['rows']}:{$v['md5']}"));
$r['before'] = ['repository' => $repo(), 'constraints' => $c0, 'indexes' => $indexes(), 'data' => $data0];
if (! $ok) {
    $finish(1);
}
$cols0 = $columns();
$idx0 = $indexes();
$repo0 = $repo();
$lastBatch = (int) DB::table('migrations')->max('batch');

// ── 3. Migrate 8E once, via --path, without --force ──
$t0 = microtime(true);
$r['migrate'] = ['command' => 'php artisan migrate --path='.MIGRATION_PATH, 'started_at' => date('c')];
try {
    $code = Artisan::call('migrate', ['--path' => MIGRATION_PATH]);
    $out = preg_replace('/\s+/', ' ', trim(Artisan::output()));
    $err = null;
} catch (Throwable $e) {
    $code = 1;
    $out = null;
    $prev = $e instanceof Illuminate\Database\QueryException ? $e : $e->getPrevious();
    $err = ($prev instanceof Illuminate\Database\QueryException ? ($prev->errorInfo[0] ?? '').' ' : '').class_basename($e).': '.mb_substr($e->getMessage(), 0, 200);
}
$r['migrate'] += ['finished_at' => date('c'), 'exit' => $code, 'output' => $out, 'error' => $err, 'ms' => (int) ((microtime(true) - $t0) * 1000),
    'batch' => DB::table('migrations')->where('migration', MIGRATION_NAME)->value('batch')];
if (! $check('migrate --path 8E exit 0', $code === 0, $out ?? $err)) {
    $r['after_failure'] = ['recorded' => DB::table('migrations')->where('migration', MIGRATION_NAME)->count(), 'constraints_identical' => $constraints() == $c0, 'data_identical' => $data() === $data0];
    $finish(1); // no retry, no manual schema change, no rollback
}

// ── 4. Post-migration verification ──
$c1 = $constraints();
$check('keempat FK → RESTRICT', collect(FOUR)->every(fn ($f, $n) => $c1[$n]['def'] === "FOREIGN KEY ({$f[1]}) REFERENCES {$f[2]}(id) ON DELETE RESTRICT"));
$check('nama, tabel, ON UPDATE NO ACTION, MATCH SIMPLE, NOT DEFERRABLE, validated tetap', collect(array_keys(FOUR))->every(fn ($n) => array_diff_key($c1[$n], ['def' => 1]) == array_diff_key($c0[$n], ['def' => 1])));
$check('kolom (termasuk NOT NULL) identik', $columns() === $cols0);
$check('FK vendor tetap RESTRICT, unique 5B & seluruh constraint lain identik', collect($c1)->except(array_keys(FOUR))->all() == collect($c0)->except(array_keys(FOUR))->all());
$check('index identik', $indexes() === $idx0);
$data1 = $data();
$check('data identik dengan snapshot sebelum (kecuali +1 baris migrations)', collect($data0)->except('migrations')->all() === collect($data1)->except('migrations')->all() && (int) explode(':', $data1['migrations'])[0] === (int) explode(':', $data0['migrations'])[0] + 1);
$check('8E tercatat tepat satu kali di batch baru', DB::table('migrations')->where('migration', MIGRATION_NAME)->count() === 1 && $r['migrate']['batch'] === $lastBatch + 1, $r['migrate']['batch']);
$check('tidak ada migration lain yang tercatat', array_slice($repo(), 0, count($repo0)) === $repo0 && count($repo()) === count($repo0) + 1 && $files->diff(DB::table('migrations')->pluck('migration'))->isEmpty());
$check('tanpa orphan', $orphans() === 0);
exec('git -C '.escapeshellarg(base_path()).' status --porcelain -- app resources database/migrations routes', $gitOut);
$check('tidak ada perubahan kode Finance / template cetak / migration lain (working tree)', $gitOut === [], $gitOut);
$r['after'] = ['constraints' => array_intersect_key($c1, FOUR)];

// ── 5. Smoke test (no writes) ──
$http = $app->make(HttpKernel::class);
$get = function (?User $user, string $uri) use ($http): int {
    Auth::forgetGuards();
    $user && Auth::guard('web')->setUser($user);

    return $http->handle(Request::create($uri, 'GET'))->getStatusCode();
};
$as = fn (string $role) => User::where('role', $role)->orderBy('id')->first();
$r['smoke'] = [];
foreach ([
    ['Dashboard · staff Finance', User::ROLE_STAFF_FINANCE, '/dashboard', 200], ['Dashboard · customer', User::ROLE_CUSTOMER, '/dashboard', 200],
    ['Finance · Invoice', User::ROLE_STAFF_FINANCE, '/finance/invoices', 200], ['Finance · Kuitansi', User::ROLE_STAFF_FINANCE, '/finance/receipts', 200],
    ['Finance · Pembayaran Vendor', User::ROLE_STAFF_FINANCE, '/finance/vendor-payments', 200], ['Logistik · Delivery Order', User::ROLE_STAFF_LOGISTIK, '/logistik/delivery-orders', 200],
    ['Logistik · PO Vendor', User::ROLE_STAFF_LOGISTIK, '/logistik/outbound-pos', 200], ['PPC · Job Sheet', User::ROLE_STAFF_PPC, '/ppc/job-sheets', 200],
    ['DPB · Job Sheet', User::ROLE_STAFF_DPB, '/dpb/job-sheets', 200], ['Customer · Invoice', User::ROLE_CUSTOMER, '/customer/invoices', 200],
    ['Otorisasi: Logistik → Finance Invoice', User::ROLE_STAFF_LOGISTIK, '/finance/invoices', 403], ['Otorisasi: customer → Logistik DO', User::ROLE_CUSTOMER, '/logistik/delivery-orders', 403],
] as [$label, $role, $uri, $expected]) {
    $user = $as($role);
    $status = $user ? $get($user, $uri) : null;
    $r['smoke'][] = compact('label', 'role', 'uri', 'expected', 'status');
    $check("smoke: $label", $status === $expected, $status);
}
$guest = $get(null, '/finance/invoices');
$check('smoke: tamu diarahkan ke login', $guest === 302, $guest);
Auth::forgetGuards();
$check('smoke tidak menulis ke database (snapshot identik)', $data() === $data1);

$finish(collect($checks)->every(fn ($c) => $c['pass']) ? 0 : 1);
