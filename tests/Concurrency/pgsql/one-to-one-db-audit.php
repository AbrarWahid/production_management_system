<?php

/*
 * Phase 9 · Checkpoint 12I (AUDIT ONLY) — does the database itself stop a second child for the same parent?
 * Direct SQL on an EMPTY isolated `production_management_test` (11 FKs RESTRICT): for each one-to-one relation it
 * inserts a second child for one parent (each attempt in its own savepoint), and checks that FK RESTRICT still blocks
 * deleting a parent that has a child. Rows are truncated at the end. Application-level guards are covered by the
 * existing race harnesses (10B, 10C, 10D, 8C, run.php vendor PO).
 *
 * Run: php tests/Concurrency/pgsql/one-to-one-db-audit.php > evidence.json
 */

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

require __DIR__.'/bootstrap.php';

$tables = ['receipts', 'invoices', 'delivery_orders', 'outbound_pos', 'job_sheets', 'purchase_orders', 'quotations', 'vendor_quotations', 'inquiries', 'vendors', 'users'];
$fks = DB::selectOne("select count(*) n, count(*) filter (where confdeltype = 'r' and convalidated) r from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace");
if ((int) $fks->n !== 11 || (int) $fks->r !== 11 || array_sum(array_map(fn ($t) => DB::table($t)->count(), $tables)) !== 0) {
    fwrite(STDERR, "Required: empty isolated database with 11 validated RESTRICT FKs.\n");
    exit(2);
}
register_shutdown_function(fn () => DB::statement('TRUNCATE '.implode(', ', $tables).' RESTART IDENTITY CASCADE'));

$row = fn (string $t, array $v) => DB::table($t)->insertGetId($v + ['created_at' => now(), 'updated_at' => now()]);
$u = $row('users', ['name' => 'c', 'email' => 'c.12i@example.test', 'password' => 'x', 'role' => 'customer']);
$v = $row('vendors', ['name' => 'V']);
$i = $row('inquiries', ['customer_id' => $u, 'document_number' => 'RFQ-12I', 'request_type' => 'Produksi Rekayasa', 'description' => 'x', 'details' => '[]', 'feasibility_status' => 'feasible_outhouse']);
$q = $row('quotations', ['inquiry_id' => $i, 'quotation_number' => 'Q-12I-1', 'products' => '[]', 'total_amount' => 1, 'status' => 'approved']);
$po = $row('purchase_orders', ['quotation_id' => $q, 'po_number' => 'PO-12I-1', 'issued_date' => '2026-12-13']);
$js = $row('job_sheets', ['po_id' => $po, 'job_sheet_number' => 'JS-12I-1', 'execution_type' => 'outhouse', 'status' => 'completed', 'delivery_date' => '2026-12-13']);
$row('delivery_orders', ['job_sheet_id' => $js, 'do_number' => 'DO-12I-1', 'delivery_date' => '2026-12-13', 'status' => 'delivered']);
$row('outbound_pos', ['job_sheet_id' => $js, 'vendor_id' => $v, 'po_number' => 'VPO-12I-1', 'amount' => 1, 'status' => 'completed']);
$inv = $row('invoices', ['job_sheet_id' => $js, 'invoice_number' => 'Inv-12I-1', 'amount' => 1, 'status' => 'paid']);
$row('receipts', ['invoice_id' => $inv, 'received_from' => 'x', 'amount_text' => 'x', 'payment_for' => 'x', 'amount' => 1]);

$attempt = function (callable $sql): array {
    DB::beginTransaction();
    try {
        $sql();
        DB::rollBack();

        return ['accepted' => true];
    } catch (QueryException $e) {
        DB::rollBack();

        return ['accepted' => false, 'sqlstate' => $e->errorInfo[0] ?? null, 'constraint' => preg_match('/constraint "([^"]+)"/', $e->getMessage(), $m) ? $m[1] : null];
    }
};
$second = [
    'R1 inquiry -> second quotation' => fn () => $row('quotations', ['inquiry_id' => $i, 'quotation_number' => 'Q-12I-2', 'products' => '[]', 'total_amount' => 1, 'status' => 'pending_customer_approval']),
    'R2 quotation -> second customer PO' => fn () => $row('purchase_orders', ['quotation_id' => $q, 'po_number' => 'PO-12I-2', 'issued_date' => '2026-12-13']),
    'R3 purchase order -> second job sheet' => fn () => $row('job_sheets', ['po_id' => $po, 'job_sheet_number' => 'JS-12I-2', 'execution_type' => 'outhouse', 'status' => 'pending', 'delivery_date' => '2026-12-13']),
    'R4 job sheet -> second delivery order' => fn () => $row('delivery_orders', ['job_sheet_id' => $js, 'do_number' => 'DO-12I-2', 'delivery_date' => '2026-12-13', 'status' => 'delivered']),
    'R5 job sheet -> second vendor PO' => fn () => $row('outbound_pos', ['job_sheet_id' => $js, 'vendor_id' => $v, 'po_number' => 'VPO-12I-2', 'amount' => 1, 'status' => 'pending']),
    'R6 job sheet -> second invoice (control, 5B)' => fn () => $row('invoices', ['job_sheet_id' => $js, 'invoice_number' => 'Inv-12I-2', 'amount' => 1, 'status' => 'unpaid']),
    'R7 invoice -> second receipt (control, 5B)' => fn () => $row('receipts', ['invoice_id' => $inv, 'received_from' => 'x', 'amount_text' => 'x', 'payment_for' => 'x', 'amount' => 1]),
];
$delete = [
    'inquiry with quotation' => fn () => DB::table('inquiries')->where('id', $i)->delete(),
    'quotation with PO' => fn () => DB::table('quotations')->where('id', $q)->delete(),
    'purchase order with job sheet' => fn () => DB::table('purchase_orders')->where('id', $po)->delete(),
    'job sheet with DO / vendor PO / invoice' => fn () => DB::table('job_sheets')->where('id', $js)->delete(),
];
echo json_encode(['database' => PMS_CONCURRENCY_DB, 'second_child' => array_map($attempt, $second), 'parent_delete' => array_map($attempt, $delete)], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES).PHP_EOL;
