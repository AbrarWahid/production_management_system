<?php

/*
 * Phase 9 · Checkpoint 10A — repeatable READ-ONLY post-migration verification of the development database
 * `production_management` after migration 9B (CP9E). Compares against the pre-migration snapshot committed
 * in CP9E (commit 2995e61, evidence dev-upstream-restrict-apply.json → "before"); that evidence is not
 * modified. Every query runs in a READ ONLY transaction that is rolled back. Prints no credentials.
 *
 * Run: php tests/Preflight/upstream-restrict-dev-verify.php → docs/redesign/evidence/phase-9/dev-upstream-restrict-postverify.json
 */

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

const DEV_DB = 'production_management';
const M9B = '2026_12_11_000000_restrict_upstream_foreign_keys_on_delete';
const SNAPSHOT_COMMIT = '2995e61';
const UP = [
    'job_sheets_po_id_foreign' => ['job_sheets', 'po_id', 'purchase_orders'],
    'purchase_orders_quotation_id_foreign' => ['purchase_orders', 'quotation_id', 'quotations'],
    'quotations_inquiry_id_foreign' => ['quotations', 'inquiry_id', 'inquiries'],
    'vendor_quotations_inquiry_id_foreign' => ['vendor_quotations', 'inquiry_id', 'inquiries'],
    'inquiries_customer_id_foreign' => ['inquiries', 'customer_id', 'users'],
];

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment() !== 'local' || DB::connection()->getDriverName() !== 'pgsql' || DB::selectOne('select current_database() d')->d !== DEV_DB) {
    fwrite(STDERR, 'Menolak berjalan: hanya untuk '.DEV_DB." dengan APP_ENV=local\n");
    exit(2);
}
$before = json_decode((string) shell_exec('git -C '.escapeshellarg(base_path()).' show '.SNAPSHOT_COMMIT.':docs/redesign/evidence/phase-9/dev-upstream-restrict-apply.json'), true)['before'] ?? null;
if (! $before) {
    fwrite(STDERR, "Snapshot sebelum migration (commit ".SNAPSHOT_COMMIT.") tidak terbaca.\n");
    exit(2);
}

