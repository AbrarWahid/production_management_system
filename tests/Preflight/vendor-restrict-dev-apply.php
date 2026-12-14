<?php

/*
 * Phase 9 · Checkpoint 7F — controlled application of migration 7C on the DEVELOPMENT database
 * `production_management` (explicitly approved: fresh backup + `migrate --path` for 7C only).
 * Stops without migrating on any failed precondition. No rollback is performed automatically.
 * Credentials are never printed.
 *
 * Run: php tests/Preflight/vendor-restrict-dev-apply.php → docs/redesign/evidence/phase-9/dev-vendor-restrict-apply.json
 */

use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Contracts\Http\Kernel as HttpKernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

const DEV_DB = 'production_management';
const MIGRATION_PATH = 'database/migrations/2026_12_09_000000_restrict_vendor_foreign_keys_on_delete.php';
const MIGRATION_NAME = '2026_12_09_000000_restrict_vendor_foreign_keys_on_delete';
const FK_NAMES = ['outbound_pos_vendor_id_foreign', 'vendor_quotations_vendor_id_foreign'];

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
config(['session.driver' => 'array', 'cache.default' => 'array']); // smoke requests must not write sessions/cache rows

$r = ['started_at' => date('c'), 'approval' => 'Persetujuan eksplisit pengguna (CP7F): "Setuju + backup baru"'];
$checks = [];
$check = function (string $name, bool $ok, mixed $detail = null) use (&$checks) {
    $checks[] = ['check' => $name, 'pass' => $ok, 'detail' => $detail];

    return $ok;
};
$finish = function (int $code) use (&$r, &$checks) {
    $r['checks'] = $checks;
    $r['finished_at'] = date('c');
    file_put_contents(__DIR__.'/../../docs/redesign/evidence/phase-9/dev-vendor-restrict-apply.json', json_encode($r, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    $pass = 0;
    foreach ($checks as $c) {
        $pass += $c['pass'] ? 1 : 0;
        echo ($c['pass'] ? 'PASS ' : 'FAIL ').$c['check'].($c['detail'] !== null ? '  '.json_encode($c['detail'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '')."\n";
    }
    echo "{$pass}/".count($checks)." pemeriksaan lulus\n";
    exit($code);
};

$cfg = config('database.connections.pgsql');
$fk = fn () => collect(DB::select('select conname, pg_get_constraintdef(oid) def, confupdtype, confmatchtype, condeferrable, condeferred, convalidated from pg_constraint where conname in (?, ?) order by conname', FK_NAMES))->map(fn ($x) => (array) $x)->all();
$snapshot = function () {
    $out = [];
    foreach (array_column(DB::select("select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1"), 'table_name') as $t) {
        $row = DB::selectOne("select count(*)::int n, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) h from \"$t\" t");
        $out[$t] = "{$row->n}:{$row->h}";
    }

    return $out;
};
$otherConstraints = fn () => array_map(fn ($x) => implode(' | ', (array) $x), DB::select("select conrelid::regclass::text, conname, pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace and conname not in (?, ?) order by 1, 2", FK_NAMES));
$run = function (array $cmd) use ($cfg): array {
    $env = array_merge(getenv(), ['PGPASSWORD' => (string) $cfg['password'], 'PGHOST' => $cfg['host'], 'PGPORT' => (string) $cfg['port'], 'PGUSER' => $cfg['username']]);
    $p = proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, null, $env);
    $out = stream_get_contents($pipes[1]);
    $err = stream_get_contents($pipes[2]);

    return ['exit' => proc_close($p), 'stdout' => $out, 'stderr' => trim($err)];
};

// ── 1. Preconditions (STOP without migrating on any failure) ──
$ran = DB::table('migrations')->pluck('migration');
$files = collect(glob(base_path('database/migrations/*.php')))->map(fn ($f) => basename($f, '.php'));
$pending = $files->diff($ran)->values()->all();
$fkBefore = $fk();
$activity = DB::select('select pid, state, extract(epoch from now() - xact_start)::int age from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()');
$ok = $check('APP_ENV=local', app()->environment() === 'local')
    & $check('database = production_management', DB::selectOne('select current_database() d')->d === DEV_DB)
    & $check('7C satu-satunya migration pending', $pending === [MIGRATION_NAME], $pending)
    & $check('kedua FK masih CASCADE dengan atribut baseline', collect($fkBefore)->every(fn ($c) => $c['def'] === 'FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE' && $c['confupdtype'] === 'a' && $c['confmatchtype'] === 's' && ! $c['condeferrable'] && $c['convalidated']) && count($fkBefore) === 2)
    & $check('unique CP5B ada', (int) DB::selectOne("select count(*) n from pg_constraint where conname in ('invoices_job_sheet_id_unique', 'receipts_invoice_id_unique')")->n === 2)
    & $check('tidak ada sesi lain / transaksi panjang', $activity === [], $activity);
$r['before'] = ['migrations_ran' => $ran->count(), 'last_batch' => (int) DB::table('migrations')->max('batch'), 'vendor_fks' => $fkBefore];
if (! $ok) {
    $finish(1);
}

// ── 2. Fresh backup from an exported snapshot, verified ──
$src = new PDO("pgsql:host={$cfg['host']};port={$cfg['port']};dbname=".DEV_DB, $cfg['username'], $cfg['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$src->exec('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
$snapId = $src->query('select pg_export_snapshot()')->fetchColumn();
$file = getenv('HOME').'/pms-backups/production_management-pre-cp7f-'.date('Ymd-His').'.dump';
if (file_exists($file)) {
    $check('file backup baru belum ada', false, $file);
    $finish(1);
}
umask(0077);
$dump = $run(['pg_dump', '-Fc', '--snapshot='.$snapId, '-d', DEV_DB, '-f', $file]);
$src->exec('COMMIT');
$src = null;
chmod($file, 0600);
$toc = $run(['pg_restore', '--list', $file]);
$lines = preg_split('/\R/', $toc['stdout']);
$has = fn (string $re) => count(preg_grep($re, $lines)) > 0;
$r['backup'] = ['file' => str_replace(getenv('HOME'), '~', $file), 'exit' => $dump['exit'], 'size_bytes' => filesize($file), 'mode' => substr(sprintf('%o', fileperms($file)), -3), 'sha256' => hash_file('sha256', $file),
    'toc_entries' => count(array_filter($lines, fn ($l) => $l !== '' && $l[0] !== ';')), 'table_data_entries' => count(preg_grep('/ TABLE DATA /', $lines))];
$ok = $check('pg_dump exit 0 tanpa stderr', $dump['exit'] === 0 && $dump['stderr'] === '', $dump['stderr'] ?: null)
    & $check('backup tidak kosong & mode 600', $r['backup']['size_bytes'] > 0 && $r['backup']['mode'] === '600')
    & $check('TOC terbaca dan memuat kedua FK vendor + unique CP5B', $toc['exit'] === 0
        && $has('/FK CONSTRAINT public outbound_pos outbound_pos_vendor_id_foreign/') && $has('/FK CONSTRAINT public vendor_quotations vendor_quotations_vendor_id_foreign/')
        && $has('/CONSTRAINT public invoices invoices_job_sheet_id_unique/') && $has('/CONSTRAINT public receipts receipts_invoice_id_unique/'));
if (! $ok) {
    $finish(1);
}

// ── 3. Migrate 7C only ──
$dataBefore = $snapshot();
$othersBefore = $otherConstraints();
$t0 = microtime(true);
try {
    $code = Artisan::call('migrate', ['--path' => MIGRATION_PATH]);
    $migrateOut = preg_replace('/\s+/', ' ', trim(Artisan::output()));
} catch (Throwable $e) {
    $code = 1;
    $migrateOut = class_basename($e).': '.mb_substr($e->getMessage(), 0, 200);
}
$r['migrate'] = ['command' => 'php artisan migrate --path='.MIGRATION_PATH, 'exit' => $code, 'output' => $migrateOut, 'ms' => (int) ((microtime(true) - $t0) * 1000)];
if (! $check('migrate --path 7C exit 0', $code === 0, $migrateOut)) {
    $r['after_failure'] = ['vendor_fks' => $fk(), 'recorded' => DB::table('migrations')->where('migration', MIGRATION_NAME)->count()];
    $finish(1); // no manual constraint changes; investigate
}

// ── 4. Post-migration verification ──
$fkAfter = $fk();
$r['after'] = ['vendor_fks' => $fkAfter, 'migrations_ran' => DB::table('migrations')->count(), 'batch_7c' => DB::table('migrations')->where('migration', MIGRATION_NAME)->value('batch')];
$check('kedua FK RESTRICT', collect($fkAfter)->every(fn ($c) => $c['def'] === 'FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT') && count($fkAfter) === 2);
$check('nama, ON UPDATE NO ACTION, MATCH SIMPLE, NOT DEFERRABLE, validated tetap', array_map(fn ($c) => array_diff_key($c, ['def' => 1]), $fkAfter) == array_map(fn ($c) => array_diff_key($c, ['def' => 1]), $fkBefore));
$check('7C tercatat tepat satu kali, batch baru', DB::table('migrations')->where('migration', MIGRATION_NAME)->count() === 1 && $r['after']['batch_7c'] === $r['before']['last_batch'] + 1, $r['after']['batch_7c']);
$check('tidak ada migration lain yang dijalankan', $r['after']['migrations_ran'] === $r['before']['migrations_ran'] + 1 && $files->diff(DB::table('migrations')->pluck('migration'))->isEmpty());
$check('constraint lain (termasuk unique CP5B) identik', $otherConstraints() === $othersBefore);
$dataAfter = $snapshot();
$changed = array_keys(array_diff_assoc($dataAfter, $dataBefore));
$check('jumlah baris + md5 seluruh tabel identik (kecuali baris migrations 7C)', $changed === ['migrations'] && explode(':', $dataAfter['migrations'])[0] === (string) ((int) explode(':', $dataBefore['migrations'])[0] + 1), $changed);

// ── 5. Smoke test (HTTP + role authorization), in-process; no DB writes ──
$http = $app->make(HttpKernel::class);
$get = function (?User $user, string $uri) use ($http): int {
    Auth::forgetGuards();
    $user && Auth::guard('web')->setUser($user);
    $response = $http->handle(Request::create($uri, 'GET'));

    return $response->getStatusCode();
};
$as = fn (string $role) => User::where('role', $role)->orderBy('id')->first();
$smoke = [
    ['Logistik · PO Vendor (index)', User::ROLE_STAFF_LOGISTIK, '/logistik/outbound-pos', 200],
    ['Finance · Pembayaran Vendor', User::ROLE_STAFF_FINANCE, '/finance/vendor-payments', 200],
    ['DPB · Job Sheet', User::ROLE_STAFF_DPB, '/dpb/job-sheets', 200],
    ['DPB · Inquiry (index; tidak ada inquiry untuk detail)', User::ROLE_STAFF_DPB, '/dpb/inquiries', 200],
    ['Otorisasi: Finance → PO Vendor Logistik', User::ROLE_STAFF_FINANCE, '/logistik/outbound-pos', 403],
    ['Otorisasi: Customer → Pembayaran Vendor', User::ROLE_CUSTOMER, '/finance/vendor-payments', 403],
    ['Otorisasi: Logistik → Job Sheet DPB', User::ROLE_STAFF_LOGISTIK, '/dpb/job-sheets', 403],
];
$r['smoke'] = [];
foreach ($smoke as [$label, $role, $uri, $expected]) {
    $user = $as($role);
    $status = $user ? $get($user, $uri) : null;
    $r['smoke'][] = ['page' => $label, 'role' => $role, 'uri' => $uri, 'expected' => $expected, 'status' => $status];
    $check("smoke: $label", $status === $expected, $status);
}
$guest = $get(null, '/logistik/outbound-pos');
$check('smoke: tamu diarahkan ke login', $guest === 302, $guest);
Auth::forgetGuards();

// ── 6. Rejection probe in a rolled-back transaction (explicit ids → no sequence advances) ──
$seqBefore = array_map(fn ($x) => (array) $x, DB::select("select sequencename, last_value from pg_sequences where schemaname = 'public' order by 1"));
$probe = [];
DB::beginTransaction();
try {
    $id = 900000001;
    $now = now();
    $customer = User::where('role', User::ROLE_CUSTOMER)->value('id');
    DB::table('vendors')->insert(['id' => $id, 'name' => 'Vendor Probe CP7F', 'created_at' => $now, 'updated_at' => $now]);
    DB::table('inquiries')->insert(['id' => $id, 'customer_id' => $customer, 'document_number' => 'RFQ-PROBE-7F', 'request_type' => 'Produksi Rekayasa', 'description' => 'probe', 'details' => '[]', 'feasibility_status' => 'feasible_outhouse', 'created_at' => $now, 'updated_at' => $now]);
    DB::table('vendor_quotations')->insert(['id' => $id, 'inquiry_id' => $id, 'vendor_id' => $id, 'amount' => 1, 'status' => 'pending', 'created_at' => $now, 'updated_at' => $now]);
    DB::table('quotations')->insert(['id' => $id, 'inquiry_id' => $id, 'quotation_number' => 'Q-PROBE-7F', 'products' => '[]', 'total_amount' => 1, 'status' => 'approved', 'created_at' => $now, 'updated_at' => $now]);
    DB::table('purchase_orders')->insert(['id' => $id, 'quotation_id' => $id, 'po_number' => 'PO-PROBE-7F', 'issued_date' => '2026-12-09', 'created_at' => $now, 'updated_at' => $now]);
    DB::table('job_sheets')->insert(['id' => $id, 'po_id' => $id, 'job_sheet_number' => 'JS-PROBE-7F', 'execution_type' => 'outhouse', 'status' => 'completed', 'delivery_date' => '2026-12-09', 'created_at' => $now, 'updated_at' => $now]);
    DB::table('outbound_pos')->insert(['id' => $id, 'job_sheet_id' => $id, 'vendor_id' => $id, 'po_number' => 'POV-PROBE-7F', 'status' => 'completed', 'amount' => 1, 'payment_status' => 'paid', 'created_at' => $now, 'updated_at' => $now]);
    try {
        DB::statement('savepoint probe');
        DB::delete('delete from vendors where id = ?', [$id]);
        $probe['delete_vendor_with_po_and_quotation'] = 'TERHAPUS (tidak diharapkan)';
    } catch (Illuminate\Database\QueryException $e) {
        DB::statement('rollback to savepoint probe');
        $probe['delete_vendor_with_po_and_quotation'] = $e->errorInfo[0] ?? 'unknown';
    }
    $probe['po_still_there'] = DB::table('outbound_pos')->where('id', $id)->exists();
} finally {
    DB::rollBack();
}
$probe['probe_rows_left'] = DB::table('vendors')->where('id', 900000001)->exists() || DB::table('outbound_pos')->where('id', 900000001)->exists();
$r['probe'] = $probe;
$check('probe: hapus vendor dengan PO + VQ ditolak 23001', $probe['delete_vendor_with_po_and_quotation'] === '23001' && $probe['po_still_there'], $probe['delete_vendor_with_po_and_quotation']);
$check('probe: tidak ada data uji tertinggal & sequence tidak bergerak', ! $probe['probe_rows_left'] && array_map(fn ($x) => (array) $x, DB::select("select sequencename, last_value from pg_sequences where schemaname = 'public' order by 1")) == $seqBefore);
$check('data akhir identik dengan sesudah migration', $snapshot() === $dataAfter);

$finish(collect($checks)->every(fn ($c) => $c['pass']) ? 0 : 1);
