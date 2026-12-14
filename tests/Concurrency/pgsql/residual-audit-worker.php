<?php

/*
 * Phase 9 · Checkpoint 11A (audit only) — one real HTTP request through the Laravel kernel, in its own process and
 * PostgreSQL connection, against the isolated `production_management_test` (guarded in bootstrap.php).
 * Optionally pauses right after the first executed query matching `pause_after` on a transaction-scoped advisory
 * lock held by the coordinator. Uploads go to a throwaway disk root. Prints one JSON line; no secrets.
 */

use App\Models\User;
use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

$app = require __DIR__.'/bootstrap.php';
$spec = json_decode(base64_decode($argv[1]), true, flags: JSON_THROW_ON_ERROR);
config(['logging.default' => 'null', 'session.driver' => 'array', 'cache.default' => 'array',
    'filesystems.disks.public.root' => $spec['disk_root'], 'filesystems.disks.secure.root' => $spec['disk_root']]);
DB::selectOne("select set_config('application_name', ?, false)", [$spec['label']]);
DB::statement("set lock_timeout = '20s'");

$sqlstate = $constraint = $paused = $exception = null;
$trace = [];
$app->make(ExceptionHandler::class)->reportable(function (QueryException $e) use (&$sqlstate, &$constraint) {
    $sqlstate = $e->errorInfo[0] ?? null;
    $constraint = preg_match('/constraint "([^"]+)"/', $e->getMessage(), $m) ? $m[1] : null;
});
// CP12D: also record other reported exceptions (e.g. a PDOException raised by COMMIT, which is not a QueryException).
$app->make(ExceptionHandler::class)->reportable(function (Throwable $e) use (&$sqlstate, &$exception) {
    $exception = get_class($e).': '.substr($e->getMessage(), 0, 240);
    if ($sqlstate === null && $e instanceof PDOException) {
        $sqlstate = $e->errorInfo[0] ?? (is_string($e->getCode()) ? $e->getCode() : null);
    }
});
DB::listen(function (QueryExecuted $q) use ($spec, &$paused, &$trace) {
    $trace[] = $q->sql;
    if ($paused === null && ($spec['gate'] ?? 0) && preg_match($spec['pause_after'], $q->sql)) {
        $paused = $q->sql;
        DB::selectOne('select pg_advisory_xact_lock(?)', [$spec['gate']]);
    }
});

$files = [];
foreach ($spec['files'] ?? [] as $field => $f) {
    $tmp = tempnam(sys_get_temp_dir(), 'cp11a');
    file_put_contents($tmp, $f['content']);
    $files[$field] = new UploadedFile($tmp, $f['name'], $f['mime'], null, true);
}
if ($spec['user'] ?? null) { // CP11E: null = guest request (public RFQ)
    Auth::setUser(User::findOrFail($spec['user']));
}
$request = Request::create($spec['uri'], $spec['method'], $spec['data'] ?? [], [], $files, ['HTTP_REFERER' => url($spec['referer'] ?? '/')]);
$kernel = $app->make(Kernel::class);
$t0 = microtime(true);
$response = $kernel->handle($request);
$kernel->terminate($request, $response);
$session = $request->session();
$session->start();
$stored = [];
if (is_dir($spec['disk_root'])) {
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($spec['disk_root'], FilesystemIterator::SKIP_DOTS)) as $file) {
        $stored[] = substr($file->getPathname(), strlen($spec['disk_root']) + 1);
    }
    sort($stored);
}
echo json_encode([
    'label' => $spec['label'], 'paused_after' => $paused, 'http' => $response->getStatusCode(),
    'location' => $response->headers->get('Location'), 'status' => $session->get('status'), 'error' => $session->get('error'),
    'errors' => $session->get('errors')?->getBag('default')->toArray() ?: null, 'sqlstate' => $sqlstate, 'constraint' => $constraint, 'exception' => $exception,
    'files_on_disk' => $stored, 'trace' => ($spec['trace'] ?? false) ? $trace : null, 'ms' => (int) ((microtime(true) - $t0) * 1000),
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
