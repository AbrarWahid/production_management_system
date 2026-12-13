<?php

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

/*
 * Shared bootstrap for the PostgreSQL concurrency harness (Phase 9 · Checkpoint 2D).
 * Credentials come from the developer's .env; only DB_DATABASE is overridden. The harness refuses
 * to run against anything but the isolated `production_management_test` database.
 */
const PMS_CONCURRENCY_DB = 'production_management_test';

putenv('DB_CONNECTION=pgsql');
putenv('DB_DATABASE='.PMS_CONCURRENCY_DB);
putenv('APP_ENV=testing');
putenv('SESSION_DRIVER=array');
$_ENV['DB_DATABASE'] = $_SERVER['DB_DATABASE'] = PMS_CONCURRENCY_DB;

require __DIR__.'/../../../vendor/autoload.php';
$app = require __DIR__.'/../../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

// CP12H: an unreachable database must not end with exit 0 (Laravel's handler renders the exception and returns).
try {
    $pmsCurrentDb = DB::connection()->getDriverName() === 'pgsql' ? DB::selectOne('select current_database() as d')->d : null;
} catch (Throwable $e) {
    fwrite(STDERR, 'ENVIRONMENT: database tidak dapat dihubungi: '.substr($e->getMessage(), 0, 200)."\n");
    exit(2);
}
if ($pmsCurrentDb !== PMS_CONCURRENCY_DB) {
    fwrite(STDERR, "Menolak berjalan: hanya untuk database ".PMS_CONCURRENCY_DB."\n");
    exit(2);
}

return $app;
