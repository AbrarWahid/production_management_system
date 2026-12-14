<?php

use App\Models\User;
use Illuminate\Auth\Events\Authenticated;
use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;

$app = require __DIR__.'/bootstrap.php';
[$script, $action, $customer, $label, $gate] = $argv;
config(['session.driver' => 'database', 'session.lottery' => [0, 100], 'cache.default' => 'array']);
DB::selectOne("select set_config('application_name', ?, false)", [$label]);
DB::statement("set lock_timeout = '20s'");
$kernel = $app->make(Kernel::class);
$email = User::findOrFail($customer)->email;
$login = Request::create('/login', 'POST', ['email' => $email, 'password' => 'password']);
$response = $kernel->handle($login);
$kernel->terminate($login, $response);
if ($response->headers->get('Location') !== route('dashboard') || ! Auth::check()) {
    throw new RuntimeException('Test login did not establish a web session');
}
$cookies = [];
foreach ($response->headers->getCookies() as $cookie) {
    $cookies[$cookie->getName()] = $cookie->getValue();
}
$oldId = $login->session()->getId();
$oldToken = $login->session()->token();
Auth::forgetGuards(); // The next request must authenticate using the saved session, not a cached user.
$sqlstate = $authenticated = $heldAt = null;
Event::listen(Authenticated::class, function ($event) use (&$authenticated) {
    $authenticated = $event->user->id;
});
$app->make(ExceptionHandler::class)->reportable(function (QueryException $e) use (&$sqlstate) {
    $sqlstate = $e->errorInfo[0];
});

$delete = $action === 'delete';
DB::listen(function (QueryExecuted $q) use ($gate, $delete, &$heldAt) {
    // Pause inside the real transaction, after R4 locks the user or creation reads the last RFQ.
    $table = $delete ? 'users' : 'inquiries';
    if ($gate !== '0' && $heldAt === null && str_contains($q->sql, "from \"$table\"") && str_ends_with($q->sql, 'for update')) {
        $heldAt = $q->sql;
        DB::selectOne('select pg_advisory_xact_lock(?)', [$gate]);
    }
});
$request = Request::create($delete ? '/profile' : '/inquiries', $delete ? 'DELETE' : 'POST',
    $delete ? ['password' => 'password'] : ['request_type' => 'Produksi Rekayasa', 'details' => ['nama_barang' => $label]],
    $cookies, [], ['HTTP_REFERER' => url($delete ? '/profile' : '/inquiries/create')]);
try {
    $response = $kernel->handle($request);
    $kernel->terminate($request, $response);
    $session = $request->session();
    $session->start(); // Read the saved session, including the rehydrated validation error bag.
    $id = $session->getId();
    echo json_encode([
        'action' => $action, 'authenticated_before_lock' => $authenticated === (int) $customer,
        'held_at' => $heldAt, 'http' => $response->getStatusCode(), 'location' => $response->headers->get('Location'),
        'status' => $session->get('status'), 'account_error' => $session->get('errors')?->first('account'),
        'sqlstate' => $sqlstate, 'guest' => Auth::guest(),
        'session_auth_id' => $session->get(Auth::guard('web')->getName()),
        'session_id_changed' => $id !== $oldId, 'csrf_changed' => $session->token() !== $oldToken,
        'old_session_exists' => DB::table('sessions')->where('id', $oldId)->exists(),
        'new_session_saved' => DB::table('sessions')->where('id', $id)->exists(),
    ], JSON_THROW_ON_ERROR).PHP_EOL;
} finally {
    DB::table('sessions')->whereIn('id', [$oldId, $request->session()->getId()])->delete();
}
