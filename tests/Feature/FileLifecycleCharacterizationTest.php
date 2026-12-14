<?php

namespace Tests\Feature;

use App\Models\Inquiry;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 12K (audit, characterisation only) — records CURRENT file behaviour the 12K audit relies on;
 * it does not assert a desired policy. Inquiry deletion (DPB, R2) keeps the attachment on disk (an orphan by design
 * until a retention decision); the public RFQ removes the file it stored when the database write fails.
 */
class FileLifecycleCharacterizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_inquiry_deletion_keeps_its_attachment_on_disk(): void
    {
        Storage::fake('public');
        // Phase 11: new uploads go to the private 'secure' disk; sharing the root keeps these lifecycle assertions
        // (no orphan, old file removed after commit) over both disks. Disk separation: SecureFileAccessTest.
        Storage::set('secure', Storage::disk('public'));
        Storage::disk('public')->put('inquiries/lampiran.pdf', 'pdf');
        $inquiry = Inquiry::create(['customer_id' => User::factory()->create(['role' => User::ROLE_CUSTOMER])->id, 'request_type' => 'Produksi Rekayasa',
            'description' => 'x', 'details' => [], 'attachment_path' => 'inquiries/lampiran.pdf', 'feasibility_status' => 'pending']);

        $this->actingAs(User::factory()->create(['role' => User::ROLE_STAFF_DPB]))->delete(route('dpb.inquiries.destroy', $inquiry))->assertRedirect();

        $this->assertNull(Inquiry::find($inquiry->id));
        Storage::disk('public')->assertExists('inquiries/lampiran.pdf'); // unreferenced from now on
    }

    public function test_public_rfq_removes_its_new_file_when_the_database_write_fails(): void
    {
        Storage::fake('public');
        // Phase 11: new uploads go to the private 'secure' disk; sharing the root keeps these lifecycle assertions
        // (no orphan, old file removed after commit) over both disks. Disk separation: SecureFileAccessTest.
        Storage::set('secure', Storage::disk('public'));
        Inquiry::creating(fn () => throw new \RuntimeException('simulated database failure'));

        $this->post(route('public-inquiry.store'), ['name' => 'Tamu', 'email' => 'tamu@example.test', 'phone' => '0812', 'request_type' => 'Konsultasi',
            'details' => ['pemesan' => 'Tamu'], 'attachment' => UploadedFile::fake()->create('rfq.pdf', 10, 'application/pdf')]);

        $this->assertSame([], Storage::disk('public')->allFiles());
    }
}
