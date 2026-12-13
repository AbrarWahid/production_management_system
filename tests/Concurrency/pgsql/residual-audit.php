<?php

/*
 * Phase 9 · Checkpoint 11A (AUDIT ONLY) — reproduces residual integrity risks through real HTTP requests on an
 * EMPTY isolated `production_management_test` whose 11 FKs are RESTRICT (development mirror). No DDL, no
 * migrator. Interleavings are forced with an advisory gate; every "waits" claim is the blocker edge observed in
 * pg_stat_activity / pg_blocking_pids, never elapsed time. All rows it creates are truncated at the end.
 *
 * Run: php tests/Concurrency/pgsql/residual-audit.php <upload-scratch-dir> > evidence.json
 */

use App\Models\User;
use App\Support\LegacyTerbilang;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;

require __DIR__.'/bootstrap.php';

set_exception_handler(static function (Throwable $e) {
    fwrite(STDERR, $e->getMessage().PHP_EOL);
    exit(1);
});

$scratch = rtrim($argv[1] ?? '', '/');
if ($scratch === '' || ! is_dir($scratch) || (new FilesystemIterator($scratch))->valid()) {
    throw new RuntimeException('Pass an existing, empty scratch directory for uploads.');
}
$fks = DB::selectOne("select count(*) n, count(*) filter (where confdeltype = 'r' and convalidated) r from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace");
$tables = ['receipts', 'invoices', 'delivery_orders', 'outbound_pos', 'job_sheets', 'purchase_orders', 'quotations', 'vendor_quotations', 'inquiries', 'vendors', 'users'];
$rows = array_sum(array_map(fn ($t) => DB::table($t)->count(), $tables));
if ((int) $fks->n !== 11 || (int) $fks->r !== 11 || $rows !== 0) {
    throw new RuntimeException('Required: empty isolated database with 11 validated RESTRICT FKs.');
}

$pdf = "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";
$file = fn (string $name) => ['name' => $name, 'mime' => 'application/pdf', 'content' => $pdf];
$user = fn (string $role, string $tag) => User::create(['name' => "Audit $tag", 'email' => "cp11a.$tag@example.test", 'password' => bcrypt('x'), 'role' => $role])->id;
$row = fn (string $table, array $values) => DB::table($table)->insertGetId($values + ['created_at' => now(), 'updated_at' => now()]);
$inquiry = fn (int $customer, string $doc, string $status = 'feasible_inhouse', array $details = []) => $row('inquiries', ['customer_id' => $customer, 'document_number' => $doc,
    'request_type' => 'Produksi Rekayasa', 'description' => 'audit', 'details' => json_encode($details), 'feasibility_status' => $status]);
$products = [['name' => 'Poros', 'quantity' => 1, 'material' => 'S45C', 'unit_price' => 1000000, 'total_price' => 1000000]];
$quotation = fn (int $inq, string $number, string $status) => $row('quotations', ['inquiry_id' => $inq, 'quotation_number' => $number,
    'products' => json_encode($products), 'total_amount' => 1000000, 'status' => $status]);

