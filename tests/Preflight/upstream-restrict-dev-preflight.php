<?php

/*
 * Phase 9 · Checkpoint 9C — READ-ONLY preflight of the development database for migration
 * 2026_12_11_000000_restrict_upstream_foreign_keys_on_delete. Refuses any database other than
 * `production_management` (APP_ENV=local); every query runs inside a READ ONLY transaction that is rolled
 * back. Never writes to the database; prints no credentials.
 *
 * Run: php tests/Preflight/upstream-restrict-dev-preflight.php → docs/redesign/evidence/phase-9/dev-upstream-restrict-preflight.json
 */

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

const DEV_DB = 'production_management';
const M9B = '2026_12_11_000000_restrict_upstream_foreign_keys_on_delete';
const M8E = '2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete';
const M7C = '2026_12_09_000000_restrict_vendor_foreign_keys_on_delete';
// name => [table, column, parent, expected ON DELETE]
const FKS = [
    'job_sheets_po_id_foreign' => ['job_sheets', 'po_id', 'purchase_orders', 'CASCADE'],
    'purchase_orders_quotation_id_foreign' => ['purchase_orders', 'quotation_id', 'quotations', 'CASCADE'],
    'quotations_inquiry_id_foreign' => ['quotations', 'inquiry_id', 'inquiries', 'CASCADE'],
    'vendor_quotations_inquiry_id_foreign' => ['vendor_quotations', 'inquiry_id', 'inquiries', 'CASCADE'],
    'inquiries_customer_id_foreign' => ['inquiries', 'customer_id', 'users', 'CASCADE'],
    'outbound_pos_vendor_id_foreign' => ['outbound_pos', 'vendor_id', 'vendors', 'RESTRICT'],
    'vendor_quotations_vendor_id_foreign' => ['vendor_quotations', 'vendor_id', 'vendors', 'RESTRICT'],
    'receipts_invoice_id_foreign' => ['receipts', 'invoice_id', 'invoices', 'RESTRICT'],
    'invoices_job_sheet_id_foreign' => ['invoices', 'job_sheet_id', 'job_sheets', 'RESTRICT'],
    'outbound_pos_job_sheet_id_foreign' => ['outbound_pos', 'job_sheet_id', 'job_sheets', 'RESTRICT'],
    'delivery_orders_job_sheet_id_foreign' => ['delivery_orders', 'job_sheet_id', 'job_sheets', 'RESTRICT'],
];
const LOCK_TABLES = ['job_sheets', 'purchase_orders', 'quotations', 'vendor_quotations', 'inquiries', 'users'];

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
        inet_server_port() server_port, current_setting('cluster_name') cluster_name, current_setting('transaction_read_only') read_only");
    $r['identity'] += ['app_env' => app()->environment(), 'config_host' => config('database.connections.pgsql.host'), 'config_port' => (string) config('database.connections.pgsql.port')];

    $files = collect(glob(base_path('database/migrations/*.php')))->map(fn ($f) => basename($f, '.php'))->sort()->values();
    $ran = DB::table('migrations')->orderBy('id')->get(['migration', 'batch']);
    $r['migrations'] = ['files' => $files->count(), 'ran' => $ran->count(), 'last_batch' => (int) $ran->max('batch'),
        'pending' => $files->diff($ran->pluck('migration'))->values()->all(), 'ran_without_file' => $ran->pluck('migration')->diff($files)->values()->all(),
        'duplicates' => $ran->pluck('migration')->duplicates()->values()->all(),
        '7c_batch' => $ran->firstWhere('migration', M7C)?->batch, '8e_batch' => $ran->firstWhere('migration', M8E)?->batch, '9b_recorded' => $ran->contains('migration', M9B),
        'repository' => $ran->map(fn ($x) => "{$x->migration}#{$x->batch}")->all()];

    $r['fks'] = [];
    foreach (FKS as $name => [$table, $col, $parent, $rule]) {
        $c = (array) DB::selectOne("select conname, conrelid::regclass::text tbl, confrelid::regclass::text ref, pg_get_constraintdef(oid) def, confupdtype, confmatchtype, condeferrable, condeferred, convalidated
            from pg_constraint where conname = ? and conrelid = ?::regclass", [$name, $table]);
        $c['not_null'] = DB::selectOne('select is_nullable from information_schema.columns where table_name = ? and column_name = ?', [$table, $col])->is_nullable === 'NO';
        $c['orphans'] = (int) DB::selectOne("select count(*) n from $table c left join $parent p on p.id = c.$col where p.id is null")->n;
        $c['matches_expected'] = ($c['def'] ?? '') === "FOREIGN KEY ($col) REFERENCES $parent(id) ON DELETE $rule" && $c['confupdtype'] === 'a' && $c['confmatchtype'] === 's' && ! $c['condeferrable'] && $c['convalidated'] && $c['not_null'];
        $r['fks'][$name] = $c;
    }
    $r['fk_rules_all'] = array_count_values(array_map(fn ($x) => substr($x->d, strrpos($x->d, ' ') + 1), DB::select("select pg_get_constraintdef(oid) d from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace")));
    $r['unique_5b'] = array_column(DB::select("select conname from pg_constraint where conname in ('invoices_job_sheet_id_unique', 'receipts_invoice_id_unique') order by 1"), 'conname');
    $r['constraints'] = array_map(fn ($x) => implode(' | ', (array) $x), DB::select("select conrelid::regclass::text, conname, pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace order by 1, 2"));
    $r['indexes'] = array_column(DB::select("select indexdef from pg_indexes where schemaname = 'public' order by indexname"), 'indexdef');
    $r['sequences'] = array_map(fn ($x) => implode(' ', (array) $x), DB::select("select sequencename, coalesce(last_value::text, 'null') from pg_sequences where schemaname = 'public' order by 1"));

    $r['snapshot'] = [];
    foreach (array_column(DB::select("select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1"), 'table_name') as $t) {
        $s = DB::selectOne("select count(*)::int n, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) h from \"$t\" t");
        $r['snapshot'][$t] = ['rows' => $s->n, 'md5' => $s->h];
    }
    $r['customers'] = (int) DB::selectOne("select count(*) n from users where role = 'customer'")->n;

    $r['lock_targets'] = collect(LOCK_TABLES)->mapWithKeys(fn ($t) => [$t => [
        'rows' => (int) DB::selectOne("select count(*) n from $t")->n,
        'total_size' => DB::selectOne('select pg_size_pretty(pg_total_relation_size(?::regclass)) s', [$t])->s,
        'indexes' => array_column(DB::select('select indexname from pg_indexes where tablename = ? order by 1', [$t]), 'indexname'),
    ]])->all();
    $r['activity'] = array_map(fn ($a) => (array) $a, DB::select("select pid, application_name, state, backend_type, extract(epoch from now() - xact_start)::int xact_age_s, wait_event_type
        from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() order by xact_start nulls last"));
    $placeholders = implode(', ', array_fill(0, count(LOCK_TABLES), '?::regclass'));
    $r['foreign_locks'] = array_map(fn ($l) => (array) $l, DB::select("select l.pid, l.relation::regclass::text rel, l.mode, l.granted from pg_locks l where l.relation = any(array[$placeholders]) and l.pid <> pg_backend_pid()", LOCK_TABLES));
    $r['prepared_xacts'] = (int) DB::selectOne('select count(*) n from pg_prepared_xacts')->n;

    $upstream = array_slice(array_keys(FKS), 0, 5);
    $r['checks'] = [
        'app_env_local' => $r['identity']['app_env'] === 'local',
        'database_is_development' => $r['identity']['db'] === DEV_DB,
        'instance_is_local' => in_array($r['identity']['server_addr'], ['127.0.0.1', '::1', 'unix-socket'], true) && in_array($r['identity']['config_host'], ['127.0.0.1', 'localhost'], true),
        'files_32_ran_31' => $r['migrations']['files'] === 32 && $r['migrations']['ran'] === 31,
        'only_9b_pending' => $r['migrations']['pending'] === [M9B],
        '9b_not_recorded' => ! $r['migrations']['9b_recorded'],
        '8e_batch_6' => $r['migrations']['8e_batch'] === 6,
        '7c_recorded' => $r['migrations']['7c_batch'] !== null,
        'repository_consistent' => $r['migrations']['ran_without_file'] === [] && $r['migrations']['duplicates'] === [],
        'five_upstream_cascade_baseline' => collect($upstream)->every(fn ($n) => $r['fks'][$n]['matches_expected']),
        'six_restrict_unchanged' => collect(array_slice(array_keys(FKS), 5))->every(fn ($n) => $r['fks'][$n]['matches_expected']),
        'fk_totals_5_cascade_6_restrict' => $r['fk_rules_all'] == ['CASCADE' => 5, 'RESTRICT' => 6],
        'unique_5b_present' => count($r['unique_5b']) === 2,
        'no_orphans' => collect($r['fks'])->sum('orphans') === 0,
        'no_other_sessions_or_long_xacts' => $r['activity'] === [],
        'no_foreign_locks' => $r['foreign_locks'] === [],
        'no_prepared_transactions' => $r['prepared_xacts'] === 0,
    ];
} finally {
    DB::rollBack();
}

file_put_contents(__DIR__.'/../../docs/redesign/evidence/phase-9/dev-upstream-restrict-preflight.json', json_encode($r, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
$pass = count(array_filter($r['checks']));
foreach ($r['checks'] as $k => $v) {
    echo ($v ? 'PASS ' : 'FAIL ')."$k\n";
}
echo "{$pass}/".count($r['checks'])." pemeriksaan lulus\n";
exit($pass === count($r['checks']) ? 0 : 1);
