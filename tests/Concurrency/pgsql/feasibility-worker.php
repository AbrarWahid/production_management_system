<?php

use App\Models\Inquiry;
use App\Models\User;
use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

$app = require __DIR__.'/bootstrap.php';
[$script, $label, $action, $id, $staff, $vendorName, $gate] = $argv;
DB::selectOne("select set_config('application_name', ?, false)", [$label]);
DB::statement("set lock_timeout = '20s'");
Auth::setUser(User::findOrFail($staff));
$bound = $locked = $sqlstate = null;
$app->make(ExceptionHandler::class)->reportable(function (QueryException $e) use (&$sqlstate) {
    $sqlstate = $e->errorInfo[0];
});

Inquiry::retrieved(function (Inquiry $row) use ($gate, &$bound, &$locked) {
    if (! DB::transactionLevel()) {
        $bound = $row->feasibility_status;
        return;
    }
    $locked = $row->feasibility_status;
    if ($gate !== '0') {
        // Pause the real controller *after* it reads the parent, without extending its transaction.
        DB::selectOne('select pg_advisory_xact_lock(?)', [$gate]);
    }
});

$delete = $action === 'delete';
$url = "/dpb/inquiries/$id".($delete ? '' : '/feasibility');
$request = Request::create($url, $delete ? 'DELETE' : 'PATCH', $delete ? [] : [
    'feasibility_status' => $action,
    'vendor_id' => $vendorName,
    'sifat_pesanan' => $action === 'rejected' ? 'Biasa' : 'Segera',
    'jenis_pesanan' => 'Baru',
    'dasar_pesanan' => 'Sketsa',
]);
$kernel = $app->make(Kernel::class);
$response = $kernel->handle($request);
echo json_encode([
    'bound' => $bound, 'locked' => $locked, 'http' => $response->getStatusCode(),
    'location' => $response->headers->get('Location'), 'status' => $request->session()->get('status'),
    'error' => $request->session()->get('error'), 'sqlstate' => $sqlstate,
], JSON_THROW_ON_ERROR).PHP_EOL;
$kernel->terminate($request, $response);
