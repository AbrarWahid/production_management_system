<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 7C — the vendor RESTRICT migration is PostgreSQL-only. On SQLite (PHPUnit/E2E)
 * it is a documented no-op: recorded as run, SQLite foreign keys keep their CASCADE definition.
 * PostgreSQL behaviour: tests/Concurrency/pgsql/vendor-restrict-migration.php.
 */
class VendorRestrictMigrationSqliteTest extends TestCase
{
    use RefreshDatabase;

    public function test_migration_is_recorded_and_leaves_sqlite_foreign_keys_unchanged(): void
    {
        $this->assertSame('sqlite', DB::getDriverName());
        $this->assertTrue(DB::table('migrations')->where('migration', '2026_12_09_000000_restrict_vendor_foreign_keys_on_delete')->exists());

        foreach (['outbound_pos', 'vendor_quotations'] as $table) {
            $fk = collect(DB::select("PRAGMA foreign_key_list('{$table}')"))->firstWhere('table', 'vendors');
            $this->assertSame('CASCADE', $fk->on_delete, "{$table}.vendor_id tetap CASCADE di SQLite");
        }
    }
}
