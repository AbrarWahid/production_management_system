<?php

namespace Tests\Feature;

use App\Models\Inquiry;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use PDOException;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 11E — RFQ numbers stay unique across customers: an insert that loses the number to a request
 * committed first is retried (bounded) with a fresh read; attachments of failed requests are removed. Format, sequence
 * and numbering after deletion are unchanged. Real cross-customer races: tests/Concurrency/pgsql/rfq-number-race.php.
 */
class RfqNumberAllocationTest extends TestCase
{
    use RefreshDatabase;

    private string $prefix;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        // Phase 11: new uploads go to the private 'secure' disk; sharing the root keeps these lifecycle assertions
        // (no orphan, old file removed after commit) over both disks. Disk separation: SecureFileAccessTest.
        Storage::set('secure', Storage::disk('public'));
        $this->prefix = 'RFQ'.date('y').'.';
        Storage::disk('public')->put('inquiries/historis.pdf', 'pdf');
        Inquiry::create(['customer_id' => $this->customer()->id, 'document_number' => 'RFQ25.0099', 'request_type' => 'Konsultasi', 'details' => [],
            'attachment_path' => 'inquiries/historis.pdf', 'feasibility_status' => 'pending']); // previous year, other namespace
    }

    private function customer(): User
    {
        return User::factory()->create(['role' => User::ROLE_CUSTOMER]);
    }

    private function submit(User $as, string $name = 'Poros', bool $file = true)
    {
        return $this->actingAs($as)->from(route('inquiries.create'))->post(route('inquiries.store'), ['request_type' => 'Produksi Rekayasa', 'details' => ['nama_barang' => $name]]
            + ($file ? ['attachment' => UploadedFile::fake()->create("$name.pdf", 20, 'application/pdf')] : []));
    }

    private function submitPublic(string $email, string $name = 'Bushing')
    {
        return $this->post(route('public-inquiry.store'), ['name' => 'Publik', 'email' => $email, 'password' => 'password-uji-123', 'request_type' => 'Produksi Rekayasa',
            'details' => ['nama_barang' => $name], 'attachment' => UploadedFile::fake()->create("$name.pdf", 20, 'application/pdf')]);
    }

    /** The unique violation the database raises when a concurrent request committed this RFQ number first. */
    private function numberTaken(): QueryException
    {
        $pdo = new PDOException('SQLSTATE[23000]: Integrity constraint violation: 19 UNIQUE constraint failed: inquiries.document_number');
        $pdo->errorInfo = ['23000', 19, 'UNIQUE constraint failed: inquiries.document_number'];

        return new QueryException('sqlite', 'insert into "inquiries"', [], $pdo);
    }

    /** Makes the first $times RFQ inserts lose their number; returns the attempt counter. */
    private function loseNumber(int $times): \ArrayObject
    {
        $attempts = new \ArrayObject;
        Inquiry::creating(function (Inquiry $inquiry) use ($attempts, $times) {
            $attempts[] = $inquiry->document_number; // allocated by the model's own hook, which runs first
            if (count($attempts) <= $times) {
                throw $this->numberTaken();
            }
        });

        return $attempts;
    }

    private function rfqs(): array
    {
        return Inquiry::where('document_number', 'like', $this->prefix.'%')->orderBy('id')->pluck('document_number')->all();
    }

    public function test_a_b_e_h_customers_get_sequential_numbers_in_the_unchanged_format_with_attachments(): void
    {
        $one = $this->customer();
        $this->submit($one, 'A')->assertRedirect(route('inquiries.index'))->assertSessionHas('status', 'Inquiry berhasil dibuat.');
        $this->submit($one, 'B')->assertSessionHas('status');
        $this->submit($this->customer(), 'C')->assertSessionHas('status'); // C: another customer, same namespace

        $this->assertSame([$this->prefix.'0001', $this->prefix.'0002', $this->prefix.'0003'], $this->rfqs());
        foreach ($this->rfqs() as $number) {
            $this->assertMatchesRegularExpression('/^RFQ\d{2}\.\d{4}$/', $number);
        }
        $this->assertSame(2, $one->inquiries()->count());
        $paths = Inquiry::whereNotNull('attachment_path')->pluck('attachment_path')->sort()->values()->all();
        $this->assertSame($paths, collect(Storage::disk('public')->allFiles())->sort()->values()->all());
        $this->assertCount(4, $paths);
    }

    public function test_c_a_number_lost_to_a_committed_competitor_is_retried_and_the_request_succeeds(): void
    {
        $attempts = $this->loseNumber(2);
        $customer = $this->customer();

        $this->submit($customer)->assertSessionHas('status', 'Inquiry berhasil dibuat.');
        $this->assertCount(3, $attempts);
        $this->assertSame([$this->prefix.'0001'], $this->rfqs()); // every attempt re-read the latest number
        $inquiry = $customer->inquiries()->sole();
        Storage::disk('public')->assertExists($inquiry->attachment_path);
        $this->assertCount(2, Storage::disk('public')->allFiles());
    }

    public function test_d_public_rfq_still_works_and_shares_the_namespace_and_the_retry(): void
    {
        $this->submit($this->customer())->assertSessionHas('status');
        $attempts = $this->loseNumber(1);

        $this->submitPublic('publik.11e@example.test')->assertRedirect(route('inquiries.index'));
        $user = User::where('email', 'publik.11e@example.test')->sole();
        $this->assertAuthenticatedAs($user);
        $this->assertCount(2, $attempts);
        $this->assertSame([$this->prefix.'0001', $this->prefix.'0002'], $this->rfqs());
        $this->assertSame([$this->prefix.'0002', 'pending'], [$user->inquiries()->sole()->document_number, $user->inquiries()->sole()->feasibility_status]);
        Storage::disk('public')->assertExists($user->inquiries()->sole()->attachment_path);
    }

    public function test_i_j_l_exhausted_retries_surface_the_error_and_remove_only_the_new_attachment(): void
    {
        $attempts = $this->loseNumber(PHP_INT_MAX);
        $this->withoutExceptionHandling();

        try {
            $this->submit($this->customer());
            $this->fail('Expected the RFQ number conflict to surface after the bounded retries');
        } catch (QueryException $e) {
            $this->assertStringContainsString('inquiries.document_number', $e->getMessage());
        }
        $this->assertCount(Inquiry::DOCUMENT_NUMBER_ATTEMPTS, $attempts);
        $this->assertSame([], $this->rfqs());
        $this->assertSame(['inquiries/historis.pdf'], Storage::disk('public')->allFiles());

        try {
            $this->submitPublic('publik.gagal@example.test');
            $this->fail('Expected the public RFQ conflict to surface');
        } catch (QueryException) {
        }
        $this->assertSame([], $this->rfqs());
        $this->assertSame(['inquiries/historis.pdf'], Storage::disk('public')->allFiles());
    }

    public function test_k_unrelated_database_errors_are_not_retried_surface_and_clean_the_attachment(): void
    {
        $attempts = new \ArrayObject;
        Inquiry::creating(function (Inquiry $inquiry) use ($attempts) {
            $attempts[] = 1;
            $inquiry->request_type = null; // real NOT NULL violation, not a number conflict
        });
        $this->withoutExceptionHandling();

        try {
            $this->submit($this->customer());
            $this->fail('Expected the NOT NULL constraint to reject the insert');
        } catch (QueryException $e) {
            $this->assertSame('23000', $e->errorInfo[0]);
            $this->assertStringContainsString('inquiries.request_type', $e->getMessage());
        }
        $this->assertCount(1, $attempts);
        $this->assertSame([], $this->rfqs());
        $this->assertSame(['inquiries/historis.pdf'], Storage::disk('public')->allFiles());
    }

    public function test_f_g_authorization_and_validation_are_unchanged(): void
    {
        $this->post(route('inquiries.store'), ['request_type' => 'Konsultasi'])->assertRedirect(route('login'));
        $this->actingAs(User::factory()->create(['role' => User::ROLE_STAFF_DPB]))->post(route('inquiries.store'), ['request_type' => 'Konsultasi'])->assertForbidden();
        $this->app['auth']->forgetGuards();

        $customer = $this->customer();
        $this->actingAs($customer)->post(route('inquiries.store'), ['details' => 'x', 'attachment' => UploadedFile::fake()->create('a.exe', 1, 'application/octet-stream')])
            ->assertSessionHasErrors(['request_type', 'details', 'attachment']);
        $this->app['auth']->forgetGuards();
        $this->post(route('public-inquiry.store'), ['email' => 'bukan-email', 'request_type' => ''])->assertSessionHasErrors(['name', 'email', 'password', 'request_type']);
        $this->assertSame([], $this->rfqs());
        $this->assertSame(['inquiries/historis.pdf'], Storage::disk('public')->allFiles());
    }

    public function test_m_numbering_after_deletion_is_unchanged(): void
    {
        $customer = $this->customer();
        foreach (['A', 'B', 'C'] as $n) {
            $this->submit($customer, $n, false);
        }
        // Deleting the latest RFQ frees its number for the next request (last-by-id + 1, as before 11E).
        DB::table('inquiries')->where('document_number', $this->prefix.'0003')->delete();
        $this->submit($customer, 'D', false);
        // Deleting an older one does not: the next number follows the latest row.
        DB::table('inquiries')->where('document_number', $this->prefix.'0002')->delete();
        $this->submit($customer, 'E', false);

        $this->assertSame([$this->prefix.'0001', $this->prefix.'0003', $this->prefix.'0004'], $this->rfqs());
    }
}
