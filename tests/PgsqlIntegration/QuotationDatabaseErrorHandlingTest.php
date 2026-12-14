<?php

namespace Tests\PgsqlIntegration;

use App\Models\Inquiry;
use App\Models\Quotation;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 6E.3 (TEST-ONLY) — quotation database error handling on the isolated PostgreSQL
 * database `production_management_test`. Outside the default suites; run explicitly:
 *   ./vendor/bin/phpunit tests/PgsqlIntegration
 * Controlled database errors come from TEMPORARY triggers created in setUp and dropped in tearDown.
 */
class QuotationDatabaseErrorHandlingTest extends TestCase
{
    private const DB_NAME = 'production_management_test';
    private const OVERFLOW_MESSAGE = 'Total quotation melebihi batas yang dapat disimpan.';

    private User $staff;
    private Inquiry $inquiry;

    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'pgsql', 'database.connections.pgsql.database' => self::DB_NAME]);
        DB::purge('pgsql');
        if (DB::selectOne('select current_database() as d')->d !== self::DB_NAME) {
            $this->fail('Menolak berjalan di luar '.self::DB_NAME);
        }

        require_once base_path('tests/Concurrency/pgsql/fixtures.php');
        fixture(false);
        $this->staff = User::create(['name' => 'Staff DPB Uji', 'email' => 'dpb.6e3@polman.test', 'password' => bcrypt('x'), 'role' => User::ROLE_STAFF_DPB]);
        $this->inquiry = Inquiry::create(['customer_id' => User::where('role', User::ROLE_CUSTOMER)->value('id'), 'document_number' => 'RFQ-6E3-1',
            'request_type' => 'Produksi Rekayasa', 'description' => 'Uji', 'details' => [], 'feasibility_status' => 'feasible_inhouse']);

        // Temporary, test-only triggers (dropped in tearDown): one raises a non-22003 error, one raises
        // 22003 from a source other than quotations.total_amount.
        DB::unprepared(<<<'SQL'
            CREATE OR REPLACE FUNCTION cp6e3_probe() RETURNS trigger AS $$
            BEGIN
              IF NEW.quotation_number = 'Q-TRIG-CHECK' THEN RAISE EXCEPTION 'cp6e3 check violation' USING ERRCODE = '23514'; END IF;
              IF NEW.quotation_number = 'Q-TRIG-22003' THEN PERFORM cast(123456789012345.67 as numeric(15,2)); END IF;
              RETURN NEW;
            END $$ LANGUAGE plpgsql;
            CREATE TRIGGER cp6e3_probe BEFORE INSERT OR UPDATE ON quotations FOR EACH ROW EXECUTE FUNCTION cp6e3_probe();
        SQL);
    }

    protected function tearDown(): void
    {
        DB::unprepared('DROP TRIGGER IF EXISTS cp6e3_probe ON quotations; DROP FUNCTION IF EXISTS cp6e3_probe();');
        fixture(false);
        parent::tearDown();
    }

    private function payload(string $number, string $amount): array
    {
        return ['quotation_number' => $number, 'products' => [['name' => 'Uji', 'quantity' => 1, 'material' => null, 'unit_price' => (float) $amount, 'total_price' => (float) $amount]]];
    }

    private function pendingQuotation(): Quotation
    {
        $inquiry = Inquiry::create(['customer_id' => $this->inquiry->customer_id, 'document_number' => 'RFQ-6E3-2', 'request_type' => 'Produksi Rekayasa',
            'description' => 'Uji', 'details' => [], 'feasibility_status' => 'feasible_inhouse']);

        return Quotation::create(['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-6E3-EXIST', 'products' => $this->payload('x', '10.00')['products'],
            'total_amount' => 10, 'status' => 'pending_customer_approval']);
    }

    /** Proof that the request reached PostgreSQL: the SQLSTATE can only come from the database. */
    private function sqlstateOf(callable $request): ?string
    {
        $this->withoutExceptionHandling();
        try {
            $request();
        } catch (\Illuminate\Database\QueryException $e) {
            return $e->errorInfo[0] ?? null;
        } catch (\Illuminate\Validation\ValidationException) {
            return 'validation';
        } finally {
            $this->withExceptionHandling();
        }

        return null;
    }

    public function test_the_errors_really_come_from_postgresql(): void
    {
        $quotation = $this->pendingQuotation();
        $this->actingAs($this->staff);

        $this->assertSame('23514', $this->sqlstateOf(fn () => $this->post(route('dpb.quotations.store', $this->inquiry), $this->payload('Q-TRIG-CHECK', '10.00'))));
        $this->assertSame('23514', $this->sqlstateOf(fn () => $this->patch(route('dpb.quotations.update', $quotation), $this->payload('Q-TRIG-CHECK', '25.00'))));
        $this->assertSame('22003', $this->sqlstateOf(fn () => $this->post(route('dpb.quotations.store', $this->inquiry), $this->payload('Q-TRIG-22003', '10.00'))));
        $this->assertSame('22003', $this->sqlstateOf(fn () => $this->patch(route('dpb.quotations.update', $quotation), $this->payload('Q-TRIG-22003', '25.00'))));
        // A real total_amount overflow is caught after PostgreSQL raised 22003 and becomes a validation error.
        $this->assertSame('validation', $this->sqlstateOf(fn () => $this->post(route('dpb.quotations.store', $this->inquiry), $this->payload('Q-6E3-OFP', '10000000000000.00'))));
    }

    // ── Non-22003 errors are rethrown ──

    public function test_store_check_violation_is_rethrown_not_translated(): void
    {
        $before = DB::table('quotations')->count();

        $response = $this->actingAs($this->staff)->post(route('dpb.quotations.store', $this->inquiry), $this->payload('Q-TRIG-CHECK', '10.00'));

        $response->assertStatus(500);
        $response->assertSessionDoesntHaveErrors('products');
        $this->assertSame($before, DB::table('quotations')->count(), 'rollback: tidak ada data parsial');
    }

    public function test_update_check_violation_is_rethrown_and_record_unchanged(): void
    {
        $quotation = $this->pendingQuotation();
        $snapshot = DB::table('quotations')->where('id', $quotation->id)->first();

        $response = $this->actingAs($this->staff)->patch(route('dpb.quotations.update', $quotation), $this->payload('Q-TRIG-CHECK', '25.00'));

        $response->assertStatus(500);
        $response->assertSessionDoesntHaveErrors('products');
        $this->assertEquals($snapshot, DB::table('quotations')->where('id', $quotation->id)->first());
    }

    // ── 22003 from another source is not mistaken for a total_amount overflow ──

    public function test_store_22003_from_another_source_is_rethrown(): void
    {
        $before = DB::table('quotations')->count();

        $response = $this->actingAs($this->staff)->post(route('dpb.quotations.store', $this->inquiry), $this->payload('Q-TRIG-22003', '10.00'));

        $response->assertStatus(500);
        $response->assertSessionDoesntHaveErrors('products');
        $this->assertSame($before, DB::table('quotations')->count());
    }

    public function test_update_22003_from_another_source_is_rethrown_and_record_unchanged(): void
    {
        $quotation = $this->pendingQuotation();
        $snapshot = DB::table('quotations')->where('id', $quotation->id)->first();

        $this->actingAs($this->staff)->patch(route('dpb.quotations.update', $quotation), $this->payload('Q-TRIG-22003', '25.00'))
            ->assertStatus(500)->assertSessionDoesntHaveErrors('products');

        $this->assertEquals($snapshot, DB::table('quotations')->where('id', $quotation->id)->first());
    }

    // ── total_amount overflow (22003) ──

    public static function overflowing(): array
    {
        return ['membulat ke 10^13' => ['9999999999999.996'], 'Rp10.000.000.000.000,00' => ['10000000000000.00'], 'di atas kolom' => ['12345678901234.56']];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('overflowing')]
    public function test_store_overflow_redirects_back_with_the_editor_error_and_writes_nothing(string $amount): void
    {
        $before = DB::table('quotations')->count();

        $this->actingAs($this->staff)->from('/dpb/quotations/create')->post(route('dpb.quotations.store', $this->inquiry), $this->payload('Q-6E3-OF', $amount))
            ->assertStatus(302)->assertRedirect('/dpb/quotations/create')->assertSessionHasErrors(['products' => self::OVERFLOW_MESSAGE]);

        $this->assertSame($before, DB::table('quotations')->count());
    }

    /**
     * Characterisation (not changed in CP6E.3): like the rest of this app, validation failures are returned
     * as a redirect with session errors even for JSON clients — not a 422 JSON body.
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('overflowing')]
    public function test_store_overflow_for_json_clients_currently_redirects_with_the_error(string $amount): void
    {
        $before = DB::table('quotations')->count();

        $this->actingAs($this->staff)->postJson(route('dpb.quotations.store', $this->inquiry), $this->payload('Q-6E3-OFJ', $amount))
            ->assertStatus(302)->assertSessionHasErrors(['products' => self::OVERFLOW_MESSAGE]);

        $this->assertSame($before, DB::table('quotations')->count());
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('overflowing')]
    public function test_update_overflow_keeps_the_record_identical(string $amount): void
    {
        $quotation = $this->pendingQuotation();
        $snapshot = DB::table('quotations')->where('id', $quotation->id)->first();

        $this->actingAs($this->staff)->from('/dpb/quotations/'.$quotation->id.'/edit')->patch(route('dpb.quotations.update', $quotation), $this->payload('Q-6E3-EXIST', $amount))
            ->assertStatus(302)->assertSessionHasErrors(['products' => self::OVERFLOW_MESSAGE]);

        $this->assertEquals($snapshot, DB::table('quotations')->where('id', $quotation->id)->first());
    }

    public function test_inertia_request_gets_a_redirect_with_the_error_in_the_session(): void
    {
        $this->actingAs($this->staff)->withHeaders(['X-Inertia' => 'true', 'X-Requested-With' => 'XMLHttpRequest'])->from('/dpb/quotations/create')
            ->post(route('dpb.quotations.store', $this->inquiry), $this->payload('Q-6E3-OFI', '10000000000000.00'))
            ->assertStatus(302)->assertSessionHasErrors(['products' => self::OVERFLOW_MESSAGE]);
    }

    public function test_maximum_that_fits_is_stored_exactly(): void
    {
        $this->actingAs($this->staff)->post(route('dpb.quotations.store', $this->inquiry), $this->payload('Q-6E3-MAX', '9999999999999.99'))
            ->assertStatus(302)->assertSessionHasNoErrors();

        $this->assertSame('9999999999999.99', (string) DB::table('quotations')->where('quotation_number', 'Q-6E3-MAX')->value('total_amount'));

        $quotation = $this->pendingQuotation();
        $this->actingAs($this->staff)->patch(route('dpb.quotations.update', $quotation), $this->payload('Q-6E3-EXIST', '9999999999999.99'))->assertSessionHasNoErrors();
        $this->assertSame('9999999999999.99', (string) DB::table('quotations')->where('id', $quotation->id)->value('total_amount'));
    }
}
