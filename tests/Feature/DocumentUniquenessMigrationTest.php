<?php

namespace Tests\Feature;

use App\Models\Invoice;
use App\Models\Receipt;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/** Checkpoint 2D migration: unique invoices.job_sheet_id and receipts.invoice_id (isolated SQLite only). */
class DocumentUniquenessMigrationTest extends TestCase
{
    use RefreshDatabase;

    private function migration(): object
    {
        return require database_path('migrations/2026_12_07_000000_add_unique_document_links_to_invoices_and_receipts.php');
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(E2EBaselineSeeder::class);
    }

    private function cloneRow(string $table, int $id, array $changes): void
    {
        $row = (array) DB::table($table)->find($id);
        unset($row['id']);
        DB::table($table)->insert(array_merge($row, $changes));
    }

    public function test_database_rejects_a_second_invoice_for_the_same_job_sheet(): void
    {
        $invoice = Invoice::firstOrFail();

        $this->expectException(QueryException::class);
        $this->cloneRow('invoices', $invoice->id, ['invoice_number' => 'Inv-DUP-0001']);
    }

    public function test_database_rejects_a_second_receipt_for_the_same_invoice(): void
    {
        $receipt = Receipt::firstOrFail();

        $this->expectException(QueryException::class);
        $this->cloneRow('receipts', $receipt->id, []);
    }

    public function test_rollback_drops_only_the_two_indexes_and_reapply_restores_them(): void
    {
        $counts = fn () => [DB::table('invoices')->count(), DB::table('receipts')->count()];
        $before = $counts();

        $this->migration()->down();
        $this->assertNotContains('invoices_job_sheet_id_unique', array_column(Schema::getIndexes('invoices'), 'name'));
        $this->assertNotContains('receipts_invoice_id_unique', array_column(Schema::getIndexes('receipts'), 'name'));

        $this->migration()->up();
        $this->assertContains('invoices_job_sheet_id_unique', array_column(Schema::getIndexes('invoices'), 'name'));
        $this->assertContains('receipts_invoice_id_unique', array_column(Schema::getIndexes('receipts'), 'name'));
        $this->assertSame($before, $counts(), 'migrasi tidak mengubah data');
    }

    public function test_migration_aborts_on_existing_duplicates_without_touching_data(): void
    {
        $this->migration()->down();
        $receipt = Receipt::firstOrFail();
        $this->cloneRow('receipts', $receipt->id, []);
        $before = DB::table('receipts')->orderBy('id')->get()->toArray();

        try {
            $this->migration()->up();
            $this->fail('Migrasi seharusnya berhenti karena duplikat.');
        } catch (\RuntimeException $e) {
            $this->assertStringContainsString('Duplikat receipts.invoice_id', $e->getMessage());
        }

        $this->assertEquals($before, DB::table('receipts')->orderBy('id')->get()->toArray());
    }
}
