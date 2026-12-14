<?php

/*
 * Phase 9 · Checkpoint 9D — development backup + restore rehearsal before migration 9B (approved).
 * Derived from the CP8G script; expectations reflect development after CP8H (8E applied, 9B pending).
 * Derived from the CP7E script (backup-restore-rehearsal.php); expectations reflect development after CP7F.
 *  - Source `production_management` is only READ (REPEATABLE READ, READ ONLY); its exported snapshot is
 *    handed to `pg_dump --snapshot`, so the reference snapshot and the dump see identical data.
 *  - The dump goes to ~/pms-backups (new timestamped file, mode 600; never overwrites).
 *  - Restore ONLY into the scratch database `production_management_restore_check`, which must not exist
 *    beforehand; it is dropped only if every verification passes.
 * Credentials are passed to pg_dump/pg_restore via the child environment and never printed.
 *
 * Run: php tests/Preflight/backup-restore-rehearsal-9d.php → docs/redesign/evidence/phase-9/dev-backup-restore-rehearsal-9d.json
 */

use Illuminate\Contracts\Console\Kernel;

const SOURCE_DB = 'production_management';
const SCRATCH_DB = 'production_management_restore_check_9d';
const MIGRATION_7C = '2026_12_09_000000_restrict_vendor_foreign_keys_on_delete';
const MIGRATION_8E = '2026_12_10_000000_restrict_finance_operational_foreign_keys_on_delete';
const MIGRATION_9B = '2026_12_11_000000_restrict_upstream_foreign_keys_on_delete';
const UP_FKS = ['inquiries_customer_id_foreign', 'job_sheets_po_id_foreign', 'purchase_orders_quotation_id_foreign', 'quotations_inquiry_id_foreign', 'vendor_quotations_inquiry_id_foreign'];
const DOC_FKS = ['delivery_orders_job_sheet_id_foreign', 'invoices_job_sheet_id_foreign', 'outbound_pos_job_sheet_id_foreign', 'receipts_invoice_id_foreign'];

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

