<?php

/*
 * PostgreSQL concurrency harness (Phase 9 · Checkpoint 2D). Two or more independent PHP processes
 * (= independent connections) race on the same Job Sheet / Invoice.
 *
 * Setup (once): see docs/redesign/phase-9-checkpoint-2d-financial-constraints.md
 * Run:          php tests/Concurrency/pgsql/run.php
 * Only ever touches the isolated `production_management_test` database (guarded in bootstrap.php).
 */

use App\Models\DeliveryOrder;
use App\Models\Inquiry;
use App\Models\Invoice;
use App\Models\JobSheet;
use App\Models\OutboundPo;
use App\Models\Vendor;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\User;
use Illuminate\Support\Facades\DB;

require __DIR__.'/bootstrap.php';

function fixture(bool $withInvoice): array
{
    DB::statement('TRUNCATE receipts, invoices, delivery_orders, outbound_pos, job_sheets, purchase_orders, quotations, vendor_quotations, inquiries, users RESTART IDENTITY CASCADE');
    $customer = User::create(['name' => 'Customer CC', 'email' => 'cc@polman.test', 'password' => bcrypt('x'), 'role' => User::ROLE_CUSTOMER]);
    $inquiry = Inquiry::create(['customer_id' => $customer->id, 'document_number' => 'RFQ-CC-1', 'request_type' => 'Produksi Rekayasa', 'description' => 'Uji', 'details' => [], 'feasibility_status' => 'feasible_inhouse']);
    $products = [['name' => 'Poros', 'quantity' => 1, 'material' => 'S45C', 'unit_price' => 1000000, 'total_price' => 1000000]];
    $quotation = Quotation::create(['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-CC-1', 'products' => $products, 'total_amount' => 1000000, 'status' => 'approved']);
    $po = PurchaseOrder::create(['quotation_id' => $quotation->id, 'po_number' => 'PO-CC-1', 'issued_date' => '2026-12-01']);
    $jobSheet = JobSheet::create(['po_id' => $po->id, 'job_sheet_number' => 'JS-CC-1', 'execution_type' => 'inhouse', 'status' => 'completed', 'delivery_date' => '2026-12-05']);
    DeliveryOrder::create(['job_sheet_id' => $jobSheet->id, 'do_number' => 'DO-CC-1', 'delivery_date' => '2026-12-06', 'status' => 'delivered', 'quantity' => '1 lot', 'description' => 'Uji']);
    $invoice = $withInvoice ? Invoice::create(['job_sheet_id' => $jobSheet->id, 'invoice_number' => 'Inv-CC-BASE', 'date' => '2026-12-07', 'products' => $products,
        'sub_total' => 1000000, 'down_payment' => 0, 'discount' => 0, 'dpp' => '916666.67', 'tax_ppn' => '110000.00', 'shipping_cost' => 0, 'grand_total' => '1110000.00', 'amount' => '1110000.00', 'status' => 'pending_verification']) : null;

    return [$jobSheet->id, $invoice?->id];
}

/** @param array<int, array{0:string,1:int,2:int,3:int}> $workers [mode, startOffsetMs, holdMs, lockTimeoutMs] */
function race(string $kind, int $id, array $workers, string $target = 'in_progress', string $from = 'pending'): array
{
    $base = (int) (microtime(true) * 1000) + 800;
    $procs = [];
    foreach ($workers as [$mode, $offset, $hold, $timeout]) {
        $cmd = [PHP_BINARY, __DIR__.'/worker.php', $kind, (string) $id, $mode, (string) ($base + $offset), (string) $hold, (string) $timeout, $target, $from];
        $procs[] = [$p = proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes), $pipes];
    }
    $out = [];
    foreach ($procs as [$p, $pipes]) {
        $line = trim(stream_get_contents($pipes[1])).trim(stream_get_contents($pipes[2]));
        proc_close($p);
        $out[] = json_decode($line, true) ?? ['raw' => $line];
    }

    return $out;
}

$report = [];
$check = function (string $name, array $results, bool $ok) use (&$report) {
    $report[] = ['scenario' => $name, 'pass' => $ok, 'results' => $results];
};
$count = fn (string $table) => DB::table($table)->count();
$has = fn (array $rs, string $needle) => count(array_filter($rs, fn ($r) => str_starts_with($r['result'] ?? '', $needle)));

