<?php

use App\Models\Invoice;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../../../vendor/autoload.php';

$app = require __DIR__.'/../../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (DB::connection()->getDriverName() !== 'sqlite' || ! str_ends_with((string) DB::connection()->getConfig('database'), 'e2e.sqlite')) {
    fwrite(STDERR, "Hanya untuk database e2e.sqlite\n");
    exit(1);
}

// Phase 9 · CP6A characterisation only: set an invoice's grand_total/amount on the isolated E2E database.
$invoice = Invoice::findOrFail((int) $argv[1]);
$before = (string) $invoice->grand_total;
$invoice->forceFill(['grand_total' => $argv[2], 'amount' => $argv[2]])->save();
echo json_encode(['before' => $before, 'after' => (string) $invoice->fresh()->grand_total]);
