<?php

/*
 * Phase 9 · Checkpoint 7D — READ-ONLY preflight of the development database for migration
 * 2026_12_09_000000_restrict_vendor_foreign_keys_on_delete. Refuses any database other than
 * `production_management`; every query runs inside a READ ONLY transaction that is rolled back.
 * Prints no credentials.
 *
 * Run: php tests/Preflight/vendor-restrict-dev-preflight.php → docs/redesign/evidence/phase-9/dev-vendor-restrict-preflight.json
 */

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

const DEV_DB = 'production_management';
const MIGRATION_NAME = '2026_12_09_000000_restrict_vendor_foreign_keys_on_delete';
const BASELINE_DEF = 'FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE';

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

$db = DB::connection();
if ($db->getDriverName() !== 'pgsql' || $db->selectOne('select current_database() d')->d !== DEV_DB) {
    fwrite(STDERR, 'Menolak berjalan: hanya untuk '.DEV_DB."\n");
    exit(2);
}

$db->beginTransaction();
$db->statement('SET TRANSACTION READ ONLY');
try {
    $r = [];
    $r['identity'] = (array) $db->selectOne("select current_database() db, current_setting('server_version') pg_version, current_setting('transaction_read_only') read_only, current_setting('lock_timeout') lock_timeout_default, current_setting('statement_timeout') statement_timeout_default");
    $r['app_env'] = app()->environment();

    $files = collect(glob(base_path('database/migrations/*.php')))->map(fn ($f) => basename($f, '.php'))->sort()->values();
    $ran = $db->table('migrations')->orderBy('id')->pluck('migration');
    $r['migrations'] = ['files' => $files->count(), 'ran' => $ran->count(), 'last_batch' => (int) $db->table('migrations')->max('batch'),
        'pending' => $files->diff($ran)->values()->all(), 'ran_but_missing_file' => $ran->diff($files)->values()->all(),
        'cp7c_recorded' => $ran->contains(MIGRATION_NAME)];

    $r['constraints'] = collect(['outbound_pos' => 'outbound_pos_vendor_id_foreign', 'vendor_quotations' => 'vendor_quotations_vendor_id_foreign'])
        ->map(function ($name, $table) use ($db) {
            $c = (array) $db->selectOne("select conname, pg_get_constraintdef(oid) def, confupdtype, confmatchtype, condeferrable, condeferred, convalidated,
                (select string_agg(attname, ',') from pg_attribute where attrelid = conrelid and attnum = any(conkey)) cols
                from pg_constraint where conname = ? and conrelid = ?::regclass", [$name, $table]);
            $c['matches_7c_baseline'] = ($c['def'] ?? null) === BASELINE_DEF && $c['confupdtype'] === 'a' && $c['confmatchtype'] === 's' && ! $c['condeferrable'] && $c['convalidated'];
            $c['column_not_null'] = $db->selectOne('select is_nullable from information_schema.columns where table_name = ? and column_name = ?', [$table, 'vendor_id'])->is_nullable === 'NO';

            return $c;
        })->all();

    $r['orphans'] = [
        'outbound_pos_without_vendor' => (int) $db->selectOne('select count(*) n from outbound_pos o left join vendors v on v.id = o.vendor_id where v.id is null')->n,
        'vendor_quotations_without_vendor' => (int) $db->selectOne('select count(*) n from vendor_quotations q left join vendors v on v.id = q.vendor_id where v.id is null')->n,
    ];

    $tables = ['vendors', 'outbound_pos', 'vendor_quotations', 'job_sheets', 'delivery_orders', 'invoices', 'receipts'];
    $r['tables'] = collect($tables)->mapWithKeys(fn ($t) => [$t => [
        'rows' => (int) $db->table($t)->count(),
        'md5' => $db->selectOne("select md5(coalesce(string_agg(t::text, '|' order by t.id), '')) h from $t t")->h,
        'total_size' => $db->selectOne('select pg_size_pretty(pg_total_relation_size(?::regclass)) s', [$t])->s,
    ]])->all();
    $r['vendors_referenced'] = (int) $db->selectOne('select count(*) n from vendors v where exists (select 1 from outbound_pos o where o.vendor_id = v.id) or exists (select 1 from vendor_quotations q where q.vendor_id = v.id)')->n;

    $r['activity'] = array_map(fn ($a) => (array) $a, $db->select("select pid, usename, application_name, state, backend_type,
        extract(epoch from now() - xact_start)::int xact_age_s, extract(epoch from now() - state_change)::int state_age_s, wait_event_type
        from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() order by xact_start nulls last"));
    $r['locks_on_target_tables'] = array_map(fn ($l) => (array) $l, $db->select("select l.pid, l.relation::regclass::text rel, l.mode, l.granted from pg_locks l
        where l.relation in ('outbound_pos'::regclass, 'vendor_quotations'::regclass, 'vendors'::regclass) and l.pid <> pg_backend_pid()"));
    $r['prepared_xacts'] = (int) $db->selectOne('select count(*) n from pg_prepared_xacts')->n;

    $r['checks'] = [
        'database_is_development' => $r['identity']['db'] === DEV_DB,
        'only_7c_pending' => $r['migrations']['pending'] === [MIGRATION_NAME],
        'cp7c_not_recorded' => ! $r['migrations']['cp7c_recorded'],
        'both_constraints_cascade_and_match_baseline' => collect($r['constraints'])->every(fn ($c) => $c['matches_7c_baseline'] && $c['column_not_null']),
        'no_orphans' => array_sum($r['orphans']) === 0,
        'no_long_transactions_over_60s' => collect($r['activity'])->every(fn ($a) => $a['xact_age_s'] === null || $a['xact_age_s'] < 60),
        'no_foreign_locks_on_target_tables' => $r['locks_on_target_tables'] === [],
        'no_prepared_transactions' => $r['prepared_xacts'] === 0,
    ];
} finally {
    $db->rollBack();
}

file_put_contents(__DIR__.'/../../docs/redesign/evidence/phase-9/dev-vendor-restrict-preflight.json', json_encode($r, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
echo json_encode($r, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), PHP_EOL;
