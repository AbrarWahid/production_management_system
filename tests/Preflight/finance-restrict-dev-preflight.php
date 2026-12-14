<?php

/*
 * Phase 9 · Checkpoint 8F — READ-ONLY preflight of the development database for migration
 * 2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete. Refuses any database other than
 * `production_management` (APP_ENV=local); every query runs inside a READ ONLY transaction that is rolled
 * back. Never writes to the database; prints no credentials.
 *
 * Run: php tests/Preflight/finance-restrict-dev-preflight.php → docs/redesign/evidence/phase-9/dev-finance-restrict-preflight.json
 */

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

const DEV_DB = 'production_management';
const M8E = '2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete';
const M7C = '2026_12_09_000000_restrict_vendor_foreign_keys_on_delete';
const FOUR = [
    'receipts_invoice_id_foreign' => ['receipts', 'invoice_id', 'invoices'],
    'invoices_job_sheet_id_foreign' => ['invoices', 'job_sheet_id', 'job_sheets'],
    'outbound_pos_job_sheet_id_foreign' => ['outbound_pos', 'job_sheet_id', 'job_sheets'],
    'delivery_orders_job_sheet_id_foreign' => ['delivery_orders', 'job_sheet_id', 'job_sheets'],
];
const VENDOR = ['outbound_pos_vendor_id_foreign' => 'vendor_id', 'vendor_quotations_vendor_id_foreign' => 'vendor_id'];

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment() !== 'local' || DB::connection()->getDriverName() !== 'pgsql' || DB::selectOne('select current_database() d')->d !== DEV_DB) {
    fwrite(STDERR, 'Menolak berjalan: hanya untuk '.DEV_DB." dengan APP_ENV=local\n");
    exit(2);
}

