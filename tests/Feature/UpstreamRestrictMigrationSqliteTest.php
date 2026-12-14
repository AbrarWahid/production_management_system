<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 9B — the upstream RESTRICT migration is PostgreSQL-only. On SQLite (PHPUnit/E2E)
 * it is a documented no-op: recorded as run, SQLite foreign keys keep CASCADE.
 * PostgreSQL behaviour: tests/Concurrency/pgsql/upstream-restrict-migration.php.
 */
class UpstreamRestrictMigrationSqliteTest extends TestCase
{
    use RefreshDatabase;

    public function test_migration_is_recorded_and_leaves_sqlite_foreign_keys_unchanged(): void
    {
        $this->assertSame('sqlite', DB::getDriverName());
        $this->assertTrue(DB::table('migrations')->where('migration', '2026_12_11_000000_restrict_upstream_foreign_keys_on_delete')->exists());

        foreach (['job_sheets' => 'purchase_orders', 'purchase_orders' => 'quotations', 'quotations' => 'inquiries', 'vendor_quotations' => 'inquiries', 'inquiries' => 'users'] as $table => $parent) {
            $fk = collect(DB::select("PRAGMA foreign_key_list('{$table}')"))->firstWhere('table', $parent);
            $this->assertSame('CASCADE', $fk->on_delete, "{$table} → {$parent} tetap CASCADE di SQLite");
        }
    }
}
