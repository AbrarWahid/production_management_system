<?php

/*
 * Phase 9 · Checkpoint 7E — development backup + restore rehearsal (approved).
 *  - Source `production_management` is only READ (REPEATABLE READ, READ ONLY); its exported snapshot is
 *    handed to `pg_dump --snapshot`, so the reference snapshot and the dump see identical data.
 *  - The dump goes to ~/pms-backups (new timestamped file, mode 600; never overwrites).
 *  - Restore ONLY into the scratch database `production_management_restore_check`, which must not exist
 *    beforehand; it is dropped only if every verification passes.
 * Credentials are passed to pg_dump/pg_restore via the child environment and never printed.
 *
 * Run: php tests/Preflight/backup-restore-rehearsal.php → docs/redesign/evidence/phase-9/dev-backup-restore-rehearsal.json
 */

use Illuminate\Contracts\Console\Kernel;

const SOURCE_DB = 'production_management';
const SCRATCH_DB = 'production_management_restore_check';
const MIGRATION_7C = '2026_12_09_000000_restrict_vendor_foreign_keys_on_delete';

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
$check('sumber: 7C belum tercatat, FK vendor CASCADE, unique 5B ada', ! in_array(MIGRATION_7C, $source['migrations'], true)
    && $source['vendor_fks'] === array_fill(0, 2, 'FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE') && count($source['unique_5b']) === 2);

$dir = getenv('HOME').'/pms-backups';
$file = $dir.'/production_management-pre-cp7e-'.date('Ymd-His').'.dump';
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
// Standalone token only: a short password may also occur inside schema identifiers (false positive in CP7E run 1).
$pw = preg_quote((string) $cfg['password'], '/');
$check('TOC tidak memuat kata sandi sebagai token mandiri', $cfg['password'] === '' || preg_match_all("/(?<![A-Za-z0-9_])$pw(?![A-Za-z0-9_])/", $toc['stdout']) === 0);

// ── 2. Restore into the scratch database ──
$admin = $pdo(SOURCE_DB);
$exists = (int) $one($admin, 'select count(*) n from pg_database where datname = ?', [SCRATCH_DB])['n'];
if (! $check('database scratch belum ada sebelum dibuat', $exists === 0)) {
    file_put_contents(__DIR__.'/../../docs/redesign/evidence/phase-9/dev-backup-restore-rehearsal.json', json_encode($r + ['checks' => $checks], JSON_PRETTY_PRINT));
    fwrite(STDERR, SCRATCH_DB." sudah ada; tidak disentuh. STOP.\n");
    exit(1);
}
$marker = 'CP7E restore rehearsal '.date('c');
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
$check('migration repository identik & 7C belum tercatat', $restored['migrations'] === $source['migrations'] && ! in_array(MIGRATION_7C, $restored['migrations'], true), count($restored['migrations']));
$check('FK vendor tetap CASCADE di hasil restore', $restored['vendor_fks'] === $source['vendor_fks']);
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
file_put_contents(__DIR__.'/../../docs/redesign/evidence/phase-9/dev-backup-restore-rehearsal.json', json_encode($r, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
$pass = 0;
foreach ($checks as $c) {
    $pass += $c['pass'] ? 1 : 0;
    echo ($c['pass'] ? 'PASS ' : 'FAIL ').$c['check'].($c['pass'] || $c['detail'] === null ? '' : '  '.json_encode($c['detail']))."\n";
}
echo json_encode(['backup' => $r['backup'], 'toc' => $r['toc'], 'comparison' => $r['comparison'], 'cleanup' => $r['cleanup']], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n";
echo "{$pass}/".count($checks)." pemeriksaan lulus\n";
exit($pass === count($checks) ? 0 : 1);
