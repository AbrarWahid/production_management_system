<?php

namespace Tests\Feature;

use App\Models\Inquiry;
use App\Models\Quotation;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia;
use PDOException;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 11F — DPB quotation numbers stay unique across Inquiries: an insert that loses its number to
 * a quotation committed first is retried (bounded) in a savepoint with a fresh read. Format, sequence, numbering after
 * deletion and the 10C one-quotation-per-Inquiry lock are unchanged. Real races: tests/Concurrency/pgsql/quotation-number-race.php.
 */
class QuotationNumberAllocationTest extends TestCase
{
    use RefreshDatabase;

    private string $prefix;
    private User $dpb;

    protected function setUp(): void
    {
        parent::setUp();
        $this->prefix = 'Q'.date('y').'.';
        $this->dpb = User::factory()->create(['role' => User::ROLE_STAFF_DPB]);
    }

    private function inquiry(): Inquiry
    {
        return Inquiry::create(['customer_id' => User::factory()->create(['role' => User::ROLE_CUSTOMER])->id, 'request_type' => 'Produksi Rekayasa',
            'description' => 'Uji 11F', 'details' => [], 'feasibility_status' => 'feasible_inhouse']);
    }

    private function generated(Inquiry $inquiry): string
    {
        $number = null;
        $this->actingAs($this->dpb)->get(route('dpb.quotations.create', $inquiry))->assertOk()
            ->assertInertia(function (AssertableInertia $page) use (&$number) {
                $number = $page->toArray()['props']['generatedQuotationNumber'];
            });

        return $number;
    }

    private function store(Inquiry $inquiry, ?string $number = null, ?array $products = null, ?User $as = null)
    {
        return $this->actingAs($as ?? $this->dpb)->from(route('dpb.quotations.create', $inquiry))->post(route('dpb.quotations.store', $inquiry), [
            'quotation_number' => $number ?? $this->generated($inquiry),
            'products' => $products ?? [['name' => 'Poros', 'quantity' => 3, 'material' => 'S45C', 'unit_price' => 3333.33, 'total_price' => 9999.99]],
            'notes' => 'Catatan', 'payment_terms' => 'DP 30%',
        ]);
    }

    private function numberTaken(string $constraint = 'quotations.quotation_number'): QueryException
    {
        $pdo = new PDOException("SQLSTATE[23000]: Integrity constraint violation: 19 UNIQUE constraint failed: $constraint");
        $pdo->errorInfo = ['23000', 19, "UNIQUE constraint failed: $constraint"];

        return new QueryException('sqlite', 'insert into "quotations"', [], $pdo);
    }

    /** Makes the first $times quotation inserts lose their number; returns the numbers each attempt chose. */
    private function loseNumber(int $times): \ArrayObject
    {
        $attempts = new \ArrayObject;
        Quotation::creating(function (Quotation $q) use ($attempts, $times) {
            $attempts[] = $q->quotation_number;
            if (count($attempts) <= $times) {
                throw $this->numberTaken();
            }
        });

        return $attempts;
    }

    private function numbers(): array
    {
        return Quotation::orderBy('id')->pluck('quotation_number')->all();
    }

    public function test_a_b_d_g_two_inquiries_get_distinct_numbers_in_the_unchanged_format_and_totals(): void
    {
        [$one, $two] = [$this->inquiry(), $this->inquiry()];
        $this->store($one)->assertRedirect(route('dpb.quotations.index'))->assertSessionHas('status', 'Quotation berhasil dikirim ke Customer.');
        $this->store($two, null, [['name' => 'Flange', 'quantity' => 10, 'material' => null, 'unit_price' => 1250.5, 'total_price' => 12505],
            ['name' => 'Baut', 'quantity' => 2, 'material' => null, 'unit_price' => 0.75, 'total_price' => 1.5]])->assertSessionHas('status');

        $this->assertSame([$this->prefix.'0001', $this->prefix.'0002'], $this->numbers());
        foreach ($this->numbers() as $n) {
            $this->assertMatchesRegularExpression('/^Q\d{2}\.\d{4}$/', $n);
        }
        $this->assertSame(['9999.99', '12506.50'], Quotation::orderBy('id')->get()->map(fn ($q) => (string) $q->total_amount)->all());
        $this->assertSame(['pending_customer_approval', 'pending_customer_approval'], Quotation::pluck('status')->all());
    }

    public function test_b_a_stale_pre_generated_number_takes_the_next_number_as_before(): void
    {
        [$one, $two] = [$this->inquiry(), $this->inquiry()];
        $stale = $this->generated($two); // both pages opened before either was saved
        $this->store($one);
        $this->store($two, $stale)->assertSessionHas('status');
        $this->assertSame([$this->prefix.'0001', $this->prefix.'0002'], $this->numbers());
    }

