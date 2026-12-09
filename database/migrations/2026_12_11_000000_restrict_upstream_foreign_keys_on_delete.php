<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Phase 9 · Checkpoint 9B (approved for the isolated PostgreSQL test database only): the upstream chain
 * users → inquiries → quotations / vendor_quotations → purchase_orders → job_sheets can no longer be
 * deleted while children exist (ON DELETE CASCADE → RESTRICT, SQLSTATE 23001). Vendor quotations are
 * procurement history (business decision CP9B). Constraint names, columns, referenced tables, ON UPDATE
 * NO ACTION, MATCH SIMPLE and NOT DEFERRABLE are kept; no index or data change.
 * Evidence: docs/redesign/phase-9-checkpoint-9a-upstream-referential-integrity-audit.md.
 *
 * Atomic: PostgreSQL runs a migration inside one transaction ($withinTransaction); a failure on any table
 * undoes the others. Each definition is checked right before its ALTER.
 *
 * Drivers: PostgreSQL only. SQLite (PHPUnit/E2E) is a documented no-op — the migration is recorded but the
 * SQLite tables keep the CASCADE definition from their create migrations. Any other driver fails.
 * Not to be run on the development or production database without further approval.
 */
return new class extends Migration
{
    /** table => [constraint, column, referenced table], deepest child first. */
    private const CONSTRAINTS = [
        'job_sheets' => ['job_sheets_po_id_foreign', 'po_id', 'purchase_orders'],
        'purchase_orders' => ['purchase_orders_quotation_id_foreign', 'quotation_id', 'quotations'],
        'quotations' => ['quotations_inquiry_id_foreign', 'inquiry_id', 'inquiries'],
        'vendor_quotations' => ['vendor_quotations_inquiry_id_foreign', 'inquiry_id', 'inquiries'],
        'inquiries' => ['inquiries_customer_id_foreign', 'customer_id', 'users'],
    ];

    public function up(): void
    {
        $this->switchOnDelete('CASCADE', 'RESTRICT');
    }

    public function down(): void
    {
        $this->switchOnDelete('RESTRICT', 'CASCADE');
    }

    private function switchOnDelete(string $from, string $to): void
    {
        $driver = DB::getDriverName();
        if ($driver === 'sqlite') {
            return;
        }
        if ($driver !== 'pgsql') {
            throw new RuntimeException("Migration FK hulu hanya untuk PostgreSQL (driver: {$driver}).");
        }
        if (DB::transactionLevel() === 0) {
            throw new RuntimeException('Migration FK hulu harus berjalan di dalam transaksi.');
        }

        DB::statement("SET LOCAL lock_timeout = '5s'");

        foreach (self::CONSTRAINTS as $table => [$name, $column, $parent]) {
            $expected = "FOREIGN KEY ({$column}) REFERENCES {$parent}(id) ON DELETE {$from}";
            $actual = DB::selectOne(
                'select pg_get_constraintdef(oid) as def, condeferrable, convalidated from pg_constraint where conname = ? and conrelid = ?::regclass',
                [$name, $table]
            );
            if (! $actual || $actual->def !== $expected || $actual->condeferrable || ! $actual->convalidated) {
                throw new RuntimeException("Constraint {$table}.{$name} tidak sesuai kondisi yang diharapkan ({$expected}); migration dibatalkan tanpa perubahan.");
            }

            DB::statement("ALTER TABLE {$table} DROP CONSTRAINT {$name}, ADD CONSTRAINT {$name} FOREIGN KEY ({$column}) REFERENCES {$parent}(id) ON DELETE {$to}");
        }
    }
};
