<?php

/*
 * Phase 9 · Checkpoint 9A — one guarded delete request (R2 inquiry destroy or R4 profile destroy) in its
 * own process (= own connection) on the isolated `production_management_test`. The model is loaded first
 * (route-model binding / authenticated user), then the real controller runs. Prints one JSON line.
 * Usage: php guard-worker.php inquiry <inquiry_id> | profile <user_id>
 */

use App\Http\Controllers\DpbInquiryController;
use App\Http\Controllers\ProfileController;
use App\Models\Inquiry;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

$app = require __DIR__.'/bootstrap.php';
[$kind, $id] = [$argv[1], (int) $argv[2]];
DB::statement("SET application_name = 'cp9a-guard-worker'");

$request = Request::create('/', 'DELETE', ['password' => 'x']);
$request->setLaravelSession($session = $app['session']->driver('array'));
$app->instance('request', $request);
try {
    if ($kind === 'inquiry') {
        $inquiry = Inquiry::find($id);
        if (! $inquiry) {
            echo json_encode(['result' => 'not_found_404']), "\n";
            exit(0);
        }
        Auth::setUser(User::where('role', User::ROLE_STAFF_DPB)->firstOrFail());
        app(DpbInquiryController::class)->destroy($inquiry);
    } else {
        $user = User::findOrFail($id);
        Auth::setUser($user);
        $request->setUserResolver(fn () => $user);
        app(ProfileController::class)->destroy($request);
    }
    $result = $session->get('status') ? 'deleted: '.$session->get('status') : ($session->get('error') ? 'rejected: '.$session->get('error') : 'deleted');
} catch (ValidationException $e) {
    $result = 'rejected: '.implode(' ', array_merge(...array_values($e->errors())));
} catch (Throwable $e) {
    $prev = $e instanceof Illuminate\Database\QueryException ? $e : $e->getPrevious();
    $result = 'exception_500: '.class_basename($e).' '.($prev instanceof Illuminate\Database\QueryException ? ($prev->errorInfo[0] ?? '') : '');
}
echo json_encode(['result' => $result]), "\n";