DB::beginTransaction();
DB::statement('SET TRANSACTION READ ONLY');
try {
    $r = [];
    $r['identity'] = (array) DB::selectOne("select current_database() db, current_setting('server_version') pg_version, coalesce(host(inet_server_addr()), 'unix-socket') server_addr,
        inet_server_port() server_port, current_setting('cluster_name') cluster_name, current_setting('transaction_read_only') read_only, current_user db_user_is_set");
    $r['identity']['db_user_is_set'] = true; // do not report the role name
    $r['identity']['app_env'] = app()->environment();
    $r['identity']['config_host'] = config('database.connections.pgsql.host');
    $r['identity']['config_port'] = (string) config('database.connections.pgsql.port');

    $files = collect(glob(base_path('database/migrations/*.php')))->map(fn ($f) => basename($f, '.php'))->sort()->values();
    $ran = DB::table('migrations')->orderBy('id')->get(['migration', 'batch']);
    $r['migrations'] = ['files' => $files->count(), 'ran' => $ran->count(), 'last_batch' => (int) $ran->max('batch'),
        'pending' => $files->diff($ran->pluck('migration'))->values()->all(), 'ran_without_file' => $ran->pluck('migration')->diff($files)->values()->all(),
        '7c_batch' => $ran->firstWhere('migration', M7C)?->batch, '8e_recorded' => $ran->contains('migration', M8E),
        'duplicates' => $ran->pluck('migration')->duplicates()->values()->all()];

    $fk = fn (string $name) => (array) DB::selectOne("select conname, conrelid::regclass::text tbl, confrelid::regclass::text ref, pg_get_constraintdef(oid) def, confupdtype, confmatchtype, condeferrable, condeferred, convalidated,
        (select string_agg(attname, ',') from pg_attribute where attrelid = conrelid and attnum = any(conkey)) cols,
        (select string_agg(attname, ',') from pg_attribute where attrelid = confrelid and attnum = any(confkey)) refcols from pg_constraint where conname = ?", [$name]);
    $notNull = fn (string $t, string $c) => DB::selectOne('select is_nullable from information_schema.columns where table_name = ? and column_name = ?', [$t, $c])->is_nullable === 'NO';
    $r['finance_fks'] = [];
    foreach (FOUR as $name => [$table, $col, $parent]) {
        $c = $fk($name);
        $c['not_null'] = $notNull($table, $col);
        $c['matches_8e_baseline'] = ($c['def'] ?? '') === "FOREIGN KEY ($col) REFERENCES $parent(id) ON DELETE CASCADE" && $c['confupdtype'] === 'a' && $c['confmatchtype'] === 's' && ! $c['condeferrable'] && $c['convalidated'] && $c['not_null'];
        $r['finance_fks'][$name] = $c;
    }
    $r['vendor_fks'] = collect(VENDOR)->map(fn ($col, $name) => $fk($name))->all();
    $r['unique_5b'] = array_map(fn ($x) => (array) $x, DB::select("select conname, pg_get_constraintdef(oid) def from pg_constraint where conname in ('invoices_job_sheet_id_unique', 'receipts_invoice_id_unique') order by 1"));
    $r['fk_rules_all'] = array_count_values(array_map(fn ($x) => substr($x->d, strrpos($x->d, 'ON DELETE ') + 10), DB::select("select pg_get_constraintdef(oid) d from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace")));

    $count = fn (string $t, string $where = 'true') => (int) DB::selectOne("select count(*) n from $t where $where")->n;
    $r['counts'] = ['vendors' => $count('vendors'), 'vendor_quotations' => $count('vendor_quotations'), 'outbound_pos' => $count('outbound_pos'), 'job_sheets' => $count('job_sheets'),
        'delivery_orders' => $count('delivery_orders'), 'invoices' => $count('invoices'), 'receipts' => $count('receipts'), 'customers' => $count('users', "role = 'customer'"),
        'users' => $count('users'), 'inquiries' => $count('inquiries'), 'quotations' => $count('quotations'), 'purchase_orders' => $count('purchase_orders')];
    $r['orphans'] = collect(FOUR)->mapWithKeys(fn ($f, $name) => [$name => (int) DB::selectOne("select count(*) n from {$f[0]} c left join {$f[2]} p on p.id = c.{$f[1]} where p.id is null")->n])->all();

    $r['snapshot'] = [];
    foreach (array_column(DB::select("select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1"), 'table_name') as $t) {
        $s = DB::selectOne("select count(*)::int n, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) h from \"$t\" t");
        $r['snapshot'][$t] = ['rows' => $s->n, 'md5' => $s->h];
    }

    $affected = ['receipts', 'invoices', 'outbound_pos', 'delivery_orders', 'job_sheets'];
    $r['lock_targets'] = collect($affected)->mapWithKeys(fn ($t) => [$t => [
        'rows' => $count($t), 'total_size' => DB::selectOne('select pg_size_pretty(pg_total_relation_size(?::regclass)) s', [$t])->s,
        'indexes' => array_column(DB::select('select indexname from pg_indexes where tablename = ? order by 1', [$t]), 'indexname'),
    ]])->all();
    $r['activity'] = array_map(fn ($a) => (array) $a, DB::select("select pid, application_name, state, backend_type, extract(epoch from now() - xact_start)::int xact_age_s, wait_event_type
        from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() order by xact_start nulls last"));
    $r['foreign_locks'] = array_map(fn ($l) => (array) $l, DB::select('select l.pid, l.relation::regclass::text rel, l.mode, l.granted from pg_locks l
        where l.relation = any(array[?::regclass, ?::regclass, ?::regclass, ?::regclass, ?::regclass]) and l.pid <> pg_backend_pid()', $affected));
    $r['prepared_xacts'] = (int) DB::selectOne('select count(*) n from pg_prepared_xacts')->n;

    $r['checks'] = [
        'app_env_local' => $r['identity']['app_env'] === 'local',
        'database_is_development' => $r['identity']['db'] === DEV_DB,
        'instance_is_local' => in_array($r['identity']['server_addr'], ['127.0.0.1', '::1', 'unix-socket'], true) && in_array($r['identity']['config_host'], ['127.0.0.1', 'localhost'], true),
        'files_31_ran_30' => $r['migrations']['files'] === 31 && $r['migrations']['ran'] === 30,
        'only_8e_pending' => $r['migrations']['pending'] === [M8E],
        '8e_not_recorded' => ! $r['migrations']['8e_recorded'],
        '7c_recorded' => $r['migrations']['7c_batch'] !== null,
        'repository_consistent' => $r['migrations']['ran_without_file'] === [] && $r['migrations']['duplicates'] === [],
        'four_fks_cascade_baseline' => collect($r['finance_fks'])->every(fn ($c) => $c['matches_8e_baseline']),
        'vendor_fks_restrict' => collect($r['vendor_fks'])->every(fn ($c) => str_ends_with($c['def'], 'ON DELETE RESTRICT') && ! $c['condeferrable'] && $c['convalidated']),
        'unique_5b_present' => count($r['unique_5b']) === 2,
        'no_orphans' => array_sum($r['orphans']) === 0,
        'no_other_sessions_or_long_xacts' => $r['activity'] === [],
        'no_foreign_locks' => $r['foreign_locks'] === [],
        'no_prepared_transactions' => $r['prepared_xacts'] === 0,
    ];
} finally {
    DB::rollBack();
}

file_put_contents(__DIR__.'/../../docs/redesign/evidence/phase-9/dev-finance-restrict-preflight.json', json_encode($r, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
$pass = count(array_filter($r['checks']));
foreach ($r['checks'] as $k => $v) {
    echo ($v ? 'PASS ' : 'FAIL ')."$k\n";
}
echo "{$pass}/".count($r['checks'])." pemeriksaan lulus\n";
exit($pass === count($r['checks']) ? 0 : 1);
