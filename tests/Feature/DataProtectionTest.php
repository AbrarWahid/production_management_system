<?php

namespace Tests\Feature;

use App\Http\Controllers\DpbInquiryController;
use App\Http\Controllers\ProfileController;
use App\Models\Inquiry;
use App\Models\Quotation;
use App\Models\User;
use App\Models\Vendor;
use App\Models\VendorQuotation;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 1 — R2 (inquiry deletion) and R4 (customer account deletion) must never
 * cascade away quotations, POs, job sheets, delivery orders, invoices or receipts.
 */
class DataProtectionTest extends TestCase
{
    use RefreshDatabase;

    private const TABLES = ['users', 'inquiries', 'vendor_quotations', 'quotations', 'purchase_orders', 'job_sheets', 'outbound_pos', 'delivery_orders', 'invoices', 'receipts'];

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(E2EBaselineSeeder::class);
    }

    /** @return array<string, int> */
    private function snapshot(): array
    {
        return collect(self::TABLES)->mapWithKeys(fn ($t) => [$t => DB::table($t)->count()])->all();
    }

    private function user(string $email): User
    {
        return User::where('email', $email)->firstOrFail();
    }

    private function inquiry(string $number): Inquiry
    {
        return Inquiry::where('document_number', $number)->firstOrFail();
    }

    private function newCustomer(string $email): User
    {
        return User::create([
            'name' => 'Customer Uji', 'email' => $email, 'password' => Hash::make('password'),
            'role' => User::ROLE_CUSTOMER, 'email_verified_at' => now(),
        ]);
    }

    // ── R2 ──────────────────────────────────────────────────────────────

    #[DataProvider('deletableInquiries')]
    public function test_inquiry_without_quotation_in_deletable_status_can_be_deleted(string $number): void
    {
        $inquiry = $this->inquiry($number);
        $before = $this->snapshot();

        $this->actingAs($this->user('staff.dpb@polman.com'))
            ->delete(route('dpb.inquiries.destroy', $inquiry))
            ->assertRedirect(route('dpb.inquiries.index'))
            ->assertSessionHas('status');

        $this->assertModelMissing($inquiry);
        $this->assertSame($before['inquiries'] - 1, DB::table('inquiries')->count());
        $this->assertSame(array_diff_key($before, ['inquiries' => 0]), array_diff_key($this->snapshot(), ['inquiries' => 0]));
    }

    public static function deletableInquiries(): array
    {
        return ['pending tanpa quotation' => ['RFQ26.0001'], 'rejected tanpa quotation' => ['RFQ26.0003']];
    }

    #[DataProvider('protectedInquiries')]
    public function test_protected_inquiry_is_rejected_without_changing_any_record(string $number): void
    {
        $inquiry = $this->inquiry($number);
        $before = $this->snapshot();

        $this->actingAs($this->user('staff.dpb@polman.com'))
            ->delete(route('dpb.inquiries.destroy', $inquiry))
            ->assertRedirect(route('dpb.inquiries.index'))
            ->assertSessionHas('error', DpbInquiryController::DELETE_BLOCKED_MESSAGE);

        $this->assertModelExists($inquiry);
        $this->assertSame($before, $this->snapshot());
    }

    public static function protectedInquiries(): array
    {
        return [
            'disetujui (inhouse) tanpa quotation' => ['RFQ26.0004'],
            'dengan quotation pending' => ['RFQ26.0005'],
            'dengan quotation ditolak' => ['RFQ26.0006'],
            'dengan PO (transaksi lanjutan)' => ['RFQ26.0007'],
            'job sheet berjalan' => ['RFQ26.0009'],
            'outhouse dengan PO vendor' => ['RFQ26.0012'],
            'invoice lunas + kuitansi' => ['RFQ26.0016'],
        ];
    }

    public function test_pending_inquiry_that_already_has_a_quotation_is_rejected(): void
    {
        $inquiry = $this->inquiry('RFQ26.0001');
        Quotation::create(['inquiry_id' => $inquiry->id, 'quotation_number' => 'Q-UJI-0001', 'products' => [], 'total_amount' => 0, 'status' => 'pending_customer_approval']);
        $before = $this->snapshot();

        $this->actingAs($this->user('staff.dpb@polman.com'))
            ->delete(route('dpb.inquiries.destroy', $inquiry))
            ->assertSessionHas('error', DpbInquiryController::DELETE_BLOCKED_MESSAGE);

        $this->assertSame($before, $this->snapshot());
    }

    public function test_rejected_inquiry_with_vendor_assignment_is_rejected(): void
    {
        $inquiry = $this->inquiry('RFQ26.0003');
        VendorQuotation::create(['inquiry_id' => $inquiry->id, 'vendor_id' => Vendor::firstOrFail()->id]);
        $before = $this->snapshot();

        $this->actingAs($this->user('staff.dpb@polman.com'))
            ->delete(route('dpb.inquiries.destroy', $inquiry))
            ->assertSessionHas('error', DpbInquiryController::DELETE_BLOCKED_MESSAGE);

        $this->assertSame($before, $this->snapshot());
    }

    #[DataProvider('unauthorisedRoles')]
    public function test_roles_without_permission_cannot_delete_inquiries(string $email): void
    {
        $inquiry = $this->inquiry('RFQ26.0001');
        $before = $this->snapshot();

        $this->actingAs($this->user($email))->delete(route('dpb.inquiries.destroy', $inquiry))->assertForbidden();

        $this->assertSame($before, $this->snapshot());
    }

    public static function unauthorisedRoles(): array
    {
        return ['ketua dpb' => ['ketua.dpb@polman.com'], 'customer pemilik' => ['customer@polman.com'], 'staff finance' => ['staff.finance@polman.com']];
    }

    // ── R4 ──────────────────────────────────────────────────────────────

    public function test_customer_without_transactions_can_delete_account_with_correct_password(): void
    {
        $customer = $this->newCustomer('tanpa.transaksi@polman.test');
        $before = $this->snapshot();

        $this->actingAs($customer)
            ->delete(route('profile.destroy'), ['password' => 'password'])
            ->assertSessionHasNoErrors()
            ->assertRedirect('/');

        $this->assertGuest();
        $this->assertModelMissing($customer);
        $this->assertSame(array_merge($before, ['users' => $before['users'] - 1]), $this->snapshot());
    }

    #[DataProvider('customersWithHistory')]
    public function test_customer_with_inquiries_or_transactions_cannot_delete_account(string $email): void
    {
        $customer = $this->user($email);
        $before = $this->snapshot();

        $this->actingAs($customer)
            ->delete(route('profile.destroy'), ['password' => 'password'])
            ->assertSessionHasErrors(['account' => ProfileController::DELETE_BLOCKED_MESSAGE]);

        $this->assertAuthenticatedAs($customer);
        $this->assertModelExists($customer);
        $this->assertSame($before, $this->snapshot());
    }

    public static function customersWithHistory(): array
    {
        return [
            'transaksi aktif + lunas (customer utama)' => ['customer@polman.com'],
            'transaksi selesai/lunas (customer kedua)' => [E2EBaselineSeeder::SECOND_CUSTOMER_EMAIL],
        ];
    }

    public function test_customer_with_only_a_pending_inquiry_cannot_delete_account(): void
    {
        $customer = $this->newCustomer('baru.mengajukan@polman.test');
        $customer->inquiries()->create(['request_type' => 'Konsultasi', 'description' => 'Uji', 'details' => [], 'feasibility_status' => 'pending']);
        $before = $this->snapshot();

        $this->actingAs($customer)
            ->delete(route('profile.destroy'), ['password' => 'password'])
            ->assertSessionHasErrors('account');

        $this->assertModelExists($customer);
        $this->assertSame($before, $this->snapshot());
    }

    public function test_wrong_password_is_rejected_before_any_deletion(): void
    {
        $customer = $this->newCustomer('salah.password@polman.test');
        $before = $this->snapshot();

        $this->actingAs($customer)
            ->delete(route('profile.destroy'), ['password' => 'bukan-password'])
            ->assertSessionHasErrors('password')
            ->assertSessionDoesntHaveErrors('account');

        $this->assertModelExists($customer);
        $this->assertSame($before, $this->snapshot());
    }

    public function test_direct_inertia_and_json_requests_are_equally_protected(): void
    {
        $customer = $this->user('customer@polman.com');
        $before = $this->snapshot();

        $this->actingAs($customer)
            ->withHeaders(['X-Inertia' => 'true', 'X-Requested-With' => 'XMLHttpRequest'])
            ->delete(route('profile.destroy'), ['password' => 'password'])
            ->assertSessionHasErrors('account');

        $json = $this->flushHeaders()->actingAs($customer)->deleteJson(route('profile.destroy'), ['password' => 'password']);
        $this->assertContains($json->status(), [302, 422], 'request JSON harus ditolak sebagai validasi');
        $this->assertAuthenticatedAs($customer);

        $this->assertSame($before, $this->snapshot());
    }

    public function test_staff_account_without_inquiries_keeps_existing_deletion_flow(): void
    {
        $staff = $this->user('staff.ppc@polman.com');

        $this->actingAs($staff)
            ->delete(route('profile.destroy'), ['password' => 'password'])
            ->assertRedirect('/');

        $this->assertGuest();
        $this->assertModelMissing($staff);
    }
}