$cfg = config('database.connections.pgsql');
if (config('database.default') !== 'pgsql' || $cfg['database'] !== SOURCE_DB || app()->environment() !== 'local') {
    fwrite(STDERR, "Menolak berjalan: sumber harus ".SOURCE_DB." dengan APP_ENV=local\n");
    exit(2);
}
$pdo = fn (string $db) => new PDO("pgsql:host={$cfg['host']};port={$cfg['port']};dbname={$db}", $cfg['username'], $cfg['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$one = fn (PDO $c, string $sql, array $p = []) => ($s = $c->prepare($sql)) && $s->execute($p) ? $s->fetch(PDO::FETCH_ASSOC) : null;
$all = fn (PDO $c, string $sql, array $p = []) => ($s = $c->prepare($sql)) && $s->execute($p) ? $s->fetchAll(PDO::FETCH_ASSOC) : [];
$run = function (array $cmd) use ($cfg): array {
    $env = array_merge(getenv(), ['PGPASSWORD' => (string) $cfg['password'], 'PGHOST' => $cfg['host'], 'PGPORT' => (string) $cfg['port'], 'PGUSER' => $cfg['username']]);
    $p = proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, null, $env);
    $out = stream_get_contents($pipes[1]);
    $err = stream_get_contents($pipes[2]);

    return ['exit' => proc_close($p), 'stdout' => $out, 'stderr' => trim($err)];
};

$snapshot = function (PDO $c) use ($one, $all): array {
    $tables = array_column($all($c, "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1"), 'table_name');
    $data = [];
    foreach ($tables as $t) {
        $data[$t] = $one($c, "select count(*)::int as n, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) as h from \"$t\" t");
    }

    return [
        'tables' => $tables,
        'data' => $data,
        'columns' => array_map(fn ($r) => implode(' ', $r), $all($c, "select table_name, column_name, data_type, coalesce(character_maximum_length::text, ''), coalesce(numeric_precision::text, ''), coalesce(numeric_scale::text, ''), is_nullable, coalesce(column_default, '') from information_schema.columns where table_schema = 'public' order by 1, 2")),
        'constraints' => array_map(fn ($r) => implode(' | ', $r), $all($c, "select conrelid::regclass::text, conname, pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace order by 1, 2")),
        'indexes' => array_map(fn ($r) => $r['indexdef'], $all($c, "select indexdef from pg_indexes where schemaname = 'public' order by indexname")),
        'sequences' => array_map(fn ($r) => implode(' ', $r), $all($c, "select sequencename, coalesce(last_value::text, 'null') from pg_sequences where schemaname = 'public' order by 1")),
        'migrations' => array_column($all($c, 'select migration from migrations order by id'), 'migration'),
        'vendor_fks' => array_column($all($c, "select pg_get_constraintdef(oid) d from pg_constraint where conname in ('outbound_pos_vendor_id_foreign', 'vendor_quotations_vendor_id_foreign') order by conname"), 'd'),
        'doc_fks' => array_column($all($c, "select pg_get_constraintdef(oid) d from pg_constraint where conname in ('delivery_orders_job_sheet_id_foreign', 'invoices_job_sheet_id_foreign', 'outbound_pos_job_sheet_id_foreign', 'receipts_invoice_id_foreign') order by conname"), 'd'),
        'up_fks' => array_column($all($c, "select pg_get_constraintdef(oid) d from pg_constraint where conname in ('inquiries_customer_id_foreign', 'job_sheets_po_id_foreign', 'purchase_orders_quotation_id_foreign', 'quotations_inquiry_id_foreign', 'vendor_quotations_inquiry_id_foreign') order by conname"), 'd'),
        'orphans' => (int) $one($c, 'select (select count(*) from receipts r left join invoices i on i.id = r.invoice_id where i.id is null) + (select count(*) from invoices i left join job_sheets j on j.id = i.job_sheet_id where j.id is null) + (select count(*) from outbound_pos o left join job_sheets j on j.id = o.job_sheet_id where j.id is null) + (select count(*) from delivery_orders d left join job_sheets j on j.id = d.job_sheet_id where j.id is null) + (select count(*) from job_sheets j left join purchase_orders p on p.id = j.po_id where p.id is null) + (select count(*) from purchase_orders p left join quotations q on q.id = p.quotation_id where q.id is null) + (select count(*) from quotations q left join inquiries i on i.id = q.inquiry_id where i.id is null) + (select count(*) from vendor_quotations v left join inquiries i on i.id = v.inquiry_id where i.id is null) + (select count(*) from inquiries i left join users u on u.id = i.customer_id where u.id is null) as n')['n'],
        'unique_5b' => array_column($all($c, "select conname from pg_constraint where conname in ('invoices_job_sheet_id_unique', 'receipts_invoice_id_unique') order by 1"), 'conname'),
    ];
};

$r = ['started_at' => date('c')];
$checks = [];
$check = function (string $name, bool $ok, mixed $detail = null) use (&$checks) {
    $checks[] = ['check' => $name, 'pass' => $ok, 'detail' => $detail];

    return $ok;
};

// ── 1. Consistent snapshot of the source + backup with the same snapshot ──
$src = $pdo(SOURCE_DB);
$src->exec('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
$snapId = $one($src, 'select pg_export_snapshot() as s')['s'];
$source = $snapshot($src);
$r['source'] = ['db' => $one($src, 'select current_database() d')['d'], 'pg_version' => $one($src, "select current_setting('server_version') v")['v'], 'tables' => count($source['tables']), 'migrations' => count($source['migrations'])];
$expectDoc = ['FOREIGN KEY (job_sheet_id) REFERENCES job_sheets(id) ON DELETE RESTRICT', 'FOREIGN KEY (job_sheet_id) REFERENCES job_sheets(id) ON DELETE RESTRICT', 'FOREIGN KEY (job_sheet_id) REFERENCES job_sheets(id) ON DELETE RESTRICT', 'FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE RESTRICT'];
$expectUp = ['FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE', 'FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE CASCADE', 'FOREIGN KEY (quotation_id) REFERENCES quotations(id) ON DELETE CASCADE', 'FOREIGN KEY (inquiry_id) REFERENCES inquiries(id) ON DELETE CASCADE', 'FOREIGN KEY (inquiry_id) REFERENCES inquiries(id) ON DELETE CASCADE'];
$expectVendor = array_fill(0, 2, 'FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT');
if (! $check('sumber: 31 migration, 7C & 8E tercatat, 9B belum, FK hulu CASCADE ×5, FK dokumen & vendor RESTRICT ×6, unique 5B ada, tanpa orphan', count($source['migrations']) === 31
    && in_array(MIGRATION_7C, $source['migrations'], true) && in_array(MIGRATION_8E, $source['migrations'], true) && ! in_array(MIGRATION_9B, $source['migrations'], true)
    && $source['up_fks'] === $expectUp && $source['doc_fks'] === $expectDoc && $source['vendor_fks'] === $expectVendor && count($source['unique_5b']) === 2 && $source['orphans'] === 0)) {
    $src->exec('ROLLBACK');
    file_put_contents(__DIR__.'/../../docs/redesign/evidence/phase-9/dev-backup-restore-rehearsal-9d.json', json_encode($r + ['checks' => $checks], JSON_PRETTY_PRINT));
    fwrite(STDERR, "Baseline sumber tidak sesuai; STOP tanpa backup.\n");
    exit(1);
}

$dir = getenv('HOME').'/pms-backups';
$file = $dir.'/production_management-pre-cp9b-'.date('Ymd-His').'.dump';
if (file_exists($file)) {
    fwrite(STDERR, "File backup sudah ada; tidak ditimpa.\n");
    exit(1);
}
umask(0077);
$dump = $run(['pg_dump', '-Fc', '--snapshot='.$snapId, '-d', SOURCE_DB, '-f', $file]);
$src->exec('COMMIT');
$src = null;
chmod($file, 0600);
$r['backup'] = ['file' => str_replace(getenv('HOME'), '~', $file), 'exit' => $dump['exit'], 'stderr' => $dump['stderr'], 'size_bytes' => filesize($file),
    'mode' => substr(sprintf('%o', fileperms($file)), -3), 'sha256' => hash_file('sha256', $file), 'snapshot_used' => true];
$check('pg_dump exit 0 tanpa stderr', $dump['exit'] === 0 && $dump['stderr'] === '', $dump['stderr']);
$check('file tidak kosong & mode 600', $r['backup']['size_bytes'] > 0 && $r['backup']['mode'] === '600', [$r['backup']['size_bytes'], $r['backup']['mode']]);

$toc = $run(['pg_restore', '--list', $file]);
$tocLines = preg_split('/\R/', $toc['stdout']);
$has = fn (string $re) => count(preg_grep($re, $tocLines)) > 0;
$important = ['vendors', 'vendor_quotations', 'outbound_pos', 'job_sheets', 'delivery_orders', 'invoices', 'receipts', 'migrations', 'users', 'inquiries', 'quotations', 'purchase_orders'];
$missingTables = array_values(array_filter($important, fn ($t) => ! $has("/ TABLE public $t /") || ! $has("/ TABLE DATA public $t /")));
$r['toc'] = ['exit' => $toc['exit'], 'entries' => count(array_filter($tocLines, fn ($l) => $l !== '' && $l[0] !== ';')), 'table_data_entries' => count(preg_grep('/ TABLE DATA /', $tocLines)), 'missing_important_tables' => $missingTables];
$check('pg_restore --list berhasil', $toc['exit'] === 0);
$check('TOC memuat tabel penting (TABLE + TABLE DATA)', $missingTables === [], $missingTables);
$check('TOC memuat kedua FK vendor', $has('/FK CONSTRAINT public outbound_pos outbound_pos_vendor_id_foreign/') && $has('/FK CONSTRAINT public vendor_quotations vendor_quotations_vendor_id_foreign/'));
$check('TOC memuat kedua unique CP5B', $has('/CONSTRAINT public invoices invoices_job_sheet_id_unique/') && $has('/CONSTRAINT public receipts receipts_invoice_id_unique/'));
$check('TOC memuat keempat FK dokumen', collect(DOC_FKS)->every(fn ($n) => $has("/FK CONSTRAINT public \\w+ $n /")));
$check('TOC memuat kelima FK hulu', collect(UP_FKS)->every(fn ($n) => $has("/FK CONSTRAINT public \\w+ $n /")));
// Definitions and migration rows INSIDE the dump (read from the file only; no database connection).
$schemaSql = $run(['pg_restore', '-s', '-f', '-', $file])['stdout'];
$ruleOf = fn (string $name) => preg_match('/ADD CONSTRAINT '.$name.' FOREIGN KEY .*?ON DELETE (\\w+)/s', $schemaSql, $mm) ? $mm[1] : null;
$dumpRules = ['up' => array_map($ruleOf, UP_FKS), 'doc' => array_map($ruleOf, DOC_FKS), 'vendor' => array_map($ruleOf, ['outbound_pos_vendor_id_foreign', 'vendor_quotations_vendor_id_foreign'])];
$migData = $run(['pg_restore', '-a', '-t', 'migrations', '-f', '-', $file])['stdout'];
preg_match('/COPY public\\.migrations .*?;\\n(.*?)\\n\\\\\\./s', $migData, $mm);
$dumpMigrations = array_values(array_filter(array_map(fn ($l) => explode("\t", $l)[1] ?? null, explode("\n", $mm[1] ?? ''))));
$r['dump_contents'] = ['fk_rules' => $dumpRules, 'migrations' => count($dumpMigrations), '7c' => in_array(MIGRATION_7C, $dumpMigrations, true), '8e' => in_array(MIGRATION_8E, $dumpMigrations, true), '9b' => in_array(MIGRATION_9B, $dumpMigrations, true)];
$check('dump: FK hulu CASCADE ×5, FK dokumen RESTRICT ×4, FK vendor RESTRICT ×2', $dumpRules === ['up' => array_fill(0, 5, 'CASCADE'), 'doc' => array_fill(0, 4, 'RESTRICT'), 'vendor' => ['RESTRICT', 'RESTRICT']], $dumpRules);
$check('dump: 31 migration, 7C & 8E tercatat, 9B belum, identik dengan sumber', $dumpMigrations === $source['migrations'] && count($dumpMigrations) === 31 && in_array(MIGRATION_7C, $dumpMigrations, true) && in_array(MIGRATION_8E, $dumpMigrations, true) && ! in_array(MIGRATION_9B, $dumpMigrations, true), count($dumpMigrations));
// Standalone token only: a short password may also occur inside schema identifiers (false positive in CP7E run 1).
$pw = preg_quote((string) $cfg['password'], '/');
$check('TOC tidak memuat kata sandi sebagai token mandiri', $cfg['password'] === '' || preg_match_all("/(?<![A-Za-z0-9_])$pw(?![A-Za-z0-9_])/", $toc['stdout']) === 0);

// ── 2. Restore into the scratch database ──
$admin = $pdo(SOURCE_DB);
$exists = (int) $one($admin, 'select count(*) n from pg_database where datname = ?', [SCRATCH_DB])['n'];
if (! $check('database scratch belum ada sebelum dibuat', $exists === 0)) {
    file_put_contents(__DIR__.'/../../docs/redesign/evidence/phase-9/dev-backup-restore-rehearsal-9d.json', json_encode($r + ['checks' => $checks], JSON_PRETTY_PRINT));
    fwrite(STDERR, SCRATCH_DB." sudah ada; tidak disentuh. STOP.\n");
    exit(1);
}
$marker = 'CP9D restore rehearsal '.date('c');
$admin->exec('CREATE DATABASE '.SCRATCH_DB);
$admin->exec('COMMENT ON DATABASE '.SCRATCH_DB." IS '".$marker."'");
$restore = $run(['pg_restore', '--no-owner', '--exit-on-error', '--single-transaction', '-d', SCRATCH_DB, $file]);
$r['restore'] = ['exit' => $restore['exit'], 'stderr' => $restore['stderr']];
$check('pg_restore exit 0 tanpa error SQL', $restore['exit'] === 0 && $restore['stderr'] === '', $restore['stderr']);

$dst = $pdo(SCRATCH_DB);
$restored = $snapshot($dst);
foreach (['tables', 'columns', 'indexes', 'sequences'] as $k) {
    $check("schema identik: $k", $restored[$k] === $source[$k], array_values(array_diff($source[$k], $restored[$k])));
}
// Constraints: PostgreSQL may re-render an expression after dump/restore (CP7E run 1: a CHECK with ANY(ARRAY…)).
// A difference is accepted only if re-parsing the SOURCE text in the scratch DB yields exactly the restored text.
$normalised = [];
$unexplained = [];
foreach ($source['constraints'] as $i => $line) {
    if (($restored['constraints'][$i] ?? null) === $line) {
        continue;
    }
    [$table, $name, $def] = explode(' | ', $line, 3);
    $dst->exec('BEGIN');
    $dst->exec("CREATE TEMP TABLE cp7e_probe (LIKE \"$table\")");
    $dst->exec("ALTER TABLE cp7e_probe ADD CONSTRAINT cp7e_probe_c $def");
    $reparsed = $one($dst, "select pg_get_constraintdef(oid) d from pg_constraint where conname = 'cp7e_probe_c'")['d'];
    $dst->exec('ROLLBACK');
    ("$table | $name | $reparsed" === ($restored['constraints'][$i] ?? null)) ? $normalised[] = $name : $unexplained[] = $line;
}
$check('schema identik: constraints (selisih hanya normalisasi teks PostgreSQL)', count($restored['constraints']) === count($source['constraints']) && $unexplained === [], ['normalised' => $normalised, 'unexplained' => $unexplained]);
$dataDiff = array_keys(array_filter($source['data'], fn ($v, $t) => ($restored['data'][$t] ?? null) !== $v, ARRAY_FILTER_USE_BOTH));
$check('data identik (jumlah baris + md5) untuk semua tabel', $dataDiff === [], $dataDiff);
foreach (['vendors', 'vendor_quotations', 'outbound_pos', 'job_sheets', 'delivery_orders', 'invoices', 'receipts', 'migrations'] as $t) {
    $check("tabel $t pulih", ($restored['data'][$t] ?? null) === $source['data'][$t], $restored['data'][$t]['n'] ?? null);
}
$check('migration repository identik (31; 7C & 8E tercatat; 9B belum)', $restored['migrations'] === $source['migrations'] && in_array(MIGRATION_8E, $restored['migrations'], true) && ! in_array(MIGRATION_9B, $restored['migrations'], true), count($restored['migrations']));
$check('FK vendor RESTRICT di hasil restore', $restored['vendor_fks'] === $expectVendor);
$check('FK dokumen RESTRICT ×4 di hasil restore', $restored['doc_fks'] === $expectDoc);
$check('FK hulu CASCADE ×5 di hasil restore', $restored['up_fks'] === $expectUp);
$check('tanpa orphan di hasil restore', $restored['orphans'] === 0);
$check('unique CP5B ada di hasil restore', $restored['unique_5b'] === ['invoices_job_sheet_id_unique', 'receipts_invoice_id_unique']);
$r['comparison'] = ['tables' => count($restored['tables']), 'columns' => count($restored['columns']), 'constraints' => count($restored['constraints']), 'indexes' => count($restored['indexes']), 'sequences' => count($restored['sequences']),
    'rows' => array_map(fn ($v) => $v['n'], $restored['data'])];
$dst = null;

// ── 3. Cleanup only when everything passed ──
$allPassed = collect($checks)->every(fn ($c) => $c['pass']);
$comment = $one($admin, 'select shobj_description(oid, \'pg_database\') c from pg_database where datname = ?', [SCRATCH_DB])['c'] ?? null;
$others = (int) $one($admin, 'select count(*) n from pg_stat_activity where datname = ?', [SCRATCH_DB])['n'];
$r['cleanup'] = ['all_checks_passed' => $allPassed, 'marker_matches' => $comment === $marker, 'active_connections' => $others];
if ($allPassed && $comment === $marker && $others === 0) {
    $admin->exec('DROP DATABASE '.SCRATCH_DB);
    $r['cleanup']['dropped'] = true;
    $check('database scratch dihapus dan tidak ada lagi', (int) $one($admin, 'select count(*) n from pg_database where datname = ?', [SCRATCH_DB])['n'] === 0);
} else {
    $r['cleanup']['dropped'] = false; // leave it for inspection; report
}
$check('database development tetap ada', (int) $one($admin, 'select count(*) n from pg_database where datname = ?', [SOURCE_DB])['n'] === 1);
$admin = null;

$r['checks'] = $checks;
$r['finished_at'] = date('c');
file_put_contents(__DIR__.'/../../docs/redesign/evidence/phase-9/dev-backup-restore-rehearsal-9d.json', json_encode($r, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
$pass = 0;
foreach ($checks as $c) {
    $pass += $c['pass'] ? 1 : 0;
    echo ($c['pass'] ? 'PASS ' : 'FAIL ').$c['check'].($c['pass'] || $c['detail'] === null ? '' : '  '.json_encode($c['detail']))."\n";
}
echo json_encode(['backup' => $r['backup'], 'toc' => $r['toc'], 'comparison' => $r['comparison'], 'cleanup' => $r['cleanup']], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n";
echo "{$pass}/".count($checks)." pemeriksaan lulus\n";
exit($pass === count($checks) ? 0 : 1);
