<?php

/*
 * Phase 9 · Checkpoint 8E — one Logistik "create vendor PO" request in its own process (= own connection)
 * on the isolated `production_management_test`. The Job Sheet is loaded first (route-model binding), then
 * the real controller store() runs. Prints one JSON line.
 * Usage: php po-worker.php <job_sheet_id> <vendor_id> <po_number>
 */

use App\Http\Controllers\LogistikOutboundPoController;
use App\Models\JobSheet;
use App\Models\User;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

$app = require __DIR__.'/bootstrap.php';
[$id, $vendor, $number] = [(int) $argv[1], (int) $argv[2], $argv[3]];

DB::statement("SET application_name = 'cp8e-po-worker'");
$jobSheet = JobSheet::find($id);
if (! $jobSheet) {
    echo json_encode(['result' => 'not_found_404']), "\n";
    exit(0);
}
$request = Request::create('/', 'POST', ['vendor_id' => $vendor, 'po_number' => $number, 'amount' => 1000]);
$request->setLaravelSession($session = $app['session']->driver('array'));
$app->instance('request', $request);
Auth::setUser(User::where('role', User::ROLE_STAFF_LOGISTIK)->firstOrFail());
try {
    app(LogistikOutboundPoController::class)->store($request, $jobSheet);
    $result = $session->get('status') ? 'created: '.$session->get('status') : 'rejected: '.$session->get('error');
} catch (ModelNotFoundException) {
    $result = 'not_found_404 (ModelNotFoundException → 404)';
} catch (ValidationException $e) {
    $result = 'validation: '.json_encode($e->errors(), JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    $prev = $e instanceof Illuminate\Database\QueryException ? $e : $e->getPrevious();
    $result = 'exception_500: '.class_basename($e).' '.($prev instanceof Illuminate\Database\QueryException ? ($prev->errorInfo[0] ?? '') : '');
}
echo json_encode(['result' => $result]), "\n";
