<?php

/*
 * Phase 9 · Checkpoint 12C — customer Inquiry edit (PATCH /inquiries/{id}) against DPB feasibility, an existing
 * quotation, a second edit, and an injected database failure, through real HTTP requests in separate processes /
 * connections (residual-audit-worker.php). Requires an EMPTY isolated `production_management_test` whose 11 FKs are
 * RESTRICT. The first request pauses on an advisory gate after a chosen query; waits are blocker edges in
 * pg_stat_activity / pg_blocking_pids, never elapsed time. Uploads go to a throwaway directory; temporary triggers are
 * dropped in `finally`; rows are truncated at the end.
 *
 * Run: php tests/Concurrency/pgsql/inquiry-edit-race.php <empty-scratch-dir> > evidence.json
 */

use App\Models\User;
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
    DB::unprepared('DROP TRIGGER IF EXISTS cp12c_fail ON inquiries; DROP FUNCTION IF EXISTS cp12c_fail();');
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
    $r = json_decode(trim($p->getOutput()), true) ?? ['raw' => trim($p->getOutput().$p->getErrorOutput())];

    return array_intersect_key($r, array_flip(['http', 'location', 'status', 'error', 'errors', 'sqlstate', 'constraint', 'raw']));
}

/** First request pauses after `pause_after`; the second waits on it ('blocked') or completes ('finished'). */
function gated(string $tag, string $disk, array $first, array $second, string $mode): array
{
    $gate = random_int(1, 2147483647);
    $leader = (int) DB::selectOne('select pg_backend_pid() pid, pg_advisory_lock(?) l', [$gate])->pid;
    try {
        $w1 = start($first + ['label' => "$tag-1", 'gate' => $gate, 'disk_root' => $disk]);
        $paused = until(fn () => $w1->isRunning() ? edge("$tag-1", $leader) : 'exited', "$tag-1 paused");
        if ($paused === 'exited') {
            return ['first_paused' => null, 'note' => "$tag-1 finished without executing the pause query", 'second' => null,
                'responses' => [finish($w1), finish(start($second + ['label' => "$tag-2", 'gate' => 0, 'disk_root' => $disk]))]];
        }
        $w2 = start($second + ['label' => "$tag-2", 'gate' => 0, 'disk_root' => $disk]);
        $secondEdge = match ($mode) {
            'blocked' => until(fn () => edge("$tag-2", (int) $paused->pid), "$tag-2 blocked by $tag-1"),
            'finished' => until(fn () => ! $w2->isRunning() && edge("$tag-1", $leader) ? 'finished while the first request was still paused' : null, "$tag-2 finished"),
            // records either outcome (the pre-12C edit holds no lock, so its second request does not wait)
            'either' => until(fn () => edge("$tag-2", (int) $paused->pid) ?? (! $w2->isRunning() ? 'finished without waiting for the first request' : null), "$tag-2 blocked or finished"),
        };
    } finally {
        DB::selectOne('select pg_advisory_unlock(?)', [$gate]);
    }

    return ['first_paused' => $paused, 'second' => $secondEdge, 'responses' => [finish($w1), finish($w2)]];
}

$pdf = "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";
$customer = User::create(['name' => 'Customer 12C', 'email' => 'c.12c@example.test', 'password' => bcrypt('x'), 'role' => User::ROLE_CUSTOMER])->id;
$dpb = User::create(['name' => 'DPB 12C', 'email' => 'dpb.12c@example.test', 'password' => bcrypt('x'), 'role' => User::ROLE_STAFF_DPB])->id;
$n = 0;
$seeded = []; // inquiry id => its original attachment path (ids need not match $n when the sequence was used before)
/** Pending Inquiry owned by the customer with an existing attachment in $disk. */
$inquiry = function (string $disk, string $feasibility = 'pending') use ($customer, $pdf, &$n, &$seeded) {
    $n++;
    @mkdir("$disk/inquiries", 0700, true);
    file_put_contents("$disk/inquiries/lama-$n.pdf", $pdf);

    $id = DB::table('inquiries')->insertGetId(['customer_id' => $customer, 'document_number' => "RFQ-12C-$n", 'request_type' => 'Produksi Rekayasa', 'description' => 'Poros lama',
        'details' => json_encode(['nama_barang' => 'Poros lama']), 'attachment_path' => "inquiries/lama-$n.pdf", 'feasibility_status' => $feasibility, 'created_at' => now(), 'updated_at' => now()]);
    $seeded[$id] = "inquiries/lama-$n.pdf";

    return $id;
};
$edit = fn (int $i, string $name, string $file) => ['user' => $customer, 'method' => 'PATCH', 'uri' => "/inquiries/$i", 'referer' => "/inquiries/$i/edit",
    'data' => ['request_type' => 'Konsultasi', 'details' => ['pemesan' => $name]], 'files' => ['attachment' => ['name' => "$file.pdf", 'mime' => 'application/pdf', 'content' => $pdf]]];
