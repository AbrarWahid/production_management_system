<?php

/*
 * Phase 9 · Checkpoint 8A (AUDIT-ONLY) — read-only foreign-key inventory from pg_constraint.
 * Usage: php tests/Preflight/fk-inventory.php [production_management|production_management_test]
 * Runs inside a READ ONLY transaction that is rolled back; prints no credentials.
 */

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

$target = $argv[1] ?? 'production_management';
if (! in_array($target, ['production_management', 'production_management_test'], true)) {
    fwrite(STDERR, "Database tidak diizinkan\n");
    exit(2);
}
putenv("DB_DATABASE=$target");
$_ENV['DB_DATABASE'] = $_SERVER['DB_DATABASE'] = $target;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (DB::selectOne('select current_database() d')->d !== $target) {
    exit(2);
}

DB::beginTransaction();
DB::statement('SET TRANSACTION READ ONLY');
$rows = DB::select(<<<'SQL'
select c.confrelid::regclass::text as parent, c.conrelid::regclass::text as child, c.conname,
       (select string_agg(a.attname, ',') from pg_attribute a where a.attrelid = c.conrelid and a.attnum = any(c.conkey)) as cols,
       (select string_agg(a.attname, ',') from pg_attribute a where a.attrelid = c.confrelid and a.attnum = any(c.confkey)) as refcols,
       case c.confdeltype when 'c' then 'CASCADE' when 'r' then 'RESTRICT' when 'a' then 'NO ACTION' when 'n' then 'SET NULL' when 'd' then 'SET DEFAULT' end as on_delete,
       case c.confupdtype when 'c' then 'CASCADE' when 'r' then 'RESTRICT' when 'a' then 'NO ACTION' when 'n' then 'SET NULL' when 'd' then 'SET DEFAULT' end as on_update,
       (select bool_and(a.attnotnull) from pg_attribute a where a.attrelid = c.conrelid and a.attnum = any(c.conkey)) as not_null,
       c.condeferrable as deferrable, c.convalidated as validated,
       exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1]) as has_index,
       exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indisunique and i.indnatts = 1 and i.indkey[0] = c.conkey[1]) as unique_index
from pg_constraint c where c.contype = 'f' and c.connamespace = 'public'::regnamespace order by 1, 2, 3
SQL);
$out = ['database' => $target, 'foreign_keys' => array_map(fn ($r) => (array) $r, $rows),
    'tables' => array_column(DB::select("select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1"), 'table_name')];
DB::rollBack();
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), PHP_EOL;
