<?php

use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

require __DIR__.'/../../../vendor/autoload.php';

$app = require __DIR__.'/../../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (DB::connection()->getDriverName() !== 'sqlite' || ! str_ends_with((string) DB::connection()->getConfig('database'), 'e2e.sqlite')) {
    fwrite(STDERR, "Hanya untuk database e2e.sqlite\n");
    exit(1);
}

// Creates a verified customer with no inquiries (R4 happy path) on the isolated E2E database.
$user = User::updateOrCreate(['email' => $argv[1]], [
    'name' => 'Customer Tanpa Transaksi', 'password' => Hash::make('password'),
    'role' => User::ROLE_CUSTOMER, 'email_verified_at' => now(),
]);
echo json_encode(['id' => $user->id]);
