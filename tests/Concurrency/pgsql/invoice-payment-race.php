<?php

/*
 * Phase 9 · Checkpoint 11C — deterministic races between the customer payment-proof upload
 * (POST /customer/invoices/{id}/pay) and Finance (receipt issuance, DP verification) on the same invoice, through
 * real HTTP requests in separate processes/connections (residual-audit-worker.php). Requires an EMPTY isolated
 * `production_management_test` whose 11 FKs are RESTRICT (development mirror: 7C + 8E + 9B). The first request pauses
 * on an advisory gate after a chosen query; every "waits" claim is the blocker edge in pg_stat_activity /
 * pg_blocking_pids, never elapsed time. Failure injection uses temporary triggers dropped in `finally`. Uploads go to
 * a throwaway directory. All rows are truncated at the end.
 *
 * Run: php tests/Concurrency/pgsql/invoice-payment-race.php <empty-scratch-dir> > evidence.json
 */

use App\Models\User;
use App\Support\LegacyInvoiceCalculator;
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
$tables = ['receipts', 'invoices', 'delivery_orders', 'outbound_pos', 'job_sheets', 'purchase_orders', 'quotations', 'vendor_quotations', 'inquiries', 'vendors', 'users'];
$fks = DB::selectOne("select count(*) n, count(*) filter (where confdeltype = 'r' and convalidated) r from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace");
if ((int) $fks->n !== 11 || (int) $fks->r !== 11 || array_sum(array_map(fn ($t) => DB::table($t)->count(), $tables)) !== 0) {
    throw new RuntimeException('Required: empty isolated database with 11 validated RESTRICT FKs.');
}
register_shutdown_function(function () use ($tables) {
    DB::unprepared('DROP TRIGGER IF EXISTS cp11c_fail ON invoices; DROP TRIGGER IF EXISTS cp11c_fail ON receipts; DROP FUNCTION IF EXISTS cp11c_fail();');
    DB::statement('TRUNCATE '.implode(', ', $tables).' RESTART IDENTITY CASCADE'); // verified empty above
});

function edge(string $label, int $blocker): ?object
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
        usleep(10000); // polling interval only; decisions are observed lock edges or process exits
    } while (microtime(true) < $deadline);
    throw new RuntimeException("Timed out waiting for: $what");
}

function start(array $spec): Process
{
    $p = new Process([PHP_BINARY, __DIR__.'/residual-audit-worker.php', base64_encode(json_encode($spec))]);
    $p->setTimeout(60);
    $p->start();

    return $p;
}

function finish(Process $p): array
{
    $p->wait();

    return json_decode(trim($p->getOutput()), true) ?? ['raw' => trim($p->getOutput().$p->getErrorOutput())];
}

/** First request pauses after `pause_after`; the second waits on it ('blocked') or completes ('finished'); $between run while the first is still paused. */
function gated(string $tag, string $disk, array $first, array $second, string $mode, array $between = []): array
{
    $gate = random_int(1, 2147483647);
    $leader = (int) DB::selectOne('select pg_backend_pid() pid, pg_advisory_lock(?) l', [$gate])->pid;
    $more = [];
    try {
        $w1 = start($first + ['label' => "$tag-1", 'gate' => $gate, 'disk_root' => $disk]);
        $paused = until(fn () => $w1->isRunning() ? edge("$tag-1", $leader) : 'exited', "$tag-1 paused");
        if ($paused === 'exited') { // e.g. the pre-11C upload never locks the invoice: record what happened instead
            $r1 = finish($w1);
            $rest = array_map(fn ($s, $n) => finish(start($s + ['label' => "$tag-$n", 'gate' => 0, 'disk_root' => $disk])), [$second, ...$between], range(2, count($between) + 2));

            return ['first_paused' => null, 'note' => "$tag-1 finished without executing the pause query", 'second' => null, 'responses' => [$r1, ...$rest]];
        }
        $w2 = start($second + ['label' => "$tag-2", 'gate' => 0, 'disk_root' => $disk]);
        $secondEdge = $mode === 'blocked'
            ? until(fn () => edge("$tag-2", (int) $paused->pid), "$tag-2 blocked by $tag-1")
            : until(fn () => ! $w2->isRunning() && edge("$tag-1", $leader) ? 'finished while the first request was still paused' : null, "$tag-2 finished");
        foreach ($between as $n => $spec) {
            $more[] = finish(start($spec + ['label' => "$tag-".($n + 3), 'gate' => 0, 'disk_root' => $disk]));
        }
        if ($between && ! edge("$tag-1", $leader)) {
            throw new RuntimeException("$tag-1 is no longer paused");
        }
    } finally {
        DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
    }

    return ['first_paused' => $paused, 'second' => $secondEdge, 'responses' => [finish($w1), finish($w2), ...$more]];
}