DB::beginTransaction();
DB::statement('SET TRANSACTION READ ONLY');
try {
    $c = collect(DB::select("select conname, conrelid::regclass::text tbl, pg_get_constraintdef(oid) def, confupdtype, confmatchtype, condeferrable, condeferred, convalidated from pg_constraint where connamespace = 'public'::regnamespace order by conname"))->map(fn ($x) => (array) $x)->keyBy('conname')->all();
    $idx = array_column(DB::select("select indexdef from pg_indexes where schemaname = 'public' order by indexname"), 'indexdef');
    $seq = collect(DB::select("select sequencename n, coalesce(last_value::text, 'null') v from pg_sequences where schemaname = 'public' order by 1"))->pluck('v', 'n')->all();
    $seq0 = collect($before['sequences'])->mapWithKeys(fn ($x) => [explode(' ', $x)[0] => explode(' ', $x)[1]])->all();
    $repo = DB::table('migrations')->orderBy('id')->get(['id', 'migration', 'batch']);
    $files = collect(glob(base_path('database/migrations/*.php')))->map(fn ($f) => basename($f, '.php'));
    $data = [];
    foreach (array_column(DB::select("select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1"), 'table_name') as $t) {
        $s = DB::selectOne("select count(*)::int n, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) h from \"$t\" t");
        $data[$t] = "{$s->n}:{$s->h}";
    }
    $fks = collect($c)->filter(fn ($x) => str_starts_with($x['def'], 'FOREIGN KEY'));
    $orphans = 0;
    foreach (DB::select("select conrelid::regclass::text t, confrelid::regclass::text p, (select attname from pg_attribute where attrelid = conrelid and attnum = conkey[1]) col from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace") as $f) {
        $orphans += (int) DB::selectOne("select count(*) n from {$f->t} x left join {$f->p} y on y.id = x.{$f->col} where y.id is null")->n;
    }
    $notNull = $fks->every(function ($x) {
        $col = trim(explode(')', explode('(', $x['def'])[1])[0]);

        return DB::selectOne('select is_nullable from information_schema.columns where table_name = ? and column_name = ?', [$x['tbl'], $col])->is_nullable === 'NO';
    });
    $row9b = $repo->firstWhere('migration', M9B);
    $repoStrings = $repo->map(fn ($x) => "{$x->migration}#{$x->batch}")->all();

    $checks = [
        'environment local, database production_management' => app()->environment() === 'local' && DB::selectOne('select current_database() d')->d === DEV_DB,
        '32 migration tercatat; 0 pending; tidak ada tanpa file' => $repo->count() === 32 && $files->diff($repo->pluck('migration'))->isEmpty() && $repo->pluck('migration')->diff($files)->isEmpty(),
        '9B tercatat tepat satu kali di batch 7' => $repo->where('migration', M9B)->count() === 1 && (int) $row9b?->batch === 7,
        'repository = sebelum + hanya baris 9B#7' => $repoStrings === array_merge($before['repository'], [M9B.'#7']),
        'seluruh 11 FK RESTRICT' => $fks->count() === 11 && $fks->every(fn ($x) => str_ends_with($x['def'], 'ON DELETE RESTRICT')),
        'lima FK hulu = definisi sebelum dengan CASCADE → RESTRICT; atribut lain identik' => collect(UP)->every(fn ($f, $n) => isset($c[$n]) && $c[$n]['def'] === str_replace('ON DELETE CASCADE', 'ON DELETE RESTRICT', $before['constraints'][$n]['def'])
            && $c[$n]['def'] === "FOREIGN KEY ({$f[1]}) REFERENCES {$f[2]}(id) ON DELETE RESTRICT" && array_diff_key($c[$n], ['def' => 1]) == array_diff_key($before['constraints'][$n], ['def' => 1])),
        'ON UPDATE NO ACTION, MATCH SIMPLE, NOT DEFERRABLE, validated pada 11 FK' => $fks->every(fn ($x) => $x['confupdtype'] === 'a' && $x['confmatchtype'] === 's' && ! $x['condeferrable'] && $x['convalidated']),
        'kolom FK NOT NULL' => $notNull,
        'seluruh constraint selain lima FK hulu identik (termasuk unique 5B & enam FK RESTRICT lama)' => collect($c)->except(array_keys(UP))->all() == collect($before['constraints'])->except(array_keys(UP))->all(),
        'unique 5B ada' => isset($c['invoices_job_sheet_id_unique'], $c['receipts_invoice_id_unique']),
        'index identik (38)' => $idx === $before['indexes'] && count($idx) === 38,
        'tanpa orphan' => $orphans === 0,
        'data 19 tabel selain migrations identik dengan snapshot sebelum' => collect($data)->except('migrations')->all() === collect($before['data'])->except('migrations')->all(),
        'migrations: tepat +1 baris' => (int) explode(':', $data['migrations'])[0] === (int) explode(':', $before['data']['migrations'])[0] + 1,
        '14 sequence non-migrations identik' => count($seq) === 15 && collect($seq)->except('migrations_id_seq')->all() === collect($seq0)->except('migrations_id_seq')->all(),
        'migrations_id_seq = sebelum + 1 = id baris 9B' => (int) $seq['migrations_id_seq'] === (int) $seq0['migrations_id_seq'] + 1 && (int) $seq['migrations_id_seq'] === (int) $row9b?->id,
    ];
    $r = ['snapshot_commit' => SNAPSHOT_COMMIT, 'migrations_id_seq' => [$seq0['migrations_id_seq'], $seq['migrations_id_seq']], 'row_9b' => ['id' => $row9b?->id, 'batch' => $row9b?->batch],
        'fk_rules' => $fks->map(fn ($x) => substr($x['def'], strrpos($x['def'], ' ') + 1))->all(), 'orphans' => $orphans, 'checks' => $checks];
} finally {
    DB::rollBack();
}

file_put_contents(__DIR__.'/../../docs/redesign/evidence/phase-9/dev-upstream-restrict-postverify.json', json_encode($r, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
$pass = count(array_filter($checks));
foreach ($checks as $k => $v) {
    echo ($v ? 'PASS ' : 'FAIL ')."$k\n";
}
echo "{$pass}/".count($checks)." pemeriksaan lulus\n";
exit($pass === count($checks) ? 0 : 1);