// ── Invoices ──
[$js] = fixture(false);
$r = race('invoice', $js, [['request', 0, 0, 0], ['request', 0, 0, 0]]);
$check('invoice: dua request bersamaan', $r, $count('invoices') === 1 && $has($r, 'created') === 1 && $has($r, 'rejected') === 1);

[$js] = fixture(false);
$r = race('invoice', $js, [['hold', 0, 1500, 0], ['request', 300, 0, 0]]);
$check('invoice: request kedua menunggu lock lalu ditolak', $r, $count('invoices') === 1 && ($r[1]['result'] ?? '') !== 'created' && ($r[1]['ms'] ?? 0) >= 900);

[$js] = fixture(false);
$r = race('invoice', $js, [['abort', 0, 1000, 0], ['request', 300, 0, 0]]);
$check('invoice: transaksi pertama rollback sebelum commit, kedua berhasil', $r, $count('invoices') === 1 && ($r[1]['result'] ?? '') === 'created');

[$js] = fixture(false);
$r = race('invoice', $js, [['hold', 0, 1500, 0], ['request', 300, 0, 300]]);
$check('invoice: lock_timeout menghasilkan kegagalan terkendali tanpa tulis', $r, $count('invoices') === 1 && str_contains($r[1]['result'] ?? '', 'QueryException'));

$r = race('invoice', $js, [['request', 0, 0, 0]]);
$check('invoice: retry setelah sukses ditolak', $r, $count('invoices') === 1 && $has($r, 'rejected') === 1);

// ── Receipts ──
[, $inv] = fixture(true);
$r = race('receipt', $inv, [['request', 0, 0, 0], ['request', 0, 0, 0]]);
$check('kuitansi: dua request bersamaan', $r, $count('receipts') === 1 && Invoice::find($inv)->status === 'paid' && $has($r, 'created') === 1);

[, $inv] = fixture(true);
$r = race('receipt', $inv, [['hold', 0, 1500, 0], ['request', 300, 0, 0]]);
$check('kuitansi: request kedua menunggu lock lalu ditolak', $r, $count('receipts') === 1 && ($r[1]['result'] ?? '') !== 'created' && ($r[1]['ms'] ?? 0) >= 900);

[, $inv] = fixture(true);
$r = race('receipt', $inv, [['abort', 0, 1000, 0], ['request', 300, 0, 0]]);
$check('kuitansi: rollback pertama, kedua berhasil', $r, $count('receipts') === 1 && ($r[1]['result'] ?? '') === 'created');

[, $inv] = fixture(true);
$r = race('receipt', $inv, [['hold', 0, 1500, 0], ['request', 300, 0, 300]]);
$check('kuitansi: lock_timeout terkendali', $r, $count('receipts') === 1 && str_contains($r[1]['result'] ?? '', 'QueryException'));

$r = race('receipt', $inv, [['request', 0, 0, 0]]);
$check('kuitansi: retry setelah sukses ditolak', $r, $count('receipts') === 1 && $has($r, 'rejected') === 1);

// ── PPC status (R3, Kanban payload status=in_progress, from=pending) ──
$ppcFixture = function (): int {
    [$js] = fixture(false);
    JobSheet::whereKey($js)->update(['status' => 'pending']);

    return $js;
};
$status = fn (int $js) => JobSheet::find($js)->status;

$js = $ppcFixture();
$r = race('ppc', $js, [['request', 0, 0, 0], ['request', 0, 0, 0]]);
$check('ppc: dua klik "Mulai Produksi" bersamaan', $r, $status($js) === 'in_progress' && $has($r, 'created') === 1 && $has($r, 'validation') === 1);

$js = $ppcFixture();
$r = race('ppc', $js, [['hold', 0, 1500, 0], ['request', 300, 0, 0]]);
$check('ppc: request kedua menunggu lock lalu ditolak sebagai kedaluwarsa', $r, $status($js) === 'in_progress' && str_starts_with($r[1]['result'] ?? '', 'validation') && ($r[1]['ms'] ?? 0) >= 900);