$pdf = "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";
$customer = User::create(['name' => 'Customer 11C', 'email' => 'c.11c@example.test', 'password' => bcrypt('x'), 'role' => User::ROLE_CUSTOMER])->id;
$finance = User::create(['name' => 'Finance 11C', 'email' => 'f.11c@example.test', 'password' => bcrypt('x'), 'role' => User::ROLE_STAFF_FINANCE])->id;
$products = [['name' => 'Poros', 'quantity' => 2, 'material' => 'S45C', 'unit_price' => 1000000, 'total_price' => 2000000]];
$row = fn (string $t, array $v) => DB::table($t)->insertGetId($v + ['created_at' => now(), 'updated_at' => now()]);
$invoice = function (string $tag, string $status, int $dp = 0, array $extra = []) use ($row, $customer, $products) {
    $inq = $row('inquiries', ['customer_id' => $customer, 'document_number' => "RFQ-11C-$tag", 'request_type' => 'Produksi Rekayasa', 'description' => 'uji',
        'details' => json_encode(['terms_of_payment' => 'Transfer']), 'feasibility_status' => 'feasible_inhouse']);
    $q = $row('quotations', ['inquiry_id' => $inq, 'quotation_number' => "Q-11C-$tag", 'products' => json_encode($products), 'total_amount' => 2000000, 'status' => 'approved']);
    $po = $row('purchase_orders', ['quotation_id' => $q, 'po_number' => "PO-11C-$tag", 'issued_date' => '2026-12-13']);
    $js = $row('job_sheets', ['po_id' => $po, 'job_sheet_number' => "JS-11C-$tag", 'execution_type' => 'inhouse', 'status' => 'completed', 'delivery_date' => '2026-12-13']);
    $row('delivery_orders', ['job_sheet_id' => $js, 'do_number' => "DO-11C-$tag", 'delivery_date' => '2026-12-13', 'status' => 'delivered', 'quantity' => '2', 'description' => 'uji']);
    $c = LegacyInvoiceCalculator::calculate($products, $dp, 0, 0);

    return $row('invoices', ['job_sheet_id' => $js, 'invoice_number' => "Inv-11C-$tag", 'date' => '2026-12-13', 'products' => json_encode($products), 'sub_total' => $c['sub_total'],
        'down_payment' => $dp, 'discount' => 0, 'dpp' => $c['dpp'], 'tax_ppn' => $c['tax_ppn'], 'shipping_cost' => 0, 'grand_total' => $c['grand_total'], 'amount' => $c['grand_total'],
        'status' => $status, 'payment_method_preference' => 'Transfer'] + $extra);
};
$seedFile = function (string $disk, string $name) use ($pdf) {
    @mkdir("$disk/payment_proofs", 0700, true);
    file_put_contents("$disk/payment_proofs/$name", $pdf);

    return "payment_proofs/$name";
};
$upload = fn (int $inv, string $name) => ['user' => $customer, 'method' => 'POST', 'uri' => "/customer/invoices/$inv/pay", 'referer' => '/customer/invoices',
    'data' => ['payment_method_preference' => 'Transfer'], 'files' => ['payment_proof' => ['name' => $name, 'mime' => 'application/pdf', 'content' => $pdf]]];
$receipt = function (int $inv) use ($finance) {
    $gt = (string) DB::table('invoices')->where('id', $inv)->value('grand_total');

    return ['user' => $finance, 'method' => 'POST', 'uri' => "/finance/receipts/$inv", 'referer' => '/finance/receipts',
        'data' => ['received_from' => 'PT Uji', 'amount_text' => LegacyTerbilang::text((float) $gt), 'payment_for' => "Pelunasan 100%\n2 pcs", 'payment_method' => 'Transfer', 'amount' => $gt]];
};
$approveDp = fn (int $inv) => ['user' => $finance, 'method' => 'POST', 'uri' => "/finance/receipts/$inv/approve-dp", 'referer' => '/finance/receipts'];
$money = ['sub_total', 'down_payment', 'discount', 'dpp', 'tax_ppn', 'shipping_cost', 'grand_total', 'amount'];
$state = function (int $inv, string $disk) use ($money) {
    $i = DB::table('invoices')->where('id', $inv)->first();
    $files = is_dir("$disk/payment_proofs") ? array_values(array_map(fn ($f) => 'payment_proofs/'.basename($f), glob("$disk/payment_proofs/*"))) : [];
    sort($files);

    return ['status' => $i->status, 'payment_proof_path' => $i->payment_proof_path, 'dp_proof_path' => $i->dp_proof_path, 'money' => array_intersect_key((array) $i, array_flip($money)),
        'receipts' => DB::table('receipts')->where('invoice_id', $inv)->get(['amount', 'amount_text'])->map(fn ($r) => (array) $r)->all(), 'payments' => DB::table('payments')->count(),
        'files_on_disk' => $files];
};
$lockSql = '/^select \* from "invoices" where "invoices"\."id" = \? limit 1 for update$/';
$ok = fn (array $r, string $flash, ?string $error = null) => ($r['http'] ?? null) === 302 && ($r['sqlstate'] ?? null) === null
    && ($error ? ($r['error'] ?? null) === $error && ($r['status'] ?? null) === null : str_starts_with((string) ($r['status'] ?? ''), $flash));
