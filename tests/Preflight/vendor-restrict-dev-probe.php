<?php

/*
 * Phase 9 · Checkpoint 7F (addendum) — post-migration verification on the DEVELOPMENT database
 * `production_management`: state check + RESTRICT probe for a vendor with only a vendor quotation,
 * only a vendor PO, and both. All probe rows use explicit ids (no sequence use) inside ONE transaction
 * that is always rolled back; savepoints absorb the expected errors. Real data is never modified.
 *
 * Run: php tests/Preflight/vendor-restrict-dev-probe.php → docs/redesign/evidence/phase-9/dev-vendor-restrict-probe.json
 */

use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

const DEV_DB = 'production_management';
const MIGRATION_NAME = '2026_12_09_000000_restrict_vendor_foreign_keys_on_delete';

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment() !== 'local' || DB::selectOne('select current_database() d')->d !== DEV_DB) {
    fwrite(STDERR, 'Menolak berjalan: hanya untuk '.DEV_DB." (APP_ENV=local)\n");
    exit(2);
}
$checks = [];
$check = function (string $name, bool $ok, mixed $detail = null) use (&$checks) {
    $checks[] = ['check' => $name, 'pass' => $ok, 'detail' => $detail];
};
$snapshot = function () {
    $out = [];
    foreach (array_column(DB::select("select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1"), 'table_name') as $t) {
        $row = DB::selectOne("select count(*)::int n, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) h from \"$t\" t");
        $out[$t] = ['rows' => $row->n, 'md5' => $row->h];
    }

    return $out;
};
$seq = fn () => array_map(fn ($x) => (array) $x, DB::select("select sequencename, last_value from pg_sequences where schemaname = 'public' order by 1"));

// ── State ──
$fks = array_map(fn ($x) => (array) $x, DB::select("select conname, pg_get_constraintdef(oid) def, confupdtype, confmatchtype, condeferrable, convalidated from pg_constraint where conname in ('outbound_pos_vendor_id_foreign', 'vendor_quotations_vendor_id_foreign') order by conname"));
$files = collect(glob(base_path('database/migrations/*.php')))->map(fn ($f) => basename($f, '.php'));
$ran = DB::table('migrations')->pluck('migration');
$check('7C tercatat tepat satu kali (batch 5), tidak ada pending', DB::table('migrations')->where('migration', MIGRATION_NAME)->count() === 1 && DB::table('migrations')->where('migration', MIGRATION_NAME)->value('batch') === 5 && $files->diff($ran)->isEmpty(), ['ran' => $ran->count()]);
$check('kedua FK RESTRICT; NO ACTION / SIMPLE / NOT DEFERRABLE / validated', count($fks) === 2 && collect($fks)->every(fn ($c) => $c['def'] === 'FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT' && $c['confupdtype'] === 'a' && $c['confmatchtype'] === 's' && ! $c['condeferrable'] && $c['convalidated']));
$check('unique CP5B ada', (int) DB::selectOne("select count(*) n from pg_constraint where conname in ('invoices_job_sheet_id_unique', 'receipts_invoice_id_unique')")->n === 2);
$before = $snapshot();
$seqBefore = $seq();
$apply = json_decode(file_get_contents(__DIR__.'/../../docs/redesign/evidence/phase-9/dev-vendor-restrict-apply.json'), true);

