<?php

/*
 * Phase 9 · Checkpoint 8B — one DPB delete request in its own process (= own connection) on the isolated
 * `production_management_test`. Mirrors routing: the model is loaded first (route-model binding snapshot),
 * then the real controller destroy() runs. Prints one JSON line.
 * Usage: php delete-worker.php quotation|jobsheet <id>
 */

use App\Http\Controllers\DpbJobSheetController;
use App\Http\Controllers\DpbQuotationController;
use App\Models\JobSheet;
use App\Models\Quotation;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

$app = require __DIR__.'/bootstrap.php';
[$kind, $id] = [$argv[1], (int) $argv[2]];

DB::statement("SET application_name = 'cp8b-delete-worker'");
$t0 = microtime(true);
$model = $kind === 'quotation' ? Quotation::find($id) : JobSheet::find($id); // route-model binding
if (! $model) {
    echo json_encode(['result' => 'not_found_404', 'ms' => 0]), "\n";
    exit(0);
}
$request = Request::create('/', 'DELETE');
$request->setLaravelSession($session = $app['session']->driver('array'));
$app->instance('request', $request);
Auth::setUser(User::where('role', User::ROLE_STAFF_DPB)->firstOrFail());
try {
    $kind === 'quotation' ? app(DpbQuotationController::class)->destroy($model) : app(DpbJobSheetController::class)->destroy($model);
    $result = $session->get('status') ? 'deleted: '.$session->get('status') : 'rejected: '.$session->get('error');
} catch (Throwable $e) {
    $result = 'exception: '.class_basename($e).' '.mb_substr($e->getMessage(), 0, 120);
}
echo json_encode(['result' => $result, 'ms' => (int) ((microtime(true) - $t0) * 1000)]), "\n";
