<?php

/*
 * Phase 9 · Checkpoint 9E — controlled application of migration 9B on the DEVELOPMENT database
 * `production_management` (explicitly approved; development only). Stops without migrating on any failed
 * precondition. Runs the migration once, via --path, without --force; no automatic retry or rollback.
 * Smoke tests are in-process HTTP requests with session/cache in memory (no database writes).
 * Credentials are never printed.
 *
 * Run: php tests/Preflight/upstream-restrict-dev-apply.php → docs/redesign/evidence/phase-9/dev-upstream-restrict-apply.json
 */

use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Contracts\Http\Kernel as HttpKernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

const DEV_DB = 'production_management';
const MIGRATION_PATH = 'database/migrations/2026_12_11_000000_restrict_upstream_foreign_keys_on_delete.php';
const MIGRATION_NAME = '2026_12_11_000000_restrict_upstream_foreign_keys_on_delete';
const BACKUP = '/pms-backups/production_management-pre-cp9b-20261209-034823.dump';
const BACKUP_SHA = '09a8a8a766747756f02351cba03af934caa507fbf1fbd3d3d9bf45f3d20b1780';
const SNAPSHOT_COMMIT = '6f95031';
const UP = [
    'job_sheets_po_id_foreign' => ['job_sheets', 'po_id', 'purchase_orders'],
    'purchase_orders_quotation_id_foreign' => ['purchase_orders', 'quotation_id', 'quotations'],
    'quotations_inquiry_id_foreign' => ['quotations', 'inquiry_id', 'inquiries'],
    'vendor_quotations_inquiry_id_foreign' => ['vendor_quotations', 'inquiry_id', 'inquiries'],
    'inquiries_customer_id_foreign' => ['inquiries', 'customer_id', 'users'],
];
const SIX = ['outbound_pos_vendor_id_foreign', 'vendor_quotations_vendor_id_foreign', 'receipts_invoice_id_foreign', 'invoices_job_sheet_id_foreign', 'outbound_pos_job_sheet_id_foreign', 'delivery_orders_job_sheet_id_foreign'];

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
config(['session.driver' => 'array', 'cache.default' => 'array']);