$waitsOnInvoice = fn ($e) => is_object($e) && preg_match('/from "invoices" where "invoices"\."id" = \$1 limit 1 for update/', $e->query) === 1;
$report = [];
$check = function (string $id, string $claim, bool $pass, array $evidence) use (&$report) {
    $report[$id] = ['claim' => $claim, 'pass' => $pass] + $evidence;
};

// A — upload takes the invoice lock first; Finance's receipt waits, then verifies the new proof.
$disk = "$scratch/a";
$inv = $invoice('A', 'unpaid');
$x = gated('a', $disk, $upload($inv, 'a.pdf') + ['pause_after' => $lockSql], $receipt($inv), 'blocked');
[$u, $f] = $x['responses'];
$s = $state($inv, $disk);
$check('A', 'Upload lebih dahulu: kuitansi Finance menunggu lock Invoice, membaca bukti terbaru, menerbitkan kuitansi', $ok($u, 'Konfirmasi pembayaran berhasil') && $ok($f, 'Kuitansi berhasil diterbitkan')
    && $waitsOnInvoice($x['second']) && $s['status'] === 'paid' && count($s['receipts']) === 1 && $s['files_on_disk'] === [$s['payment_proof_path']], $x + ['state' => $s]);

// A2 — DP stage: upload first, Finance DP verification waits, then approves the uploaded DP proof.
$disk = "$scratch/a2";
$inv = $invoice('A2', 'unpaid', 400000);
$x = gated('a2', $disk, $upload($inv, 'dp.pdf') + ['pause_after' => $lockSql], $approveDp($inv), 'blocked');
[$u, $f] = $x['responses'];
$s = $state($inv, $disk);
$check('A2', 'Upload DP lebih dahulu: verifikasi DP Finance menunggu, lalu menyetujui bukti DP terbaru', $ok($u, 'Konfirmasi pembayaran Uang Muka') && $ok($f, 'Pembayaran Uang Muka (DP) berhasil diverifikasi')
    && $waitsOnInvoice($x['second']) && $s['status'] === 'dp_paid' && $s['files_on_disk'] === [$s['dp_proof_path']], $x + ['state' => $s]);

// B — Finance takes the invoice lock first and issues the receipt; the upload (bound while pending) waits and is refused.
$disk = "$scratch/b";
$verified = $seedFile($disk, 'terverifikasi.pdf');
$inv = $invoice('B', 'pending_verification', 0, ['payment_proof_path' => $verified]);
$before = $state($inv, $disk)['money'];
$x = gated('b', $disk, $receipt($inv) + ['pause_after' => $lockSql], $upload($inv, 'basi.pdf'), 'blocked');
[$f, $u] = $x['responses'];
$s = $state($inv, $disk);
$check('B', 'Finance lebih dahulu: upload menunggu, membaca status lunas, ditolak; bukti terverifikasi & kuitansi tetap, tanpa file baru', $ok($f, 'Kuitansi berhasil diterbitkan')
    && $ok($u, '', 'Tagihan ini sudah lunas.') && $waitsOnInvoice($x['second']) && $s['status'] === 'paid' && count($s['receipts']) === 1 && $s['payment_proof_path'] === $verified
    && $s['files_on_disk'] === [$verified] && $s['money'] === $before, $x + ['state' => $s]);

// C — two uploads: the second waits, sees the first proof, replaces it per the existing rule; no lost update, no orphan.
$disk = "$scratch/c";
$inv = $invoice('C', 'unpaid');
$x = gated('c', $disk, $upload($inv, 'pertama.pdf') + ['pause_after' => $lockSql], $upload($inv, 'kedua.pdf'), 'blocked');
[$u1, $u2] = $x['responses'];
$s = $state($inv, $disk);
$check('C', 'Dua upload: request kedua menunggu lock, melihat bukti pertama dan menggantinya (aturan existing); satu file, tanpa yatim', $ok($u1, 'Konfirmasi pembayaran berhasil') && $ok($u2, 'Konfirmasi pembayaran berhasil')
    && $waitsOnInvoice($x['second']) && $s['status'] === 'pending_verification' && count($s['files_on_disk']) === 1 && $s['files_on_disk'] === [$s['payment_proof_path']], $x + ['state' => $s]);