$feasibility = fn (int $i) => ['user' => $dpb, 'method' => 'PATCH', 'uri' => "/dpb/inquiries/$i/feasibility", 'referer' => "/dpb/inquiries/$i",
    'data' => ['feasibility_status' => 'feasible_inhouse', 'sifat_pesanan' => 'Pekerjaan Normal', 'jenis_pesanan' => 'Pesanan baru', 'dasar_pesanan' => 'Lainnya']];
$state = function (int $i, string $disk) {
    $r = DB::table('inquiries')->where('id', $i)->first(['request_type', 'description', 'feasibility_status', 'attachment_path']);
    $files = array_map(fn ($p) => 'inquiries/'.basename($p), glob("$disk/inquiries/*") ?: []);
    sort($files);

    return (array) $r + ['files_on_disk' => $files, 'attachment_exists' => $r && $r->attachment_path && in_array($r->attachment_path, $files, true)];
};
$lockSql = '/^select \* from "inquiries" where "inquiries"\."id" = \? limit 1 for update$/';
$bindSql = '/^select \* from "inquiries" where "id" = \? limit 1$/';
$updated = fn (array $r) => ($r['http'] ?? null) === 302 && ($r['status'] ?? null) === 'Inquiry berhasil diperbarui.';
$refused = fn (array $r) => ($r['http'] ?? null) === 302 && ($r['error'] ?? null) === 'Inquiry yang sudah diproses tidak dapat diubah.' && ($r['status'] ?? null) === null;
$decided = fn (array $r) => ($r['http'] ?? null) === 302 && ($r['status'] ?? null) === 'Status kelayakan Inquiry berhasil diperbarui.';
$untouched = function (array $s, int $i) use (&$seeded) {
    return $s['request_type'] === 'Produksi Rekayasa' && $s['attachment_path'] === $seeded[$i] && $s['files_on_disk'] === [$seeded[$i]];
};
$report = [];
$check = function (string $id, string $claim, bool $pass, array $evidence) use (&$report) {
    $report[$id] = ['claim' => $claim, 'pass' => $pass] + $evidence;
};

