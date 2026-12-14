<?php

namespace Tests\Feature;

use App\Models\Inquiry;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Locks the public RFQ submission contract used by the Landing RFQ dialog. */
class PublicInquiryTest extends TestCase
{
    use RefreshDatabase;

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'request_type' => 'Produksi Rekayasa',
            'name' => 'Customer Baru',
            'email' => 'customer.baru@example.test',
            'phone' => '08123456789',
            'password' => 'password-uji-123',
            'password_confirmation' => 'password-uji-123',
            'details' => [
                'nama_barang' => 'Bushing', 'jumlah' => '4', 'berat' => '2',
                'target_delivery' => '2026-12-28', 'terms_of_payment' => 'Transfer', 'keterangan' => 'Uji',
            ],
        ], $overrides);
    }

    public function test_creates_customer_inquiry_and_stores_attachment(): void
    {
        Storage::fake('public');
        // Phase 11: new uploads go to the private 'secure' disk; sharing the root keeps these lifecycle assertions
        // (no orphan, old file removed after commit) over both disks. Disk separation: SecureFileAccessTest.
        Storage::set('secure', Storage::disk('public'));

        $this->post(route('public-inquiry.store'), $this->payload([
            'attachment' => UploadedFile::fake()->create('gambar.pdf', 120, 'application/pdf'),
        ]))->assertRedirect();

        $user = User::where('email', 'customer.baru@example.test')->firstOrFail();
        $this->assertSame(User::ROLE_CUSTOMER, $user->role);
        $this->assertAuthenticatedAs($user);
        $inquiry = $user->inquiries()->firstOrFail();
        $this->assertSame('Produksi Rekayasa', $inquiry->request_type);
        $this->assertSame('pending', $inquiry->feasibility_status);
        Storage::disk('public')->assertExists($inquiry->attachment_path);
    }

    public function test_rejects_disallowed_attachment_type_without_writing(): void
    {
        Storage::fake('public');
        // Phase 11: new uploads go to the private 'secure' disk; sharing the root keeps these lifecycle assertions
        // (no orphan, old file removed after commit) over both disks. Disk separation: SecureFileAccessTest.
        Storage::set('secure', Storage::disk('public'));

        $this->post(route('public-inquiry.store'), $this->payload([
            'attachment' => UploadedFile::fake()->create('skrip.exe', 10, 'application/octet-stream'),
        ]))->assertSessionHasErrors('attachment');

        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseCount('inquiries', 0);
    }

    public function test_rejects_internal_staff_email_without_writing(): void
    {
        User::factory()->create(['email' => 'staf@polman.test', 'role' => User::ROLE_STAFF_DPB]);

        $this->post(route('public-inquiry.store'), $this->payload(['email' => 'staf@polman.test']))
            ->assertSessionHasErrors('email');

        $this->assertDatabaseCount('inquiries', 0);
        $this->assertGuest();
    }
}
