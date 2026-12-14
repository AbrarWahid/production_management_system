<?php

namespace Tests\Feature;

use App\Models\Inquiry;
use App\Models\Quotation;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 12C — customer Inquiry edit decides on the locked row (still only while feasibility is
 * pending, the existing rule), stores the new attachment only after that check, removes only that new file on failure,
 * and deletes the replaced attachment only after the commit. Real races: tests/Concurrency/pgsql/inquiry-edit-race.php.
 */
class InquiryEditIntegrityTest extends TestCase
{
    use RefreshDatabase;

    private User $customer;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        // Phase 11: new uploads go to the private 'secure' disk; sharing the root keeps these lifecycle assertions
        // (no orphan, old file removed after commit) over both disks. Disk separation: SecureFileAccessTest.
        Storage::set('secure', Storage::disk('public'));
        $this->customer = User::factory()->create(['role' => User::ROLE_CUSTOMER]);
        Storage::disk('public')->put('inquiries/historis-lain.pdf', 'pdf'); // another customer's file, must survive everything
    }

    private function inquiry(string $feasibility = 'pending', ?User $owner = null): Inquiry
    {
        Storage::disk('public')->put($path = 'inquiries/lama-'.uniqid().'.pdf', 'pdf');

        return Inquiry::create(['customer_id' => ($owner ?? $this->customer)->id, 'request_type' => 'Produksi Rekayasa', 'description' => 'Poros lama',
            'details' => ['nama_barang' => 'Poros lama'], 'attachment_path' => $path, 'feasibility_status' => $feasibility]);
    }

    private function edit(Inquiry $inquiry, array $data = [], ?User $as = null, bool $file = true)
    {
        return $this->actingAs($as ?? $this->customer)->from(route('inquiries.edit', $inquiry))->patch(route('inquiries.update', $inquiry), $data + [
            'request_type' => 'Konsultasi', 'details' => ['pemesan' => 'Baru']] + ($file ? ['attachment' => UploadedFile::fake()->create('baru.pdf', 20, 'application/pdf')] : []));
    }

    /** Inquiry row + every stored file: what a refused or failed edit must leave untouched. */
    private function snapshot(Inquiry $inquiry): array
    {
        return [(array) DB::table('inquiries')->where('id', $inquiry->id)->first(), Storage::disk('public')->allFiles()];
    }

    private function others(): array
    {
        return ['inquiries/historis-lain.pdf'];
    }

    public function test_a_c_valid_edit_with_a_new_attachment_replaces_it_after_commit(): void
    {
        $inquiry = $this->inquiry();
        $old = $inquiry->attachment_path;

        $this->edit($inquiry)->assertRedirect(route('inquiries.index'))->assertSessionHas('status', 'Inquiry berhasil diperbarui.');
        $after = $inquiry->fresh();
        $this->assertSame(['Konsultasi', 'Baru', ['pemesan' => 'Baru'], 'pending'], [$after->request_type, $after->description, $after->details, $after->feasibility_status]);
        $this->assertNotSame($old, $after->attachment_path);
        $this->assertEqualsCanonicalizing([...$this->others(), $after->attachment_path], Storage::disk('public')->allFiles());
    }

    public function test_b_g_edit_without_a_new_attachment_keeps_the_existing_one(): void
    {
        $inquiry = $this->inquiry();
        $old = $inquiry->attachment_path;

        $this->edit($inquiry, [], null, false)->assertSessionHas('status', 'Inquiry berhasil diperbarui.');
        $this->assertSame(['Konsultasi', $old], [$inquiry->fresh()->request_type, $inquiry->fresh()->attachment_path]);
        $this->assertEqualsCanonicalizing([...$this->others(), $old], Storage::disk('public')->allFiles());
    }

    public function test_d_e_f_n_failed_update_keeps_the_old_attachment_removes_the_new_one_and_surfaces_the_error(): void
    {
        $inquiry = $this->inquiry();
        $before = $this->snapshot($inquiry);
        Inquiry::updating(function (Inquiry $i) {
            $i->customer_id = null; // real NOT NULL violation after the new file was written
        });
        $this->withoutExceptionHandling();

        try {
            $this->edit($inquiry);
            $this->fail('Expected the NOT NULL constraint to reject the update');
        } catch (QueryException $e) {
            $this->assertSame('23000', $e->errorInfo[0]);
        }
        $this->assertSame($before, $this->snapshot($inquiry));
        Storage::disk('public')->assertExists($inquiry->attachment_path);
    }

    public function test_h_deleted_inquiry_is_a_controlled_response(): void
    {
        $inquiry = $this->inquiry();
        Inquiry::retrieved(function (Inquiry $bound) use ($inquiry) { // removed by DPB (R2) right after route binding
            if ($bound->id === $inquiry->id) {
                DB::table('inquiries')->where('id', $inquiry->id)->delete();
            }
        });

        $this->edit($inquiry)->assertRedirect(route('inquiries.index'))->assertSessionHas('error', 'Inquiry sudah tidak tersedia.');
        $this->assertEqualsCanonicalizing([...$this->others(), $inquiry->attachment_path], Storage::disk('public')->allFiles()); // no new file
    }

    public function test_i_j_authorization_and_validation_are_unchanged(): void
    {
        $inquiry = $this->inquiry();
        $before = $this->snapshot($inquiry);
        $this->edit($inquiry, [], User::factory()->create(['role' => User::ROLE_CUSTOMER]))->assertForbidden();
        $this->edit($inquiry, [], User::factory()->create(['role' => User::ROLE_STAFF_DPB]))->assertForbidden();
        $this->edit($inquiry, ['request_type' => '', 'attachment' => UploadedFile::fake()->create('x.exe', 1, 'application/octet-stream')])
            ->assertSessionHasErrors(['request_type', 'attachment']);
        $this->assertSame($before, $this->snapshot($inquiry));
    }

    public function test_k_l_m_o_decision_taken_after_binding_or_before_and_after_quotation_refuses_the_edit(): void
    {
        $refused = 'Inquiry yang sudah diproses tidak dapat diubah.';

        // K: DPB decides between route binding and the locked re-read (stale edit form).
        $racing = $this->inquiry();
        $before = $this->snapshot($racing);
        Inquiry::retrieved(function (Inquiry $bound) use ($racing) {
            if ($bound->id === $racing->id && $bound->feasibility_status === 'pending') {
                DB::table('inquiries')->where('id', $racing->id)->update(['feasibility_status' => 'feasible_inhouse']);
            }
        });
        $this->edit($racing)->assertSessionHas('error', $refused);
        $expected = $before;
        $expected[0]['feasibility_status'] = 'feasible_inhouse';
        $this->assertSame($expected, $this->snapshot($racing));

        // L: decided before the request; M: with a quotation.
        foreach (['feasible_outhouse', 'rejected'] as $f) {
            $decided = $this->inquiry($f);
            $before = $this->snapshot($decided);
            $this->edit($decided)->assertSessionHas('error', $refused);
            $this->assertSame($before, $this->snapshot($decided));
        }
        $quoted = $this->inquiry('feasible_inhouse');
        Quotation::create(['inquiry_id' => $quoted->id, 'quotation_number' => 'Q-12C-1', 'products' => [], 'total_amount' => 1, 'status' => 'pending_customer_approval']);
        $before = $this->snapshot($quoted);
        $this->edit($quoted)->assertSessionHas('error', $refused);
        $this->assertSame($before, $this->snapshot($quoted));
        Storage::disk('public')->assertExists('inquiries/historis-lain.pdf'); // O
    }

    public function test_second_edit_replaces_the_first_attachment_without_orphans(): void
    {
        $inquiry = $this->inquiry();
        $this->edit($inquiry)->assertSessionHas('status');
        $first = $inquiry->fresh()->attachment_path;
        $this->edit($inquiry, ['details' => ['pemesan' => 'Kedua']])->assertSessionHas('status');
        $second = $inquiry->fresh()->attachment_path;

        $this->assertNotSame($first, $second);
        $this->assertEqualsCanonicalizing([...$this->others(), $second], Storage::disk('public')->allFiles());
    }
}