// D — the 11A E5 order: tab A is in flight (bound while unpaid), tab B commits, Finance issues the receipt, tab A finishes last.
$disk = "$scratch/d";
$inv = $invoice('D', 'unpaid');
$x = gated('d', $disk, $upload($inv, 'tab-a.pdf') + ['pause_after' => '/from "inquiries" where "inquiries"\."id" in/'], $upload($inv, 'tab-b.pdf'), 'finished', [$receipt($inv)]);
[$a, $b, $f] = $x['responses'];
$s = $state($inv, $disk);
$check('D', 'Reproduksi E5: tab basi ditolak; Invoice tetap lunas, kuitansi tetap, bukti tab B (yang diverifikasi) tetap dirujuk, tanpa file dari tab A', $ok($b, 'Konfirmasi pembayaran berhasil')
    && $ok($f, 'Kuitansi berhasil diterbitkan') && $ok($a, '', 'Tagihan ini sudah lunas.') && $s['status'] === 'paid' && count($s['receipts']) === 1
    && $s['files_on_disk'] === [$s['payment_proof_path']] && $s['payment_proof_path'] === ($b['files_on_disk'][0] ?? null), $x + ['state' => $s]);

// E1 — injected failure on the invoice UPDATE after the new proof was written: 500 with the real SQLSTATE, no partial update, new file removed, old proof kept.
$disk = "$scratch/e1";
$old = $seedFile($disk, 'lama.pdf');
$inv = $invoice('E1', 'payment_failed', 0, ['payment_proof_path' => $old]);
$before = $state($inv, $disk);
DB::unprepared("CREATE FUNCTION cp11c_fail() RETURNS trigger AS \$\$ BEGIN RAISE EXCEPTION 'cp11c injected failure' USING ERRCODE = '23514'; END \$\$ LANGUAGE plpgsql;
    CREATE TRIGGER cp11c_fail BEFORE UPDATE ON invoices FOR EACH ROW WHEN (OLD.id = $inv) EXECUTE FUNCTION cp11c_fail();");
try {
    $u = finish(start($upload($inv, 'baru.pdf') + ['label' => 'e1', 'gate' => 0, 'disk_root' => $disk]));
} finally {
    DB::unprepared('DROP TRIGGER IF EXISTS cp11c_fail ON invoices;');
}
$s = $state($inv, $disk);
$check('E1', 'Kegagalan UPDATE Invoice setelah file baru ditulis: 500 (23514) terlihat, Invoice identik, file baru dihapus, bukti lama tetap', ($u['http'] ?? null) === 500
    && ($u['sqlstate'] ?? null) === '23514' && $s === $before, ['response' => $u, 'state' => $s]);

// E2 — injected failure on the receipt INSERT: 500, no receipt, invoice still pending with the same proof and amounts.
$disk = "$scratch/e2";
$proof = $seedFile($disk, 'menunggu.pdf');
$inv = $invoice('E2', 'pending_verification', 0, ['payment_proof_path' => $proof]);
$before = $state($inv, $disk);
DB::unprepared('CREATE TRIGGER cp11c_fail BEFORE INSERT ON receipts FOR EACH ROW EXECUTE FUNCTION cp11c_fail();');
try {
    $f = finish(start($receipt($inv) + ['label' => 'e2', 'gate' => 0, 'disk_root' => $disk]));
} finally {
    DB::unprepared('DROP TRIGGER IF EXISTS cp11c_fail ON receipts; DROP FUNCTION IF EXISTS cp11c_fail();');
}
$s = $state($inv, $disk);
$check('E2', 'Kegagalan INSERT kuitansi: 500 (23514) terlihat, tanpa kuitansi parsial, Invoice & bukti identik', ($f['http'] ?? null) === 500 && ($f['sqlstate'] ?? null) === '23514' && $s === $before,
    ['response' => $f, 'state' => $s]);

$flat = json_encode($report);
$triggers = (int) DB::selectOne("select count(*) n from pg_trigger where not tgisinternal and tgname = 'cp11c_fail'")->n;
$check('Z', 'Tanpa deadlock (40P01), tanpa Payment baru, trigger uji terhapus', ! str_contains($flat, '40P01') && DB::table('payments')->count() === 0 && $triggers === 0, ['triggers_left' => $triggers]);

echo json_encode(['database' => PMS_CONCURRENCY_DB, 'restrict_fks' => (int) $fks->r, 'passed' => count(array_filter(array_column($report, 'pass'))).'/'.count($report), 'scenarios' => $report],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
exit(count(array_filter(array_column($report, 'pass'))) === count($report) ? 0 : 1);
