<?php

/*
 * Phase 9 · Checkpoint 9B — one real "create child" request in its own process (= own connection) on the
 * isolated `production_management_test`. The parent is loaded first (route-model binding / authenticated
 * user), then the real controller runs. Reports the outcome as it would reach the user: a controlled
 * redirect/flash, a validation error, a 404, or an unhandled exception (= HTTP 500). Prints one JSON line.
 * Usage: php create-worker.php inquiry <customer_id> | quotation <inquiry_id> | vendor_quotation <inquiry_id>
 *                              | customer_po <quotation_id> | job_sheet <purchase_order_id>
 */

use App\Http\Controllers\CustomerQuotationController;
use App\Http\Controllers\DpbInquiryController;
use App\Http\Controllers\DpbJobSheetController;
use App\Http\Controllers\DpbQuotationController;
use App\Http\Controllers\InquiryController;
use App\Models\Inquiry;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

$app = require __DIR__.'/bootstrap.php';
[$kind, $id] = [$argv[1], (int) $argv[2]];
DB::statement("SET application_name = 'cp9b-create-worker'");

$uid = uniqid('', true); // CP10C: more entropy — two workers started together collided on plain uniqid()
[$model, $user, $payload, $call] = match ($kind) {
    'inquiry' => [User::find($id), User::find($id), ['request_type' => 'Produksi Rekayasa', 'details' => ['nama_barang' => 'Uji 9B']],
        fn ($r, $m) => app(InquiryController::class)->store($r)],
    'quotation' => [Inquiry::find($id), User::where('role', User::ROLE_STAFF_DPB)->first(), ['quotation_number' => "Q-9B-$uid", 'products' => [['name' => 'Uji', 'quantity' => 1, 'material' => null, 'unit_price' => 10, 'total_price' => 10]]],
        fn ($r, $m) => app(DpbQuotationController::class)->store($r, $m)],
    'vendor_quotation' => [Inquiry::find($id), User::where('role', User::ROLE_STAFF_DPB)->first(), ['feasibility_status' => 'feasible_outhouse', 'vendor_id' => 'Vendor 9B', 'sifat_pesanan' => 'Biasa', 'jenis_pesanan' => 'Baru', 'dasar_pesanan' => 'Sketsa'],
        fn ($r, $m) => app(DpbInquiryController::class)->updateFeasibility($r, $m)],
    'customer_po' => [Quotation::find($id), ($q = Quotation::with('inquiry')->find($id)) ? User::find($q->inquiry->customer_id) : null, ['status' => 'approved', 'po_number' => "PO-9B-$uid"],
        fn ($r, $m) => app(CustomerQuotationController::class)->updateStatus($r, $m)],
    'job_sheet' => [PurchaseOrder::find($id), User::where('role', User::ROLE_STAFF_DPB)->first(), ['job_sheet_number' => "JS-9B-$uid", 'pic' => 'Uji', 'delivery_date' => '2026-12-20'],
        fn ($r, $m) => app(DpbJobSheetController::class)->store($r, $m)],
};
if (! $model || ! $user) {
    echo json_encode(['result' => 'not_found_404 (route binding)']), "\n";
    exit(0);
}
$request = Request::create('/', 'POST', $payload);
$request->setLaravelSession($session = $app['session']->driver('array'));
$request->setUserResolver(fn () => $user);
$app->instance('request', $request);
Auth::setUser($user);
$http = null;
try {
    $response = $call($request, $model);
    $http = $response?->getStatusCode();
    $result = $session->get('status') ? 'created: '.$session->get('status') : 'rejected: '.$session->get('error');
    if ($kind === 'inquiry' && $response->getTargetUrl() === route('login') && Auth::guest()) {
        $result = 'logged_out: '.$session->get('status');
    }
} catch (ValidationException $e) {
    $http = 422;
    $result = 'validation_422: '.json_encode($e->errors(), JSON_UNESCAPED_UNICODE);
} catch (HttpException $e) {
    $http = $e->getStatusCode();
    $result = 'http_'.$e->getStatusCode();
} catch (Throwable $e) {
    $http = 500;
    $prev = $e instanceof Illuminate\Database\QueryException ? $e : $e->getPrevious();
    $result = 'exception_500: '.class_basename($e).' '.($prev instanceof Illuminate\Database\QueryException ? ($prev->errorInfo[0] ?? '') : mb_substr($e->getMessage(), 0, 80));
}
echo json_encode(['result' => $result, 'http' => $http, 'location' => isset($response) && method_exists($response, 'getTargetUrl') ? $response->getTargetUrl() : null]), "\n";
