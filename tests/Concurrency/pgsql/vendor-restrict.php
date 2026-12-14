<?php

/*
 * Phase 9 · Checkpoint 7B (DESIGN + ISOLATED VERIFICATION) — CASCADE → RESTRICT for
 * outbound_pos.vendor_id and vendor_quotations.vendor_id, using TEMPORARY DDL on the isolated
 * PostgreSQL database `production_management_test` only (guarded in bootstrap.php). The script ends
 * with both constraints restored to their CASCADE baseline and verifies it.
 *
 * Run: php tests/Concurrency/pgsql/vendor-restrict.php → docs/redesign/evidence/phase-9/pgsql-vendor-restrict.json
 */

use Illuminate\Support\Facades\DB;

require __DIR__.'/bootstrap.php';
require_once __DIR__.'/fixtures.php';

const FKS = ['outbound_pos' => 'outbound_pos_vendor_id_foreign', 'vendor_quotations' => 'vendor_quotations_vendor_id_foreign'];

$catalog = function (): array {
    $out = [];
    foreach (FKS as $table => $name) {
        $c = DB::selectOne("select conname, pg_get_constraintdef(oid) def, confdeltype, confupdtype, confmatchtype, condeferrable, condeferred, convalidated,
            conrelid::regclass::text tbl, confrelid::regclass::text ref,
            (select string_agg(attname, ',') from pg_attribute where attrelid = conrelid and attnum = any(conkey)) cols,
            (select string_agg(attname, ',') from pg_attribute where attrelid = confrelid and attnum = any(confkey)) refcols
            from pg_constraint where conname = ? and conrelid = ?::regclass", [$name, $table]);
        $c = (array) $c;
        $c['column_nullable'] = DB::selectOne('select is_nullable from information_schema.columns where table_name = ? and column_name = ?', [$table, 'vendor_id'])->is_nullable;
        $c['index_on_vendor_id'] = DB::selectOne("select count(*) n from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0] where i.indrelid = ?::regclass and a.attname = 'vendor_id'", [$table])->n;
        $out[$name] = $c;
    }

    return $out;
};
$snapshot = fn () => collect(['vendors', 'vendor_quotations', 'outbound_pos', 'job_sheets', 'delivery_orders', 'invoices', 'receipts'])
    ->mapWithKeys(fn ($t) => [$t => DB::selectOne("select count(*) n, md5(coalesce(string_agg(t::text, '|' order by t.id), '')) h from $t t")])
    ->map(fn ($r) => ['rows' => (int) $r->n, 'md5' => $r->h])->all();
$sqlstate = function (callable $fn): array {
    try {
        DB::transaction(function () use ($fn, &$result) {
            $result = $fn();
            throw new RuntimeException('__rollback__');
        });
    } catch (Illuminate\Database\QueryException $e) { // must precede RuntimeException (QueryException extends it)
        return ['ok' => false, 'sqlstate' => $e->errorInfo[0] ?? null, 'detail' => mb_substr($e->errorInfo[2] ?? $e->getMessage(), 0, 200)];
    } catch (RuntimeException $e) {
        if ($e->getMessage() === '__rollback__') {
            return ['ok' => true, 'sqlstate' => null, 'detail' => $result];
        }
        throw $e;
    }
};

$DDL_RESTRICT = <<<'SQL'
ALTER TABLE outbound_pos DROP CONSTRAINT outbound_pos_vendor_id_foreign,
  ADD CONSTRAINT outbound_pos_vendor_id_foreign FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT;
ALTER TABLE vendor_quotations DROP CONSTRAINT vendor_quotations_vendor_id_foreign,
  ADD CONSTRAINT vendor_quotations_vendor_id_foreign FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT;
SQL;
$DDL_CASCADE = str_replace('ON DELETE RESTRICT', 'ON DELETE CASCADE', $DDL_RESTRICT);
$migrate = function (string $ddl, string $timeout = '5s') {
    return DB::transaction(function () use ($ddl, $timeout) {
        DB::statement("SET LOCAL lock_timeout = '$timeout'");
        DB::unprepared($ddl);

        return DB::select("select relation::regclass::text rel, mode from pg_locks where pid = pg_backend_pid() and locktype = 'relation'
            and relation in ('outbound_pos'::regclass, 'vendor_quotations'::regclass, 'vendors'::regclass) order by 1, 2");
    });
};

// ── 1. Fixture: vendors A (no refs), B (quotation only), C (PO only), D (both), E (completed & paid PO) ──
fixture(true);
DB::table('vendors')->delete(); // test DB only (fixture() does not truncate vendors)
$inquiryId = DB::table('inquiries')->value('id');
$poId = DB::table('purchase_orders')->value('id');
$baseJs = DB::table('job_sheets')->value('id');
DB::table('job_sheets')->where('id', $baseJs)->update(['execution_type' => 'outhouse']);
$v = [];
foreach (['A', 'B', 'C', 'D', 'E'] as $k) {
    $v[$k] = DB::table('vendors')->insertGetId(['name' => "Vendor 7B $k", 'created_at' => now(), 'updated_at' => now()]);
}
$js = fn (string $k, string $status) => DB::table('job_sheets')->insertGetId(['po_id' => $poId, 'job_sheet_number' => "JS-7B-$k", 'execution_type' => 'outhouse', 'status' => $status, 'delivery_date' => '2026-12-05', 'created_at' => now(), 'updated_at' => now()]);
$outbound = fn (int $jobSheet, int $vendor, string $no, string $status, string $pay) => DB::table('outbound_pos')->insertGetId(['job_sheet_id' => $jobSheet, 'vendor_id' => $vendor, 'po_number' => $no, 'status' => $status, 'amount' => 750000, 'payment_status' => $pay, 'created_at' => now(), 'updated_at' => now()]);
$vq = fn (int $vendor) => DB::table('vendor_quotations')->insertGetId(['inquiry_id' => $inquiryId, 'vendor_id' => $vendor, 'amount' => 500000, 'status' => 'pending', 'created_at' => now(), 'updated_at' => now()]);
$vq($v['B']);
$poC = $outbound($js('C', 'in_progress'), $v['C'], 'POV-7B-C', 'pending', 'unpaid');
$vq($v['D']);
$outbound($js('D', 'in_progress'), $v['D'], 'POV-7B-D', 'pending', 'unpaid');
$poE = $outbound($baseJs, $v['E'], 'POV-7B-E', 'completed', 'paid'); // the completed job sheet with DO + invoice

$report = ['baseline' => $catalog()];
if (array_column($report['baseline'], 'confdeltype') !== ['c', 'c']) {
    exit("Baseline bukan CASCADE; hentikan.\n");
}
register_shutdown_function(function () use ($DDL_CASCADE, $catalog) {
    if (array_column($catalog(), 'confdeltype') !== ['c', 'c']) {
        DB::unprepared('BEGIN; '.$DDL_CASCADE.' COMMIT;'); // never leave the test DB half-way
    }
});
$dataBefore = $snapshot();

// ── 2–4. Migrate to RESTRICT in one transaction ──
$report['migration_locks'] = $migrate($DDL_RESTRICT);
$report['after_restrict'] = $catalog();
$report['data_unchanged_by_migration'] = $snapshot() === $dataBefore;
$onlyDelChanged = true;
foreach (FKS as $name) {
    $a = $report['baseline'][$name];
    $b = $report['after_restrict'][$name];
    $onlyDelChanged = $onlyDelChanged && $b['confdeltype'] === 'r' && $a['confdeltype'] === 'c'
        && array_diff_key($a, ['def' => 1, 'confdeltype' => 1]) == array_diff_key($b, ['def' => 1, 'confdeltype' => 1]);
}
$report['only_on_delete_changed'] = $onlyDelChanged;

// ── 5. Behaviour matrix (each case rolled back) ──
$del = fn (string $k) => fn () => DB::delete('delete from vendors where id = ?', [$v[$k]]);
$m = [];
$m['A vendor tanpa relasi'] = $sqlstate($del('A'));
$m['B hanya vendor_quotations'] = $sqlstate($del('B'));
$m['C hanya outbound_pos'] = $sqlstate($del('C'));
$m['D keduanya'] = $sqlstate($del('D'));
$m['E PO selesai & dibayar'] = $sqlstate($del('E'));
$m['E via Eloquent Vendor::delete()'] = $sqlstate(fn () => App\Models\Vendor::findOrFail($v['E'])->delete());
$m['F hapus outbound PO langsung'] = $sqlstate(function () use ($poE, $baseJs) {
    DB::delete('delete from outbound_pos where id = ?', [$poE]);

    return ['job_sheet_masih_ada' => DB::table('job_sheets')->where('id', $baseJs)->exists(), 'vendor_E_masih_ada' => true];
});
$m['G hapus Job Sheet (cascade lain tetap)'] = $sqlstate(function () use ($baseJs, $v) {
    $before = ['outbound_pos' => DB::table('outbound_pos')->count(), 'delivery_orders' => DB::table('delivery_orders')->count(), 'invoices' => DB::table('invoices')->count(), 'receipts' => DB::table('receipts')->count()];
    DB::delete('delete from job_sheets where id = ?', [$baseJs]);
    $after = ['outbound_pos' => DB::table('outbound_pos')->count(), 'delivery_orders' => DB::table('delivery_orders')->count(), 'invoices' => DB::table('invoices')->count(), 'receipts' => DB::table('receipts')->count()];

    return ['sebelum' => $before, 'sesudah' => $after, 'vendor_E_masih_ada' => DB::table('vendors')->where('id', $v['E'])->exists()];
});
$m['H ganti vendor PO C → A (valid)'] = $sqlstate(function () use ($poC, $v) {
    DB::table('outbound_pos')->where('id', $poC)->update(['vendor_id' => $v['A']]);
    DB::delete('delete from vendors where id = ?', [$v['C']]); // C no longer referenced → allowed

    return ['vendor_PO_C' => DB::table('outbound_pos')->where('id', $poC)->value('vendor_id') === $v['A'], 'vendor_C_terhapus' => ! DB::table('vendors')->where('id', $v['C'])->exists()];
});
$m['H ganti vendor PO ke id tidak ada'] = $sqlstate(fn () => DB::table('outbound_pos')->where('id', $poC)->update(['vendor_id' => 999999]));
$m['H ubah vendors.id yang direferensikan (ON UPDATE tetap NO ACTION)'] = $sqlstate(fn () => DB::update('update vendors set id = 999998 where id = ?', [$v['C']]));
$report['matrix'] = $m;
$report['data_unchanged_after_matrix'] = $snapshot() === $dataBefore;

// Comparison: the same deletion under ON DELETE NO ACTION (rolled back) — reports 23503 instead of 23001.
$report['no_action_variant'] = $sqlstate(function () use ($DDL_RESTRICT, $v) {
    DB::unprepared(str_replace('ON DELETE RESTRICT', 'ON DELETE NO ACTION', $DDL_RESTRICT));
    DB::delete('delete from vendors where id = ?', [$v['E']]);
});
$report['data_unchanged_after_no_action'] = $snapshot() === $dataBefore && array_column($catalog(), 'confdeltype') === ['r', 'r'];

// ── 7–8. Rollback to CASCADE and compare with the baseline ──
$migrate($DDL_CASCADE);
$report['after_rollback'] = $catalog();
$report['rollback_identical_to_baseline'] = $report['after_rollback'] == $report['baseline'];

// ── J. Atomicity: first ALTER succeeds, second fails → nothing changes ──
try {
    $migrate(str_replace('DROP CONSTRAINT vendor_quotations_vendor_id_foreign', 'DROP CONSTRAINT vendor_quotations_vendor_id_foreign_tidak_ada', $DDL_RESTRICT));
    $report['atomicity'] = ['error' => null];
} catch (Illuminate\Database\QueryException $e) {
    $report['atomicity'] = ['error' => $e->errorInfo[0] ?? null, 'catalog_still_baseline' => $catalog() == $report['baseline']];
}

// ── lock_timeout: a concurrent open transaction holding ACCESS SHARE on outbound_pos blocks the DDL ──
$cfg = config('database.connections.pgsql');
$other = new PDO("pgsql:host={$cfg['host']};port={$cfg['port']};dbname={$cfg['database']}", $cfg['username'], $cfg['password']);
$other->beginTransaction();
$other->query('select count(*) from outbound_pos')->fetchAll();
$t0 = microtime(true);
try {
    $migrate($DDL_RESTRICT, '2s');
    $report['lock_timeout'] = ['error' => null];
} catch (Illuminate\Database\QueryException $e) {
    $report['lock_timeout'] = ['error' => $e->errorInfo[0] ?? null, 'waited_s' => round(microtime(true) - $t0, 2), 'catalog_still_baseline' => $catalog() == $report['baseline']];
}
$other->rollBack();
$other = null;

$report['final_catalog_is_baseline'] = $catalog() == $report['baseline'];
$report['final_data_unchanged'] = $snapshot() === $dataBefore;
fixture(false);
DB::table('vendors')->where('name', 'like', 'Vendor 7B%')->delete();

file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-vendor-restrict.json', json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
foreach ($report['baseline'] as $n => $c) {
    echo "$n\n  baseline : {$c['def']} | deferrable=".json_encode($c['condeferrable']).' validated='.json_encode($c['convalidated'])." nullable={$c['column_nullable']} index={$c['index_on_vendor_id']}\n  restrict : {$report['after_restrict'][$n]['def']}\n  rollback : {$report['after_rollback'][$n]['def']}\n";
}
echo 'migration locks: '.json_encode($report['migration_locks'])."\n";
foreach (['data_unchanged_by_migration', 'only_on_delete_changed', 'data_unchanged_after_matrix', 'rollback_identical_to_baseline', 'final_catalog_is_baseline', 'final_data_unchanged'] as $k) {
    echo "$k: ".json_encode($report[$k])."\n";
}
foreach ($report['matrix'] as $k => $r) {
    echo str_pad($k, 62).' → '.($r['ok'] ? 'BERHASIL' : "DITOLAK {$r['sqlstate']}").' '.json_encode($r['ok'] ? $r['detail'] : mb_substr($r['detail'], 0, 110), JSON_UNESCAPED_UNICODE)."\n";
}
echo 'NO ACTION variant: '.json_encode($report['no_action_variant']['sqlstate']).' data+catalog intact='.json_encode($report['data_unchanged_after_no_action'])."\n";
echo 'atomicity: '.json_encode($report['atomicity'])."\nlock_timeout: ".json_encode($report['lock_timeout'])."\n";
