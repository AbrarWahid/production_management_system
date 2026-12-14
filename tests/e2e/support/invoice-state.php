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

$invoice = Invoice::findOrFail((int) ($argv[1] ?? 0));
echo json_encode(['status' => $invoice->status, 'dp_proof_path' => $invoice->dp_proof_path, 'has_receipt' => (bool) $invoice->receipt]);
