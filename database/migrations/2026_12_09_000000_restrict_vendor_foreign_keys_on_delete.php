<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Phase 9 · Checkpoint 7C (approved for the isolated PostgreSQL test database only): a vendor that still
 * has vendor POs or vendor quotations can no longer be deleted (ON DELETE CASCADE → RESTRICT, SQLSTATE
 * 23001). Constraint names, columns, ON UPDATE NO ACTION, MATCH SIMPLE and NOT DEFERRABLE are kept.
 * Evidence: docs/redesign/phase-9-checkpoint-7b-vendor-restrict-migration-design.md.
 *
 * Atomic: PostgreSQL runs a migration inside one transaction ($withinTransaction); a failure on the
 * second table undoes the first. Each table's current definition is checked right before its ALTER.
 *
 * Drivers: PostgreSQL only. SQLite (PHPUnit/E2E) is a documented no-op — the migration is recorded but
 * the SQLite tables keep the CASCADE definition from their create migrations. Any other driver fails.
 * Not to be run on the development or production database without further approval.
 */
return new class extends Migration
{
    private const CONSTRAINTS = [
        'outbound_pos' => 'outbound_pos_vendor_id_foreign',
        'vendor_quotations' => 'vendor_quotations_vendor_id_foreign',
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
            throw new RuntimeException("Migration FK vendor hanya untuk PostgreSQL (driver: {$driver}).");
        }
        if (DB::transactionLevel() === 0) {
            throw new RuntimeException('Migration FK vendor harus berjalan di dalam transaksi.');
        }

        DB::statement("SET LOCAL lock_timeout = '5s'");

        foreach (self::CONSTRAINTS as $table => $name) {
            $expected = "FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE {$from}";
            $actual = DB::selectOne(
                'select pg_get_constraintdef(oid) as def, condeferrable, convalidated from pg_constraint where conname = ? and conrelid = ?::regclass',
                [$name, $table]
            );
            if (! $actual || $actual->def !== $expected || $actual->condeferrable || ! $actual->convalidated) {
                throw new RuntimeException("Constraint {$table}.{$name} tidak sesuai kondisi yang diharapkan ({$expected}); migration dibatalkan tanpa perubahan.");
            }

            DB::statement("ALTER TABLE {$table} DROP CONSTRAINT {$name}, ADD CONSTRAINT {$name} FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE {$to}");
        }
    }
};
