<?php

namespace Tests\Feature;

use App\Models\Inquiry;
use App\Models\User;
use App\Models\Vendor;
use App\Models\VendorQuotation;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DpbInquiryFeasibilityRaceTest extends TestCase
{
    use RefreshDatabase;

    private Inquiry $inquiry;
    private User $staff;

    protected function setUp(): void
    {
        parent::setUp();
        $this->staff = User::factory()->create(['role' => User::ROLE_STAFF_DPB]);
        $this->inquiry = Inquiry::create([
            'customer_id' => User::factory()->create(['role' => User::ROLE_CUSTOMER])->id,
            'request_type' => 'Produksi Rekayasa', 'description' => 'Test', 'details' => [],
            'feasibility_status' => 'pending',
        ]);
    }

    private function payload(array $changes = []): array
    {
        return $changes + [
            'feasibility_status' => 'feasible_outhouse', 'vendor_id' => 'Bengkel A',
            'sifat_pesanan' => 'Biasa', 'jenis_pesanan' => 'Baru', 'dasar_pesanan' => 'Sketsa',
        ];
    }

    private function submit(array $changes = [])
    {
        return $this->actingAs($this->staff)->patch(route('dpb.inquiries.feasibility', $this->inquiry), $this->payload($changes));
    }

    public function test_repeat_uses_existing_vendor_quote_without_resetting_it_and_other_vendors_are_allowed(): void
    {
        $vendor = Vendor::create(['name' => 'Bengkel A']);
        $this->submit()->assertRedirect(route('dpb.inquiries.index'))
            ->assertSessionHas('status', 'Status kelayakan Inquiry berhasil diperbarui.');
        $this->assertDatabaseHas('inquiries', ['id' => $this->inquiry->id, 'feasibility_status' => 'feasible_outhouse', 'dasar_pesanan' => 'Sketsa']);
        $quote = VendorQuotation::sole();
        $this->assertDatabaseHas('vendor_quotations', ['id' => $quote->id, 'inquiry_id' => $this->inquiry->id, 'vendor_id' => $vendor->id, 'status' => 'pending', 'amount' => 0]);
        $quote->update(['amount' => 1250, 'document_path' => 'quote.pdf']);

        $this->submit()->assertSessionHas('status');
        $this->submit(['vendor_id' => 'Bengkel B'])->assertSessionHas('status');
        $this->assertDatabaseCount('vendors', 2);
        $this->assertDatabaseCount('vendor_quotations', 2);
        $this->assertDatabaseHas('vendor_quotations', ['id' => $quote->id, 'amount' => 1250, 'document_path' => 'quote.pdf']);
        $this->assertDatabaseHas('vendor_quotations', ['inquiry_id' => $this->inquiry->id, 'vendor_id' => Vendor::whereName('Bengkel B')->sole()->id]);
    }

    public function test_no_source_status_guard_and_no_removal_of_previous_vendor_quotes(): void
    {
        $this->submit()->assertSessionHas('status');
        foreach (['rejected', 'feasible_inhouse'] as $status) {
            $this->submit(['feasibility_status' => $status, 'vendor_id' => 'Ignored'])->assertSessionHas('status');
            $this->assertSame($status, $this->inquiry->fresh()->feasibility_status);
            $this->assertDatabaseCount('vendor_quotations', 1);
            $this->assertDatabaseMissing('vendors', ['name' => 'Ignored']);
        }
    }

    public function test_deletion_before_binding_remains_a_404(): void
    {
        $this->inquiry->delete();
        $this->submit()->assertNotFound();
        $this->assertDatabaseCount('vendors', 0);
        $this->assertDatabaseCount('vendor_quotations', 0);
    }

    public function test_deletion_after_binding_returns_the_missing_inquiry_redirect(): void
    {
        // The binding receives the row; the subsequent locked lookup cannot see it.
        Inquiry::retrieved(fn (Inquiry $bound) => DB::table('inquiries')->where('id', $bound->id)->delete());
        $this->submit()->assertRedirect(route('dpb.inquiries.index'))
            ->assertSessionHas('error', 'Inquiry sudah tidak tersedia.')->assertSessionMissing('status');
        $this->assertDatabaseCount('inquiries', 0);
        $this->assertDatabaseCount('vendors', 0);
        $this->assertDatabaseCount('vendor_quotations', 0);
    }

    public function test_validation_uses_current_request_type_not_the_special_type_at_binding(): void
    {
        $this->inquiry->update(['request_type' => 'Pelatihan']);
        Inquiry::retrieved(fn (Inquiry $bound) => DB::table('inquiries')->where('id', $bound->id)->update(['request_type' => 'Produksi Rekayasa']));
        $this->submit(['jenis_pesanan' => null, 'dasar_pesanan' => null])
            ->assertSessionHasErrors(['jenis_pesanan', 'dasar_pesanan']);
        $this->assertSame('pending', $this->inquiry->fresh()->feasibility_status);
        $this->assertDatabaseCount('vendor_quotations', 0);
    }

    public function test_special_types_do_not_require_or_store_production_only_fields(): void
    {
        foreach (['Pelatihan', 'Konsultasi'] as $type) {
            $this->inquiry->update(['request_type' => $type, 'jenis_pesanan' => 'Lama']);
            $this->submit(['feasibility_status' => 'feasible_inhouse', 'dasar_pesanan' => null])->assertSessionHas('status');
            $this->assertDatabaseHas('inquiries', ['id' => $this->inquiry->id, 'feasibility_status' => 'feasible_inhouse', 'jenis_pesanan' => null]);
        }
        $this->assertDatabaseCount('vendors', 0);
        $this->assertDatabaseCount('vendor_quotations', 0);
    }

    public function test_invalid_target_and_conditional_fields_do_not_write(): void
    {
        $this->submit(['feasibility_status' => 'pending', 'sifat_pesanan' => null])
            ->assertSessionHasErrors(['feasibility_status', 'sifat_pesanan']);
        $this->submit(['vendor_id' => null, 'dasar_pesanan' => 'Gambar kerja'])
            ->assertSessionHasErrors(['vendor_id', 'status_gambar_kerja', 'no_gambar']);
        $this->submit(['dasar_pesanan' => 'Contoh barang jadi'])->assertSessionHasErrors('contoh_benda_jadi');
        $this->assertSame('pending', $this->inquiry->fresh()->feasibility_status);
        $this->assertDatabaseCount('vendors', 0);
        $this->assertDatabaseCount('vendor_quotations', 0);
    }

    public function test_guest_and_non_dpb_staff_cannot_change_feasibility(): void
    {
        $url = route('dpb.inquiries.feasibility', $this->inquiry);
        $this->patch($url, $this->payload())->assertRedirect(route('login'));
        foreach ([User::ROLE_KETUA_DPB, User::ROLE_CUSTOMER, User::ROLE_STAFF_PPC, User::ROLE_STAFF_LOGISTIK, User::ROLE_STAFF_FINANCE] as $role) {
            $this->actingAs(User::factory()->create(['role' => $role]))->patch($url, $this->payload())->assertForbidden();
        }
        $this->assertSame('pending', $this->inquiry->fresh()->feasibility_status);
        $this->assertDatabaseCount('vendors', 0);
        $this->assertDatabaseCount('vendor_quotations', 0);
    }

    public function test_failed_quote_insert_propagates_the_db_error_and_rolls_back_the_inquiry_and_new_vendor(): void
    {
        $before = $this->inquiry->fresh()->getRawOriginal();
        VendorQuotation::creating(function (VendorQuotation $quote) {
            $this->assertSame('feasible_outhouse', $this->inquiry->fresh()->feasibility_status);
            $this->assertDatabaseHas('vendors', ['id' => $quote->vendor_id, 'name' => 'Bengkel A']);
            $quote->vendor_id = null; // Force a real NOT NULL failure on the last insert.
        });
        $this->withoutExceptionHandling();
        try {
            $this->submit();
            $this->fail('Expected the vendor_quotations insert to fail');
        } catch (QueryException $e) {
            $this->assertSame('23000', $e->errorInfo[0]);
            $this->assertStringContainsString('vendor_quotations.vendor_id', $e->getMessage());
        }
        $this->assertSame($before, $this->inquiry->fresh()->getRawOriginal());
        $this->assertDatabaseCount('vendors', 0);
        $this->assertDatabaseCount('vendor_quotations', 0);
    }
}