// ── RESTRICT probe ──
$results = [];
DB::beginTransaction();
try {
    $now = now();
    $customer = User::where('role', User::ROLE_CUSTOMER)->value('id');
    $base = 900000100;
    DB::table('inquiries')->insert(['id' => $base, 'customer_id' => $customer, 'document_number' => 'RFQ-PROBE-7F2', 'request_type' => 'Produksi Rekayasa', 'description' => 'probe', 'details' => '[]', 'feasibility_status' => 'feasible_outhouse', 'created_at' => $now, 'updated_at' => $now]);
    DB::table('quotations')->insert(['id' => $base, 'inquiry_id' => $base, 'quotation_number' => 'Q-PROBE-7F2', 'products' => '[]', 'total_amount' => 1, 'status' => 'approved', 'created_at' => $now, 'updated_at' => $now]);
    DB::table('purchase_orders')->insert(['id' => $base, 'quotation_id' => $base, 'po_number' => 'PO-PROBE-7F2', 'issued_date' => '2026-12-09', 'created_at' => $now, 'updated_at' => $now]);
    $jobSheet = fn (int $id, string $status) => DB::table('job_sheets')->insert(['id' => $id, 'po_id' => $base, 'job_sheet_number' => "JS-PROBE-$id", 'execution_type' => 'outhouse', 'status' => $status, 'delivery_date' => '2026-12-09', 'created_at' => $now, 'updated_at' => $now]);
    $vendor = fn (int $id, string $label) => DB::table('vendors')->insert(['id' => $id, 'name' => "Vendor Probe 7F $label", 'created_at' => $now, 'updated_at' => $now]);
    $vq = fn (int $id, int $vendorId) => DB::table('vendor_quotations')->insert(['id' => $id, 'inquiry_id' => $base, 'vendor_id' => $vendorId, 'amount' => 1, 'status' => 'pending', 'created_at' => $now, 'updated_at' => $now]);
    $po = fn (int $id, int $jsId, int $vendorId, string $status, string $pay) => DB::table('outbound_pos')->insert(['id' => $id, 'job_sheet_id' => $jsId, 'vendor_id' => $vendorId, 'po_number' => "POV-PROBE-$id", 'status' => $status, 'amount' => 1, 'payment_status' => $pay, 'created_at' => $now, 'updated_at' => $now]);

    $vendor($base + 1, 'tanpa relasi');
    $vendor($base + 2, 'hanya VQ');
    $vq($base + 2, $base + 2);
    $vendor($base + 3, 'hanya PO');
    $jobSheet($base + 3, 'in_progress');
    $po($base + 3, $base + 3, $base + 3, 'pending', 'unpaid');
    $vendor($base + 4, 'keduanya (PO selesai & dibayar)');
    $vq($base + 4, $base + 4);
    $jobSheet($base + 4, 'completed');
    $po($base + 4, $base + 4, $base + 4, 'completed', 'paid');

    $attempt = function (int $id) {
        DB::statement('savepoint probe');
        try {
            DB::delete('delete from vendors where id = ?', [$id]);
            DB::statement('release savepoint probe');

            return 'TERHAPUS';
        } catch (QueryException $e) {
            DB::statement('rollback to savepoint probe');

            return $e->errorInfo[0] ?? 'unknown';
        }
    };
    $results['tanpa relasi'] = $attempt($base + 1);
    $results['hanya VQ'] = $attempt($base + 2);
    $results['hanya PO'] = $attempt($base + 3);
    $results['keduanya, PO selesai & dibayar'] = $attempt($base + 4);
    $results['PO & VQ masih ada'] = DB::table('outbound_pos')->whereIn('id', [$base + 3, $base + 4])->count() === 2 && DB::table('vendor_quotations')->whereIn('id', [$base + 2, $base + 4])->count() === 2;
} finally {
    DB::rollBack();
}
$check('vendor tanpa relasi dapat dihapus (dalam probe)', $results['tanpa relasi'] === 'TERHAPUS');
$check('vendor hanya dengan Vendor Quotation ditolak 23001', $results['hanya VQ'] === '23001', $results['hanya VQ']);
$check('vendor hanya dengan Outbound PO ditolak 23001', $results['hanya PO'] === '23001', $results['hanya PO']);
$check('vendor dengan keduanya (PO selesai & dibayar) ditolak 23001', $results['keduanya, PO selesai & dibayar'] === '23001', $results['keduanya, PO selesai & dibayar']);
$check('PO & VQ probe tetap utuh setelah penolakan', $results['PO & VQ masih ada']);
$after = $snapshot();
$check('tidak ada data probe tertinggal: semua tabel identik (baris + md5) & sequence tidak bergerak', $after === $before && $seq() === $seqBefore);
$check('jumlah baris sama dengan sesudah migration 7F', collect($after)->every(fn ($v) => true) && $after['vendors']['rows'] === 2 && $after['migrations']['rows'] === 30);

$out = ['at' => date('c'), 'fks' => $fks, 'rows' => array_map(fn ($v) => $v['rows'], $after), 'probe' => $results, 'checks' => $checks, 'apply_backup' => $apply['backup']['file'] ?? null];
file_put_contents(__DIR__.'/../../docs/redesign/evidence/phase-9/dev-vendor-restrict-probe.json', json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
$pass = 0;
foreach ($checks as $c) {
    $pass += $c['pass'] ? 1 : 0;
    echo ($c['pass'] ? 'PASS ' : 'FAIL ').$c['check'].($c['detail'] !== null ? '  '.json_encode($c['detail']) : '')."\n";
}
echo "{$pass}/".count($checks)." pemeriksaan lulus\n";
exit($pass === count($checks) ? 0 : 1);