    public function test_j_o_a_number_lost_to_a_committed_competitor_is_retried_without_duplicate_effects(): void
    {
        $inquiry = $this->inquiry();
        $before = (array) DB::table('inquiries')->where('id', $inquiry->id)->first();
        $attempts = $this->loseNumber(2);

        $this->store($inquiry, $this->prefix.'0001')->assertSessionHas('status', 'Quotation berhasil dikirim ke Customer.');
        $this->assertCount(3, $attempts);
        $this->assertSame([$this->prefix.'0001'], $this->numbers()); // one quotation, no duplicates from the retries
        $this->assertSame($before, (array) DB::table('inquiries')->where('id', $inquiry->id)->first());
        $this->assertSame([0, 0], [DB::table('purchase_orders')->count(), DB::table('vendor_quotations')->count()]);
    }

    public function test_m_n_exhausted_retries_surface_the_error_without_a_partial_quotation(): void
    {
        $attempts = $this->loseNumber(PHP_INT_MAX);
        $this->withoutExceptionHandling();

        try {
            $this->store($this->inquiry(), $this->prefix.'0001');
            $this->fail('Expected the quotation number conflict to surface after the bounded retries');
        } catch (QueryException $e) {
            $this->assertStringContainsString('quotations.quotation_number', $e->getMessage());
        }
        $this->assertCount(5, $attempts);
        $this->assertSame([], $this->numbers());
    }

    public function test_k_another_unique_violation_is_not_retried_or_hidden(): void
    {
        $taken = $this->inquiry()->document_number;
        $inquiry = $this->inquiry();
        $attempts = new \ArrayObject;
        Quotation::creating(function () use ($attempts, $inquiry, $taken) {
            $attempts[] = 1;
            DB::table('inquiries')->where('id', $inquiry->id)->update(['document_number' => $taken]); // real unique violation elsewhere
        });
        $this->withoutExceptionHandling();

        try {
            $this->store($inquiry, $this->prefix.'0001');
            $this->fail('Expected the inquiries unique violation to surface');
        } catch (QueryException $e) {
            $this->assertStringContainsString('inquiries.document_number', $e->getMessage());
        }
        $this->assertCount(1, $attempts);
        $this->assertSame([], $this->numbers());
    }

    public function test_l_unrelated_database_errors_are_not_retried_and_surface(): void
    {
        $attempts = new \ArrayObject;
        Quotation::creating(function (Quotation $q) use ($attempts) {
            $attempts[] = 1;
            $q->status = null; // real NOT NULL violation
        });
        $this->withoutExceptionHandling();

        try {
            $this->store($this->inquiry(), $this->prefix.'0001');
            $this->fail('Expected the NOT NULL constraint to reject the insert');
        } catch (QueryException $e) {
            $this->assertSame('23000', $e->errorInfo[0]);
            $this->assertStringContainsString('quotations.status', $e->getMessage());
        }
        $this->assertCount(1, $attempts);
        $this->assertSame([], $this->numbers());
    }

    public function test_c_i_same_inquiry_stays_one_quotation_and_a_deleted_inquiry_is_controlled(): void
    {
        $inquiry = $this->inquiry();
        $this->store($inquiry)->assertSessionHas('status');
        $this->store($inquiry, $this->prefix.'0009')->assertRedirect(route('dpb.quotations.index'))->assertSessionHas('error', 'Quotation untuk Inquiry ini sudah dibuat.');
        $this->assertSame([$this->prefix.'0001'], $this->numbers());

        $gone = $this->inquiry();
        Inquiry::retrieved(function (Inquiry $bound) use ($gone) { // deleted right after route binding, before the 10C lock
            if ($bound->id === $gone->id) {
                DB::table('inquiries')->where('id', $gone->id)->delete();
            }
        });
        $this->store($gone, $this->prefix.'0005')->assertSessionHas('error', 'Inquiry sudah tidak tersedia.');
        $this->assertSame([$this->prefix.'0001'], $this->numbers());
    }

    public function test_e_numbering_after_deletion_is_unchanged(): void
    {
        foreach (range(1, 3) as $i) {
            $this->store($this->inquiry());
        }
        DB::table('quotations')->where('quotation_number', $this->prefix.'0003')->delete();
        $this->assertSame($this->prefix.'0003', $this->generated($this->inquiry())); // latest deleted → its number comes back
        DB::table('quotations')->where('quotation_number', $this->prefix.'0002')->delete();
        $this->assertSame($this->prefix.'0002', $this->generated($this->inquiry())); // last by id is now 0001 → 0002, as before
    }

    public function test_f_h_product_verification_validation_and_authorization_are_unchanged(): void
    {
        $inquiry = $this->inquiry();
        $this->store($inquiry, $this->prefix.'0001', [['name' => 'X', 'quantity' => 2, 'unit_price' => 750, 'total_price' => 1000]])
            ->assertSessionHasErrors(['products.0.total_price' => 'Total baris harus sama dengan Qty × Harga Satuan. Muat ulang halaman.']);
        $this->store($inquiry, '', null)->assertSessionHasErrors('quotation_number');
        $this->store($inquiry, $this->prefix.'0001', [])->assertSessionHasErrors('products');
        foreach ([User::ROLE_KETUA_DPB, User::ROLE_STAFF_FINANCE, User::ROLE_CUSTOMER] as $role) {
            $this->store($inquiry, $this->prefix.'0001', null, User::factory()->create(['role' => $role]))->assertForbidden();
        }
        $this->assertSame([], $this->numbers());
    }
}
