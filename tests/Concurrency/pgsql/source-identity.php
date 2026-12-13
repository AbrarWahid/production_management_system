<?php

/*
 * Phase 9 · Checkpoint 12H (test-only) — proves which application source a harness run actually loads.
 * Run INSIDE the application copy under test (no database access):
 *
 *   php tests/Concurrency/pgsql/source-identity.php <repo-dir> <commit-or-WORKTREE>
 *
 * For every class under App\Http\Controllers, App\Support and App\Models it asks this copy's Composer class loader
 * which file it would load, requires that file to live inside this copy's own app/ directory (a symlinked vendor/ that
 * points back to another checkout resolves App\ there and fails), and compares the file's git blob hash with
 * <commit>:<path> in <repo-dir> (WORKTREE = the repo's working tree). Exit 0 = identical, 2 = mismatch.
 */

$root = realpath(__DIR__.'/../../..');
[$repo, $ref] = [$argv[1] ?? null, $argv[2] ?? null];
if (! $repo || ! $ref) {
    fwrite(STDERR, "usage: source-identity.php <repo-dir> <commit|WORKTREE>\n");
    exit(64);
}
$loader = require $root.'/vendor/autoload.php';
$problems = [];
if (is_link($root.'/vendor')) {
    $problems[] = 'vendor/ is a symlink to '.realpath($root.'/vendor');
}
$blob = fn (string $content) => sha1('blob '.strlen($content)."\0".$content);
$checked = 0;
foreach (['Http/Controllers', 'Support', 'Models'] as $dir) {
    foreach (glob("$root/app/$dir/*.php") as $file) {
        $class = 'App\\'.str_replace('/', '\\', $dir).'\\'.basename($file, '.php');
        $resolved = $loader->findFile($class);
        $resolvedReal = $resolved ? realpath($resolved) : null;
        $rel = "app/$dir/".basename($file);
        if (! $resolvedReal || ! str_starts_with($resolvedReal, $root.'/app/')) {
            $problems[] = "$class loads from ".($resolvedReal ?: '(not found)').", outside $root/app";
            continue;
        }
        $expected = $ref === 'WORKTREE'
            ? (is_file("$repo/$rel") ? $blob(file_get_contents("$repo/$rel")) : null)
            : trim((string) shell_exec('git -C '.escapeshellarg($repo).' rev-parse '.escapeshellarg("$ref:$rel").' 2>/dev/null'));
        if ($expected !== $blob(file_get_contents($resolvedReal))) {
            $problems[] = "$rel differs from $ref";
        }
        $checked++;
    }
}
echo json_encode(['root' => $root, 'ref' => $ref, 'files_checked' => $checked, 'identical' => $problems === [], 'problems' => $problems], JSON_UNESCAPED_SLASHES).PHP_EOL;
exit($problems === [] ? 0 : 2);