// A — injected failure on the Inquiry UPDATE after the new attachment was stored.
$disk = "$scratch/a";
$i = $inquiry($disk);
DB::unprepared("CREATE FUNCTION cp12c_fail() RETURNS trigger AS \$\$ BEGIN RAISE EXCEPTION 'cp12c injected failure' USING ERRCODE = '23514'; END \$\$ LANGUAGE plpgsql;
    CREATE TRIGGER cp12c_fail BEFORE UPDATE ON inquiries FOR EACH ROW WHEN (OLD.id = $i) EXECUTE FUNCTION cp12c_fail();");
try {
    $r = finish(start($edit($i, 'Gagal', 'baru') + ['label' => 'a', 'gate' => 0, 'disk_root' => $disk]));
} finally {
    DB::unprepared('DROP TRIGGER IF EXISTS cp12c_fail ON inquiries;');
}
$s = $state($i, $disk);
$check('A', 'Kegagalan UPDATE setelah lampiran baru disimpan: 500 dengan SQLSTATE asli; Inquiry & lampiran lama utuh; lampiran baru dihapus',
    ($r['http'] ?? null) === 500 && ($r['sqlstate'] ?? null) === '23514' && $untouched($s, $i) && $s['attachment_exists'], ['response' => $r, 'state' => $s]);

// B1 — customer edit holds the Inquiry lock first; DPB feasibility waits, then decides on the edited content.
$disk = "$scratch/b1";
$i = $inquiry($disk);
$x = gated('b1', $disk, $edit($i, 'Edit dulu', 'b1') + ['pause_after' => $lockSql], $feasibility($i), 'blocked');
$s = $state($i, $disk);
$check('B1', 'Customer dulu: DPB menunggu lock Inquiry, lalu memutuskan atas isi yang sudah diedit; lampiran lama dihapus setelah commit',
    $updated($x['responses'][0]) && $decided($x['responses'][1]) && $s['request_type'] === 'Konsultasi' && $s['feasibility_status'] === 'feasible_inhouse'
    && $s['attachment_exists'] && count($s['files_on_disk']) === 1, $x + ['state' => $s]);

// B2 — DPB holds the Inquiry lock first; the customer edit waits, reads the decision, and is refused.
$disk = "$scratch/b2";
$i = $inquiry($disk);
$x = gated('b2', $disk, $feasibility($i) + ['pause_after' => $lockSql], $edit($i, 'Edit basi', 'b2'), 'blocked');
$s = $state($i, $disk);
$check('B2', 'DPB dulu: edit customer menunggu, membaca keputusan, ditolak; isi & lampiran yang dinilai DPB tidak tertimpa',
    $decided($x['responses'][0]) && $refused($x['responses'][1]) && $s['feasibility_status'] === 'feasible_inhouse' && $untouched($s, $i), $x + ['state' => $s]);

// B3 — stale edit form: the edit is bound while pending, DPB decides meanwhile, the edit continues.
$disk = "$scratch/b3";
$i = $inquiry($disk);
$x = gated('b3', $disk, $edit($i, 'Form basi', 'b3') + ['pause_after' => $bindSql], $feasibility($i), 'finished');
$s = $state($i, $disk);
$check('B3', 'Form edit basi (terikat saat pending, DPB memutuskan di antaranya): edit ditolak; isi & lampiran tetap',
    $refused($x['responses'][0]) && $decided($x['responses'][1]) && $untouched($s, $i), $x + ['state' => $s]);

// C — Inquiry with a quotation (feasibility decided, 11H): the edit stays refused.
$disk = "$scratch/c";
$i = $inquiry($disk, 'feasible_inhouse');
DB::table('quotations')->insert(['inquiry_id' => $i, 'quotation_number' => 'Q-12C-1', 'products' => '[]', 'total_amount' => 1, 'status' => 'pending_customer_approval', 'created_at' => now(), 'updated_at' => now()]);
$r = finish(start($edit($i, 'Setelah Quotation', 'c') + ['label' => 'c', 'gate' => 0, 'disk_root' => $disk]));
$s = $state($i, $disk);
$check('C', 'Setelah Quotation: edit ditolak (aturan existing: hanya saat pending); tanpa file baru', $refused($r) && $untouched($s, $i), ['response' => $r, 'state' => $s]);

// E — two edits on the same Inquiry: the second waits, sees the first attachment, replaces it; no orphan, nothing referenced lost.
$disk = "$scratch/e";
$i = $inquiry($disk);
$x = gated('e', $disk, $edit($i, 'Pertama', 'pertama') + ['pause_after' => '/^update "inquiries"/'], $edit($i, 'Kedua', 'kedua'), 'either');
$s = $state($i, $disk);
$check('E', 'Dua edit: edit kedua menunggu, melihat lampiran edit pertama dan menggantinya; tepat satu file (yang dirujuk), lampiran lama dihapus setelah commit',
    is_object($x['second']) && $updated($x['responses'][0]) && $updated($x['responses'][1]) && $s['attachment_exists'] && $s['files_on_disk'] === [$s['attachment_path']], $x + ['state' => $s]);

DB::unprepared('DROP FUNCTION IF EXISTS cp12c_fail();');
$flat = json_encode($report);
$triggers = (int) DB::selectOne("select count(*) n from pg_trigger where not tgisinternal and tgname = 'cp12c_fail'")->n;
$check('Z', 'Tanpa deadlock (40P01), trigger uji terhapus', ! str_contains($flat, '40P01') && $triggers === 0, ['triggers_left' => $triggers]);

echo json_encode(['database' => PMS_CONCURRENCY_DB, 'restrict_fks' => (int) $fks->r, 'passed' => count(array_filter(array_column($report, 'pass'))).'/'.count($report), 'scenarios' => $report],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
exit(count(array_filter(array_column($report, 'pass'))) === count($report) ? 0 : 1);