function blockerEdge(string $label, int $blocker): ?object
{
    return DB::selectOne("select pid, wait_event_type, wait_event, query from pg_stat_activity where datname = current_database()
        and application_name = ? and wait_event_type = 'Lock' and ? = any(pg_blocking_pids(pid))", [$label, $blocker]);
}

function until(callable $probe, string $what): mixed
{
    $deadline = microtime(true) + 15;
    do {
        if ($hit = $probe()) {
            return $hit;
        }
        usleep(10000); // polling interval only; every decision is an observed lock edge or process exit
    } while (microtime(true) < $deadline);
    throw new RuntimeException("Timed out waiting for: $what");
}

function worker(array $spec): Process
{
    $p = new Process([PHP_BINARY, __DIR__.'/residual-audit-worker.php', base64_encode(json_encode($spec))]);
    $p->setTimeout(60);
    $p->start();

    return $p;
}

function result(Process $p): array
{
    $p->wait();

    return json_decode(trim($p->getOutput()), true) ?? ['raw' => trim($p->getOutput().$p->getErrorOutput())];
}

/** First request pauses after `pause_after`; the second either waits on it ('blocked') or completes ('finished'). */
function gated(string $tag, string $scratch, array $first, array $second, string $mode, array $between = []): array
{
    $gate = random_int(1, 2147483647);
    $leader = (int) DB::selectOne('select pg_backend_pid() pid, pg_advisory_lock(?) l', [$gate])->pid;
    $w = [];
    try {
        $w[0] = worker($first + ['label' => "$tag-1", 'gate' => $gate, 'disk_root' => "$scratch/$tag-1"]);
        $pausedEdge = until(function () use ($w, $tag, $leader) {
            if (! $w[0]->isRunning()) {
                throw new RuntimeException("$tag-1 exited before its pause point: ".$w[0]->getOutput().$w[0]->getErrorOutput());
            }

            return blockerEdge("$tag-1", $leader);
        }, "$tag-1 paused on gate");
        $w[1] = worker($second + ['label' => "$tag-2", 'gate' => 0, 'disk_root' => "$scratch/$tag-2"]);
        $secondEdge = $mode === 'blocked'
            ? until(fn () => blockerEdge("$tag-2", (int) $pausedEdge->pid), "$tag-2 blocked by $tag-1")
            : until(fn () => ! $w[1]->isRunning() && blockerEdge("$tag-1", $leader) ? 'finished while first still paused' : null, "$tag-2 finished");
        $more = [];
        foreach ($between as $n => $spec) { // further complete requests while the first is still paused
            $more[] = result(worker($spec + ['label' => "$tag-".($n + 3), 'gate' => 0, 'disk_root' => "$scratch/$tag-".($n + 3)]));
        }
        if ($between && ! blockerEdge("$tag-1", $leader)) {
            throw new RuntimeException("$tag-1 is no longer paused");
        }
    } finally {
        DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
    }

    return ['first_paused' => $pausedEdge, 'second' => $secondEdge, 'responses' => [result($w[0]), result($w[1]), ...$more]];
}

$report = [];
$check = function (string $id, string $claim, bool $ok, array $evidence) use (&$report) {
    $report[$id] = ['claim' => $claim, 'reproduced' => $ok] + $evidence;
};
$is500 = fn (array $r, string $state, string $constraint) => ($r['http'] ?? null) === 500 && ($r['sqlstate'] ?? null) === $state && ($r['constraint'] ?? null) === $constraint;

// E1 — two different approvals, same customer PO number; uniqueness is validated before the transaction.
$c1 = $user(User::ROLE_CUSTOMER, 'c1');
$c2 = $user(User::ROLE_CUSTOMER, 'c2');
$q1 = $quotation($inquiry($c1, 'AUD-E1-1'), 'AUD-Q-E1-1', 'pending_customer_approval');
$q2 = $quotation($inquiry($c2, 'AUD-E1-2'), 'AUD-Q-E1-2', 'pending_customer_approval');
$approve = fn (int $u, int $q) => ['user' => $u, 'method' => 'POST', 'uri' => "/quotations/$q/status",
    'data' => ['status' => 'approved', 'po_number' => 'PO/SAMA/001'], 'files' => ['document' => $file('po.pdf')]];
$x = gated('e1', $scratch, $approve($c1, $q1) + ['pause_after' => '/^insert into "purchase_orders"/'], $approve($c2, $q2), 'blocked');
[$a, $b] = $x['responses'];
$state = ['po_rows' => DB::table('purchase_orders')->where('po_number', 'PO/SAMA/001')->pluck('quotation_id')->all(),
    'q2_status' => DB::table('quotations')->where('id', $q2)->value('status'),
    'po_document_paths' => DB::table('purchase_orders')->pluck('document_path')->all()];
$check('E1', 'Dua approval berbeda dengan nomor PO sama: yang kalah HTTP 500 (23505) dan file PO-nya tertinggal', ($a['http'] ?? 0) === 302
    && $is500($b, '23505', 'purchase_orders_po_number_unique') && $state['po_rows'] === [$q1] && $state['q2_status'] === 'pending_customer_approval'
    && count($b['files_on_disk']) === 1 && ! in_array($b['files_on_disk'][0], $state['po_document_paths'], true), $x + ['state' => $state]);

// E2a — two customers, first RFQ of the year (no row to lock): number collision.
$c3 = $user(User::ROLE_CUSTOMER, 'c3');
$c4 = $user(User::ROLE_CUSTOMER, 'c4');
$rfq = fn (int $u, string $name) => ['user' => $u, 'method' => 'POST', 'uri' => '/inquiries', 'referer' => '/inquiries/create',
    'data' => ['request_type' => 'Produksi Rekayasa', 'details' => ['nama_barang' => $name]], 'files' => ['attachment' => $file("$name.pdf")]];
$rfqPause = ['pause_after' => '/from "inquiries" where "document_number".* for update$/'];
$prefix = 'RFQ'.date('y').'.';
$x = gated('e2a', $scratch, $rfq($c3, 'E2a-c3') + $rfqPause, $rfq($c4, 'E2a-c4'), 'finished');
[$a, $b] = $x['responses'];
$state = ['numbers' => DB::table('inquiries')->where('document_number', 'like', "$prefix%")->orderBy('id')->pluck('document_number', 'customer_id')->all(),
    'attachment_paths' => DB::table('inquiries')->pluck('attachment_path')->filter()->values()->all()];
$check('E2a', 'Inquiry dua customer berbeda saat belum ada RFQ tahun berjalan: satu HTTP 500 (23505), lampirannya tertinggal', ($b['status'] ?? null) === 'Inquiry berhasil dibuat.'
    && $is500($a, '23505', 'inquiries_document_number_unique') && $state['numbers'] === [$c4 => $prefix.'0001']
    && count($a['files_on_disk']) === 1 && ! in_array($a['files_on_disk'][0], $state['attachment_paths'], true), $x + ['state' => $state]);

// E2b — an RFQ row exists: both lock it (LIMIT 1 FOR UPDATE), the waiter gets the same old row back.
$x = gated('e2b', $scratch, $rfq($c3, 'E2b-c3') + $rfqPause, $rfq($c4, 'E2b-c4'), 'blocked');
[$a, $b] = $x['responses'];
$state = ['numbers' => DB::table('inquiries')->where('document_number', 'like', "$prefix%")->orderBy('id')->pluck('document_number')->all()];
$check('E2b', 'Inquiry dua customer berbeda saat RFQ sudah ada: penunggu memperoleh baris lama yang sama lalu HTTP 500 (23505)', ($a['status'] ?? null) === 'Inquiry berhasil dibuat.'
    && $is500($b, '23505', 'inquiries_document_number_unique') && $state['numbers'] === [$prefix.'0001', $prefix.'0002'] && count($b['files_on_disk']) === 1, $x + ['state' => $state]);

// E3 — two DPB quotations for different inquiries submit the same pre-generated number.
$dpb = $user(User::ROLE_STAFF_DPB, 'dpb');
$i5 = $inquiry($c1, 'AUD-E3-1');
$i6 = $inquiry($c2, 'AUD-E3-2');
$qNumber = 'Q'.date('y').'.0001';
$dpbQuote = fn (int $inq) => ['user' => $dpb, 'method' => 'POST', 'uri' => "/dpb/quotations/$inq", 'data' => ['quotation_number' => $qNumber, 'products' => $products]];
$x = gated('e3', $scratch, $dpbQuote($i5) + ['pause_after' => '/^insert into "quotations"/'], $dpbQuote($i6), 'blocked');
[$a, $b] = $x['responses'];
$state = ['quotations' => DB::table('quotations')->whereIn('inquiry_id', [$i5, $i6])->pluck('quotation_number', 'inquiry_id')->all()];
$check('E3', 'Dua Quotation DPB untuk Inquiry berbeda dengan nomor yang sama: satu HTTP 500 (23505)', ($a['status'] ?? null) === 'Quotation berhasil dikirim ke Customer.'
    && $is500($b, '23505', 'quotations_quotation_number_unique') && $state['quotations'] === [$i5 => $qNumber], $x + ['state' => $state]);

// E4 — DPB edits a quotation it read as pending while the customer approves it.
$q7 = $quotation($inquiry($c1, 'AUD-E4'), 'AUD-Q-E4', 'pending_customer_approval');
$revised = [['name' => 'Poros revisi', 'quantity' => 2, 'material' => null, 'unit_price' => 750000, 'total_price' => 1500000]];
$x = gated('e4', $scratch,
    ['user' => $dpb, 'method' => 'PATCH', 'uri' => "/dpb/quotations/$q7", 'data' => ['quotation_number' => 'AUD-Q-E4', 'products' => $revised], 'pause_after' => '/^select count\(\*\) as "aggregate" from "quotations"/'],
    ['user' => $c1, 'method' => 'POST', 'uri' => "/quotations/$q7/status", 'data' => ['status' => 'approved', 'po_number' => 'PO/E4/001']], 'finished');
[$a, $b] = $x['responses'];
$q = DB::table('quotations')->where('id', $q7)->first();
$state = ['status' => $q->status, 'total_amount' => $q->total_amount, 'products' => json_decode($q->products, true), 'po_rows' => DB::table('purchase_orders')->where('quotation_id', $q7)->count()];
// Eloquent writes only dirty columns: status equals the stale value, so it is not written — products/total are.
$check('E4', 'Edit DPB atas model basi mengubah produk dan total Quotation yang baru disetujui dan sudah memiliki PO', str_starts_with((string) ($b['status'] ?? ''), 'Penawaran disetujui')
    && ($a['status'] ?? null) === 'Quotation berhasil diperbarui.' && $state['status'] === 'approved' && $state['total_amount'] === '1500000.00' && $state['po_rows'] === 1, $x + ['state' => $state]);

// E5 — two customer tabs submit the settlement proof; Finance issues the receipt between them. The paused tab read
// the invoice as `unpaid`, so its `status` is dirty and is written over `paid`.
$finance = $user(User::ROLE_STAFF_FINANCE, 'fin');
$c5 = $user(User::ROLE_CUSTOMER, 'c5');
$q8 = $quotation($inquiry($c5, 'AUD-E5', 'feasible_inhouse', ['terms_of_payment' => 'Transfer']), 'AUD-Q-E5', 'approved');
$po = $row('purchase_orders', ['quotation_id' => $q8, 'po_number' => 'PO/E5/001', 'issued_date' => now()->toDateString()]);
$js = $row('job_sheets', ['po_id' => $po, 'job_sheet_number' => 'AUD-JS-E5', 'execution_type' => 'inhouse', 'status' => 'completed', 'delivery_date' => now()->toDateString()]);
$row('delivery_orders', ['job_sheet_id' => $js, 'do_number' => 'AUD-DO-E5', 'delivery_date' => now()->toDateString(), 'status' => 'delivered', 'quantity' => '1', 'description' => 'audit']);
$inv = $row('invoices', ['job_sheet_id' => $js, 'invoice_number' => 'AUD-INV-E5', 'date' => now()->toDateString(), 'products' => json_encode($products), 'sub_total' => 1000000, 'down_payment' => 0,
    'discount' => 0, 'dpp' => '916666.67', 'tax_ppn' => '110000.00', 'shipping_cost' => 0, 'grand_total' => '1110000.00', 'amount' => '1110000.00', 'status' => 'unpaid', 'payment_method_preference' => 'Transfer']);
$pay = fn (string $name) => ['user' => $c5, 'method' => 'POST', 'uri' => "/customer/invoices/$inv/pay", 'disk_root' => "$scratch/e5-shared",
    'data' => ['payment_method_preference' => 'Transfer'], 'files' => ['payment_proof' => $file($name)]];
$x = gated('e5', $scratch, $pay('tab-a.pdf') + ['pause_after' => '/from "inquiries" where "inquiries"."id" in/'], $pay('tab-b.pdf'), 'finished',
    [['user' => $finance, 'method' => 'POST', 'uri' => "/finance/receipts/$inv", 'data' => ['received_from' => 'Audit', 'amount_text' => LegacyTerbilang::text(1110000.0),
        'payment_for' => "Pelunasan 100%\n1 pcs", 'payment_method' => 'Transfer', 'amount' => '1110000.00']]]);
[$a, $b, $fin] = $x['responses'];
$i = DB::table('invoices')->where('id', $inv)->first();
$files = glob("$scratch/e5-shared/payment_proofs/*.pdf");
$state = ['invoice_status' => $i->status, 'receipts' => DB::table('receipts')->where('invoice_id', $inv)->count(), 'payment_proof_path' => $i->payment_proof_path,
    'proof_files_on_disk' => count($files), 'unreferenced_proof_files' => count(array_filter($files, fn ($f) => ! str_ends_with($f, (string) $i->payment_proof_path)))];
$check('E5', 'Dua tab bukti pelunasan + kuitansi Finance di antaranya: invoice yang sudah lunas kembali pending_verification walau kuitansi ada; bukti yang diverifikasi tidak lagi dirujuk',
    str_starts_with((string) ($b['status'] ?? ''), 'Konfirmasi pembayaran berhasil dikirim') && str_starts_with((string) ($fin['status'] ?? ''), 'Kuitansi berhasil diterbitkan')
    && str_starts_with((string) ($a['status'] ?? ''), 'Konfirmasi pembayaran berhasil dikirim') && $state['invoice_status'] === 'pending_verification' && $state['receipts'] === 1
    && $state['unreferenced_proof_files'] === 1, $x + ['state' => $state]);

// E6 — sequential, normal UI path: feasibility changed to rejected after the PO, then the Job Sheet is registered.
$q9 = $quotation($inquiry($c1, 'AUD-E6', 'feasible_inhouse'), 'AUD-Q-E6', 'approved');
$po9 = $row('purchase_orders', ['quotation_id' => $q9, 'po_number' => 'PO/E6/001', 'issued_date' => now()->toDateString()]);
$inq9 = DB::table('quotations')->where('id', $q9)->value('inquiry_id');
$f = result(worker(['label' => 'e6-feas', 'user' => $dpb, 'method' => 'PATCH', 'uri' => "/dpb/inquiries/$inq9/feasibility", 'disk_root' => "$scratch/e6",
    'data' => ['feasibility_status' => 'rejected', 'sifat_pesanan' => 'Pekerjaan Normal', 'jenis_pesanan' => 'Pesanan baru', 'dasar_pesanan' => 'Lainnya']]));
$j = result(worker(['label' => 'e6-js', 'user' => $dpb, 'method' => 'POST', 'uri' => "/dpb/job-sheets/$po9", 'disk_root' => "$scratch/e6",
    'data' => ['job_sheet_number' => 'AUD-JS-E6', 'pic' => 'Audit', 'delivery_date' => now()->toDateString()]]));
$type = DB::table('job_sheets')->where('po_id', $po9)->value('execution_type');
$state = ['execution_type' => $type, 'in_ppc_index' => $type === 'inhouse', 'in_logistik_vendor_queue' => $type === 'outhouse', 'po_count' => 1];
$check('E6', 'Feasibility dapat diubah menjadi rejected setelah PO; Job Sheet lalu terbit dengan execution_type "rejected" yang tidak masuk antrean PPC maupun Logistik',
    ($f['status'] ?? null) === 'Status kelayakan Inquiry berhasil diperbarui.' && ($j['status'] ?? null) === 'Job Sheet berhasil diregistrasi.' && $type === 'rejected', ['responses' => [$f, $j], 'state' => $state]);

// E7 — vendor PO amount above decimal(15,2) passes validation.
$logistik = $user(User::ROLE_STAFF_LOGISTIK, 'log');
$vendor = $row('vendors', ['name' => 'Vendor Audit']);
$q10 = $quotation($inquiry($c1, 'AUD-E7', 'feasible_outhouse'), 'AUD-Q-E7', 'approved');
$js10 = $row('job_sheets', ['po_id' => $row('purchase_orders', ['quotation_id' => $q10, 'po_number' => 'PO/E7/001', 'issued_date' => now()->toDateString()]),
    'job_sheet_number' => 'AUD-JS-E7', 'execution_type' => 'outhouse', 'status' => 'pending', 'delivery_date' => now()->toDateString()]);
$r = result(worker(['label' => 'e7', 'user' => $logistik, 'method' => 'POST', 'uri' => "/logistik/outbound-pos/$js10", 'disk_root' => "$scratch/e7",
    'data' => ['vendor_id' => $vendor, 'po_number' => 'VPO-AUD-E7', 'amount' => '100000000000000']]));
$state = ['outbound_pos' => DB::table('outbound_pos')->where('job_sheet_id', $js10)->count(), 'job_sheet_status' => DB::table('job_sheets')->where('id', $js10)->value('status')];
$check('E7', 'Nominal PO Vendor di atas decimal(15,2) lolos validasi dan menjadi HTTP 500 (22003), tanpa data parsial',
    ($r['http'] ?? null) === 500 && ($r['sqlstate'] ?? null) === '22003' && $state === ['outbound_pos' => 0, 'job_sheet_status' => 'pending'], ['response' => $r, 'state' => $state]);

$orphans = (int) DB::selectOne('select (select count(*) from quotations q left join inquiries i on i.id = q.inquiry_id where i.id is null)
    + (select count(*) from purchase_orders p left join quotations q on q.id = p.quotation_id where q.id is null)
    + (select count(*) from inquiries i left join users u on u.id = i.customer_id where u.id is null) n')->n;
$deadlock = str_contains(json_encode($report), '40P01');
DB::statement('TRUNCATE '.implode(', ', $tables).' RESTART IDENTITY CASCADE');

echo json_encode(['database' => PMS_CONCURRENCY_DB, 'restrict_fks' => (int) $fks->r, 'orphans' => $orphans, 'deadlock' => $deadlock,
    'cleanup_rows_left' => array_sum(array_map(fn ($t) => DB::table($t)->count(), $tables)), 'scenarios' => $report],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