$js = $ppcFixture();
$r = race('ppc', $js, [['abort', 0, 1000, 0], ['request', 300, 0, 0]]);
$check('ppc: transaksi pertama rollback, kedua berhasil', $r, $status($js) === 'in_progress' && ($r[1]['result'] ?? '') === 'created');

// ── PPC final matrix (Checkpoint 3B) ──
$js = $ppcFixture();
JobSheet::whereKey($js)->update(['status' => 'in_progress']);
$r = race('ppc', $js, [['request', 0, 0, 0], ['request', 0, 0, 0]], 'completed', 'in_progress');
$check('ppc: dua "Tandai Selesai" bersamaan', $r, $status($js) === 'completed' && $has($r, 'created') === 1 && $has($r, 'validation') === 1);

$r = race('ppc', $js, [['request', 0, 0, 0]], 'in_progress', 'completed');
$check('ppc: membuka kembali completed ditolak', $r, $status($js) === 'completed' && $has($r, 'validation') === 1);

$r = race('ppc', $js, [['request', 0, 0, 0]], 'in_progress', 'in_progress');
$check('ppc: token from palsu pada completed ditolak', $r, $status($js) === 'completed' && $has($r, 'validation') === 1);

// ── Logistik vendor PO (Checkpoint 3B) ──
$vendorFixture = function (): int {
    [$js] = fixture(false);
    JobSheet::whereKey($js)->update(['execution_type' => 'outhouse', 'status' => 'in_progress']);
    $vendor = Vendor::create(['name' => 'Vendor CC']);

    return OutboundPo::create(['job_sheet_id' => $js, 'vendor_id' => $vendor->id, 'po_number' => 'VPO-CC-1', 'amount' => 1000000, 'status' => 'pending'])->id;
};
$pair = fn (int $po) => [OutboundPo::find($po)->status, JobSheet::find(OutboundPo::find($po)->job_sheet_id)->status];

$po = $vendorFixture();
$r = race('vendor', $po, [['request', 0, 0, 0], ['request', 0, 0, 0]], 'completed');
$check('logistik: dua penyelesaian PO vendor bersamaan', $r, $pair($po) === ['completed', 'completed'] && $has($r, 'created') === 1 && $has($r, 'validation') === 1);

$r = race('vendor', $po, [['request', 0, 0, 0]], 'completed');
$check('logistik: penyelesaian berulang ditolak', $r, $pair($po) === ['completed', 'completed'] && $has($r, 'validation') === 1);

$r = race('vendor', $po, [['request', 0, 0, 0]], 'pending');
$check('logistik: completed → pending ditolak', $r, $pair($po) === ['completed', 'completed'] && $has($r, 'validation') === 1);

$po = $vendorFixture();
$r = race('vendor', $po, [['hold', 0, 1500, 0], ['request', 300, 0, 0]], 'completed');
$check('logistik: request kedua menunggu lock lalu ditolak', $r, $pair($po) === ['completed', 'completed'] && ($r[1]['ms'] ?? 0) >= 900 && str_starts_with($r[1]['result'] ?? '', 'validation'));

$po = $vendorFixture();
$r = race('vendor', $po, [['abort', 0, 1000, 0], ['request', 300, 0, 0]], 'completed');
$check('logistik: rollback pertama, kedua berhasil', $r, $pair($po) === ['completed', 'completed'] && ($r[1]['result'] ?? '') === 'created');

$passed = count(array_filter($report, fn ($x) => $x['pass']));
file_put_contents(__DIR__.'/../../../docs/redesign/evidence/phase-9/pgsql-concurrency.json', json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
foreach ($report as $x) {
    echo ($x['pass'] ? 'PASS ' : 'FAIL ').$x['scenario'].'  '.json_encode(array_map(fn ($r) => ($r['result'] ?? $r['raw'] ?? '?').' ('.($r['ms'] ?? '-').'ms)', $x['results']), JSON_UNESCAPED_UNICODE).PHP_EOL;
}
echo "{$passed}/".count($report)." skenario lulus\n";
exit($passed === count($report) ? 0 : 1);
