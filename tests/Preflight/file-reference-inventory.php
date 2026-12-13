<?php

/*
 * Phase 9 · Checkpoint 12K — READ-ONLY file reference inventory (Mode 1 inventory / Mode 2 dry-run report).
 *
 *   PGOPTIONS='-c default_transaction_read_only=on' php tests/Preflight/file-reference-inventory.php [--min-age-hours=24] [--list]
 *
 * Reads every file-path column the application writes or reads, and the metadata (name, size, mtime) of files on
 * the `public` disk. Never opens file contents, never writes, moves, renames, chmods or deletes anything, and runs its
 * queries inside a READ ONLY transaction that is rolled back. Output: counts per category; with --list, the paths
 * (random upload names, no customer data) so an operator can review them. A "candidate" is only a candidate:
 * nothing here decides that a file may be removed (see the 12K reconciliation design).
 */

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

$minAge = (int) (preg_grep('/^--min-age-hours=/', $argv) ? explode('=', current(preg_grep('/^--min-age-hours=/', $argv)))[1] : 24);
$list = in_array('--list', $argv, true);

// Every column that stores a path on the public disk (writers: InquiryController, PublicInquiryController,
// CustomerQuotationController, CustomerInvoiceController). vendor_quotations.document_path and payments.proof_of_payment
// have no writer in the application but are read here so that no referenced file is ever reported as unreferenced.
$sources = [
    ['inquiries', 'attachment_path'], ['purchase_orders', 'document_path'], ['invoices', 'payment_proof_path'],
    ['invoices', 'dp_proof_path'], ['vendor_quotations', 'document_path'], ['payments', 'proof_of_payment'],
];
$managed = ['inquiries', 'po-documents', 'payment_proofs']; // directories the application writes to (allowlist)
$root = rtrim(config('filesystems.disks.public.root'), '/');
// CP12L: --disk-root=PATH inventories another root explicitly (e.g. an isolated E2E run). Only the configured public
// root or a directory under storage/framework/testing/e2e-storage is accepted; anything unresolvable is refused.
if ($opt = preg_grep('/^--disk-root=/', $argv)) {
    $requested = realpath(substr(current($opt), strlen('--disk-root=')));
    $e2eBase = realpath(__DIR__.'/../../storage/framework/testing/e2e-storage');
    if (! $requested || ! is_dir($requested) || ($requested !== realpath($root) && ! ($e2eBase && str_starts_with($requested, $e2eBase.'/')))) {
        fwrite(STDERR, "Menolak: --disk-root tidak dapat diverifikasi (harus root disk public terkonfigurasi atau di bawah storage/framework/testing/e2e-storage).\n");
        exit(2);
    }
    $root = $requested;
}

DB::beginTransaction();
if (DB::getDriverName() === 'pgsql') {
    DB::statement('SET TRANSACTION READ ONLY');
}
$refs = [];          // normalised path => [table.column#id, ...]
$abnormal = [];      // stored values that are not a plain relative path inside an allowlisted directory
$sourceCounts = [];
foreach ($sources as [$table, $column]) {
    if (! Schema::hasTable($table) || ! Schema::hasColumn($table, $column)) {
        $sourceCounts["$table.$column"] = 'absent';
        continue;
    }
    $rows = DB::table($table)->whereNotNull($column)->where($column, '<>', '')->get(['id', $column]);
    $sourceCounts["$table.$column"] = $rows->count();
    foreach ($rows as $r) {
        $raw = (string) $r->{$column};
        $path = ltrim(preg_replace('#^(/?storage/)#', '', $raw), '/');
        if ($path !== $raw || str_contains($path, '..') || ! in_array(explode('/', $path)[0], $managed, true)) {
            $abnormal[] = "$table.$column#{$r->id}";
        }
        $refs[$path][] = "$table.$column#{$r->id}";
    }
}
DB::rollBack();

$files = [];         // relative path => [size, age hours]
$unmanaged = 0;
if (is_dir($root)) {
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS));
    foreach ($it as $f) {
        if (! $f->isFile()) {
            continue;
        }
        $rel = substr($f->getPathname(), strlen($root) + 1);
        if (! in_array(explode('/', $rel)[0], $managed, true)) {
            $unmanaged++; // e.g. .gitignore or files PMS does not manage: never candidates
            continue;
        }
        $files[$rel] = [$f->getSize(), (time() - $f->getMTime()) / 3600];
    }
}

$unreferenced = array_diff_key($files, $refs);
$candidates = array_filter($unreferenced, fn ($m) => $m[1] >= $minAge);
$tooRecent = array_diff_key($unreferenced, $candidates);
$missing = array_diff_key($refs, $files);
$shared = array_filter($refs, fn ($owners) => count($owners) > 1);
$byDir = fn (array $paths) => array_count_values(array_map(fn ($p) => explode('/', $p)[0], array_keys($paths)));

$report = [
    'database' => DB::connection()->getDatabaseName(), 'disk_root' => $root, 'managed_directories' => $managed, 'min_age_hours' => $minAge,
    'reference_columns' => $sourceCounts,
    'files_in_managed_directories' => count($files), 'files_by_directory' => $byDir($files), 'unmanaged_files_ignored' => $unmanaged,
    'referenced_paths' => count($refs),
    'orphan_candidates_older_than_min_age' => count($candidates), 'orphan_candidates_by_directory' => $byDir($candidates),
    'unreferenced_but_too_recent' => count($tooRecent),
    'missing_files_referenced_by_database' => count($missing),
    'shared_paths_referenced_by_more_than_one_row' => count($shared),
    'abnormal_stored_paths' => count($abnormal),
    'bytes_in_orphan_candidates' => array_sum(array_column($candidates, 0)),
    // CP12L: candidates are never definitive — other databases or sources sharing this root are not checked here.
    'candidates_definitive' => false,
    'note' => 'Only this database was compared. A candidate is not proof that a file is unused (see 12K design).',
];
if ($list) {
    $report += ['list_orphan_candidates' => array_keys($candidates), 'list_missing' => array_map(null, array_keys($missing), array_values($missing)),
        'list_shared' => $shared, 'list_abnormal' => $abnormal];
}
echo json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES).PHP_EOL;