$r = ['approval' => 'Persetujuan terbatas pengguna (CP9E): terapkan migration 9B pada development production_management saja'];
$checks = [];
$check = function (string $name, bool $ok, mixed $detail = null) use (&$checks) {
    $checks[] = ['check' => $name, 'pass' => $ok, 'detail' => $detail];

    return $ok;
};
$finish = function (int $code) use (&$r, &$checks) {
    $r['checks'] = $checks;
    file_put_contents(__DIR__.'/../../docs/redesign/evidence/phase-9/dev-upstream-restrict-apply.json', json_encode($r, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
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
$sequences = fn () => array_map(fn ($x) => implode(' ', (array) $x), DB::select("select sequencename, coalesce(last_value::text, 'null') from pg_sequences where schemaname = 'public' order by 1"));
$repo = fn () => DB::table('migrations')->orderBy('id')->get(['migration', 'batch'])->map(fn ($x) => "{$x->migration}#{$x->batch}")->all();
$data = function () {
    $out = [];
    foreach (array_column(DB::select("select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1"), 'table_name') as $t) {
        $s = DB::selectOne("select count(*)::int n, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) h from \"$t\" t");
        $out[$t] = "{$s->n}:{$s->h}";
    }

    return $out;
};
$orphans = function () {
    $n = 0;
    foreach (DB::select("select conrelid::regclass::text t, confrelid::regclass::text p, (select attname from pg_attribute where attrelid = conrelid and attnum = conkey[1]) c from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace") as $f) {
        $n += (int) DB::selectOne("select count(*) n from {$f->t} x left join {$f->p} y on y.id = x.{$f->c} where y.id is null")->n;
    }

    return $n;
};
$rule = fn (array $c, string $n) => substr($c[$n]['def'] ?? '', strrpos($c[$n]['def'] ?? ' ', ' ') + 1);

// ── 1. Preconditions ──
$files = collect(glob(base_path('database/migrations/*.php')))->map(fn ($f) => basename($f, '.php'));
$ran = DB::table('migrations')->pluck('migration');
$c0 = $constraints();
$activity = DB::select('select pid from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()');
$ok = $check('APP_ENV=local, production_management, PostgreSQL 18.7 lokal', app()->environment() === 'local' && DB::selectOne('select current_database() d')->d === DEV_DB
        && str_starts_with(DB::selectOne("select current_setting('server_version') v")->v, '18.7') && in_array(config('database.connections.pgsql.host'), ['127.0.0.1', 'localhost'], true))
    & $check('tidak ada sesi lain / prepared transaction', $activity === [] && (int) DB::selectOne('select count(*) n from pg_prepared_xacts')->n === 0)
    & $check('32 file, 31 tercatat, hanya 9B pending', $files->count() === 32 && $ran->count() === 31 && $files->diff($ran)->values()->all() === [MIGRATION_NAME])
    & $check('kelima FK hulu CASCADE (atribut baseline)', collect(UP)->every(fn ($f, $n) => ($c0[$n]['def'] ?? '') === "FOREIGN KEY ({$f[1]}) REFERENCES {$f[2]}(id) ON DELETE CASCADE" && $c0[$n]['confupdtype'] === 'a' && $c0[$n]['confmatchtype'] === 's' && ! $c0[$n]['condeferrable'] && $c0[$n]['convalidated']))
    & $check('enam FK lain RESTRICT; unique 5B ada', collect(SIX)->every(fn ($n) => $rule($c0, $n) === 'RESTRICT') && isset($c0['invoices_job_sheet_id_unique'], $c0['receipts_invoice_id_unique']))
    & $check('tanpa orphan', $orphans() === 0);

// ── 2. Backup still valid and matching (file-only reads; development identical to the 9D snapshot) ──
$file = getenv('HOME').BACKUP;
$sha = is_file($file) ? hash_file('sha256', $file) : null;
$schemaSql = (string) shell_exec('pg_restore -s -f - '.escapeshellarg($file).' 2>/dev/null');
$ruleInDump = fn (string $n) => preg_match('/ADD CONSTRAINT '.$n.' FOREIGN KEY .*?ON DELETE (\w+)/s', $schemaSql, $m) ? $m[1] : null;
$migData = (string) shell_exec('pg_restore -a -t migrations -f - '.escapeshellarg($file).' 2>/dev/null');
preg_match('/COPY public\.migrations .*?;\n(.*?)\n\\\\\./s', $migData, $mm);
$dumpMig = array_values(array_filter(array_map(fn ($l) => explode("\t", $l)[1] ?? null, explode("\n", $mm[1] ?? ''))));
$r['backup'] = ['file' => '~'.BACKUP, 'sha256' => $sha, 'mode' => is_file($file) ? substr(sprintf('%o', fileperms($file)), -3) : null,
    'dump_rules' => ['up' => array_map($ruleInDump, array_keys(UP)), 'six' => array_map($ruleInDump, SIX)], 'dump_migrations' => count($dumpMig)];
$ok = $ok & $check('backup ada, SHA-256 cocok, mode 600, dapat dibaca', $sha === BACKUP_SHA && $r['backup']['mode'] === '600' && $schemaSql !== '', $sha);
$ok = $ok & $check('isi backup: 31 migration (7C & 8E ada, 9B tidak), hulu CASCADE ×5, enam lain RESTRICT', count($dumpMig) === 31 && in_array('2026_12_09_000000_restrict_vendor_foreign_keys_on_delete', $dumpMig, true)
    && in_array('2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete', $dumpMig, true) && ! in_array(MIGRATION_NAME, $dumpMig, true)
    && $r['backup']['dump_rules'] === ['up' => array_fill(0, 5, 'CASCADE'), 'six' => array_fill(0, 6, 'RESTRICT')], $r['backup']['dump_rules']);
$snap9d = json_decode((string) shell_exec('git -C '.escapeshellarg(base_path()).' show '.SNAPSHOT_COMMIT.':docs/redesign/evidence/phase-9/dev-upstream-restrict-preflight.json'), true)['snapshot'] ?? [];
$data0 = $data();
$ok = $ok & $check('data development identik dengan snapshot 9D (20 tabel, jumlah + md5)', count($snap9d) === 20 && collect($snap9d)->every(fn ($v, $t) => ($data0[$t] ?? null) === "{$v['rows']}:{$v['md5']}"));

// ── 3. Snapshot before ──
$cols0 = $columns();
$idx0 = $indexes();
$seq0 = $sequences();
$repo0 = $repo();
$lastBatch = (int) DB::table('migrations')->max('batch');
$r['before'] = ['repository' => $repo0, 'constraints' => $c0, 'indexes' => $idx0, 'sequences' => $seq0, 'data' => $data0, 'orphans' => $orphans()];
if (! $ok) {
    $finish(1);
}

// ── 4. Migrate 9B once ──
$t0 = microtime(true);
$r['migrate'] = ['command' => 'php artisan migrate --path='.MIGRATION_PATH, 'started_at' => gmdate('Y-m-d\TH:i:s\Z')];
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
$r['migrate'] += ['finished_at' => gmdate('Y-m-d\TH:i:s\Z'), 'exit' => $code, 'output' => $out, 'error' => $err, 'ms' => (int) ((microtime(true) - $t0) * 1000),
    'batch' => DB::table('migrations')->where('migration', MIGRATION_NAME)->value('batch')];
if (! $check('migrate --path 9B exit 0', $code === 0, $out ?? $err)) {
    $r['after_failure'] = ['recorded' => DB::table('migrations')->where('migration', MIGRATION_NAME)->count(), 'constraints_identical' => $constraints() == $c0, 'data_identical' => $data() === $data0];
    $finish(1); // no retry, no manual schema change, no rollback
}

// ── 5. Post-migration verification ──
$c1 = $constraints();
$check('kelima FK hulu → RESTRICT', collect(UP)->every(fn ($f, $n) => $c1[$n]['def'] === "FOREIGN KEY ({$f[1]}) REFERENCES {$f[2]}(id) ON DELETE RESTRICT"));
$check('enam FK lain tetap RESTRICT; total 11 FK RESTRICT', collect(SIX)->every(fn ($n) => $c1[$n] == $c0[$n]) && collect($c1)->filter(fn ($c) => str_starts_with($c['def'], 'FOREIGN KEY'))->every(fn ($c) => str_ends_with($c['def'], 'ON DELETE RESTRICT')));
$check('nama, ON UPDATE NO ACTION, MATCH SIMPLE, NOT DEFERRABLE, validated tetap', collect(array_keys(UP))->every(fn ($n) => array_diff_key($c1[$n], ['def' => 1]) == array_diff_key($c0[$n], ['def' => 1])));
$check('kolom (termasuk NOT NULL) identik', $columns() === $cols0);
$check('index identik; unique 5B & constraint lain identik', $indexes() === $idx0 && collect($c1)->except(array_keys(UP))->all() == collect($c0)->except(array_keys(UP))->all());
// CP10A: the run of 2026-12-09 (evidence dev-upstream-restrict-apply.json, 35/36) used a blanket "sequence
// identik" check and flagged migrations_id_seq 38 → 39 caused by the allowed 9B row. Precise rule: the 14
// non-migrations sequences are identical; migrations_id_seq = before + 1 = id of the single 9B row.
// Post-migration verification is the separate read-only script upstream-restrict-dev-verify.php.
$seqMap = fn (array $s) => collect($s)->mapWithKeys(fn ($x) => [explode(' ', $x)[0] => explode(' ', $x)[1]])->all();
[$sBefore, $sAfter] = [$seqMap($seq0), $seqMap($sequences())];
$check('sequence bisnis identik (14); migrations_id_seq = sebelum + 1 = id baris 9B', collect($sBefore)->except('migrations_id_seq')->all() === collect($sAfter)->except('migrations_id_seq')->all()
    && (int) $sAfter['migrations_id_seq'] === (int) $sBefore['migrations_id_seq'] + 1 && (int) $sAfter['migrations_id_seq'] === (int) DB::table('migrations')->where('migration', MIGRATION_NAME)->value('id'),
    ['migrations_id_seq' => [$sBefore['migrations_id_seq'], $sAfter['migrations_id_seq']]]);
$data1 = $data();
$check('data identik (hanya +1 baris migrations)', collect($data0)->except('migrations')->all() === collect($data1)->except('migrations')->all() && (int) explode(':', $data1['migrations'])[0] === (int) explode(':', $data0['migrations'])[0] + 1);
$check('9B tercatat tepat satu kali di batch baru', DB::table('migrations')->where('migration', MIGRATION_NAME)->count() === 1 && $r['migrate']['batch'] === $lastBatch + 1, $r['migrate']['batch']);
$check('tidak ada migration lain; 0 pending', array_slice($repo(), 0, count($repo0)) === $repo0 && count($repo()) === count($repo0) + 1 && $files->diff(DB::table('migrations')->pluck('migration'))->isEmpty());
$check('tanpa orphan', $orphans() === 0);
exec('git -C '.escapeshellarg(base_path()).' status --porcelain -- app resources routes database/migrations', $gitOut);
$check('tidak ada perubahan kode/Finance/template cetak/migration', $gitOut === [], $gitOut);
$r['after'] = ['constraints' => array_intersect_key($c1, UP)];

// ── 6. Smoke test (no writes) ──
$http = $app->make(HttpKernel::class);
$get = function (?User $user, string $uri) use ($http): int {
    Auth::forgetGuards();
    $user && Auth::guard('web')->setUser($user);

    return $http->handle(Request::create($uri, 'GET'))->getStatusCode();
};
$as = fn (string $role) => User::where('role', $role)->orderBy('id')->first();
$r['smoke'] = [];
foreach ([
    ['Login (tamu)', null, '/login', 200], ['Dashboard · customer', User::ROLE_CUSTOMER, '/dashboard', 200], ['Dashboard · staff DPB', User::ROLE_STAFF_DPB, '/dashboard', 200],
    ['Customer · Inquiry', User::ROLE_CUSTOMER, '/inquiries', 200], ['Customer · Quotation', User::ROLE_CUSTOMER, '/quotations', 200], ['Customer · Invoice', User::ROLE_CUSTOMER, '/customer/invoices', 200],
    ['DPB · Inquiry', User::ROLE_STAFF_DPB, '/dpb/inquiries', 200], ['DPB · Quotation', User::ROLE_STAFF_DPB, '/dpb/quotations', 200], ['PPC · Job Sheet', User::ROLE_STAFF_PPC, '/ppc/job-sheets', 200],
    ['Logistik · Delivery Order', User::ROLE_STAFF_LOGISTIK, '/logistik/delivery-orders', 200], ['Finance · Invoice', User::ROLE_STAFF_FINANCE, '/finance/invoices', 200],
    ['Otorisasi: customer → DPB Inquiry', User::ROLE_CUSTOMER, '/dpb/inquiries', 403], ['Otorisasi: DPB → Finance Invoice', User::ROLE_STAFF_DPB, '/finance/invoices', 403],
    ['Tamu → DPB Quotation', null, '/dpb/quotations', 302],
] as [$label, $role, $uri, $expected]) {
    $user = $role ? $as($role) : null;
    $status = ($role && ! $user) ? null : $get($user, $uri);
    $r['smoke'][] = compact('label', 'role', 'uri', 'expected', 'status');
    $check("smoke: $label", $status === $expected, $status);
}
Auth::forgetGuards();
$check('smoke tidak menulis ke database (snapshot identik)', $data() === $data1);

$finish(collect($checks)->every(fn ($c) => $c['pass']) ? 0 : 1);
