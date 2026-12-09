<?php

/*
 * Phase 9 · Checkpoint 8C — one Logistik "create Delivery Order" request in its own process (= own
 * connection) on the isolated `production_management_test`. Mirrors routing: the Job Sheet is loaded first
 * (route-model binding snapshot), then the real controller store() runs. Prints one JSON line.
 * Usage: php do-worker.php <job_sheet_id> <do_number>
 */

use App\Http\Controllers\LogistikDeliveryOrderController;
use App\Models\JobSheet;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

$app = require __DIR__.'/bootstrap.php';
[$id, $doNumber] = [(int) $argv[1], $argv[2]];

DB::statement("SET application_name = 'cp8c-do-worker'");
$t0 = microtime(true);
$jobSheet = JobSheet::find($id); // route-model binding
if (! $jobSheet) {
    echo json_encode(['result' => 'not_found_404', 'ms' => 0]), "\n";
    exit(0);
}
$request = Request::create('/', 'POST', ['do_number' => $doNumber, 'delivery_date' => '2026-12-10', 'quantity' => '1 lot', 'description' => 'Uji CP8C', 'forwarding_instructions' => null]);
$request->setLaravelSession($session = $app['session']->driver('array'));
$app->instance('request', $request);
Auth::setUser(User::where('role', User::ROLE_STAFF_LOGISTIK)->firstOrFail());
try {
    app(LogistikDeliveryOrderController::class)->store($request, $jobSheet);
    $result = $session->get('status') ? 'created: '.$session->get('status') : 'rejected: '.$session->get('error');
} catch (ValidationException $e) {
    $result = 'validation: '.json_encode($e->errors(), JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    $prev = $e instanceof Illuminate\Database\QueryException ? $e : $e->getPrevious();
    $result = 'exception_500: '.class_basename($e).' '.($prev instanceof Illuminate\Database\QueryException ? ($prev->errorInfo[0] ?? '') : '').' '.mb_substr($e->getMessage(), 0, 100);
}
echo json_encode(['result' => $result, 'ms' => (int) ((microtime(true) - $t0) * 1000)]), "\n";
