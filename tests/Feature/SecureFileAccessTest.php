<?php

namespace Tests\Feature;

use App\Models\Inquiry;
use App\Models\Invoice;
use App\Models\PurchaseOrder;
use App\Models\User;
use App\Support\SecureFiles;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Phase 11 (B-1): authorized delivery of uploaded documents (SecureFileController) and the SecureFiles store. */
class SecureFileAccessTest extends TestCase
{
    use RefreshDatabase;

    private Inquiry $inquiry;

    private Invoice $invoice;

    private PurchaseOrder $po;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(E2EBaselineSeeder::class);
        Storage::fake('secure');
        Storage::fake('public');

        $owner = User::where('email', 'customer@polman.com')->firstOrFail();
        $this->inquiry = Inquiry::where('customer_id', $owner->id)->firstOrFail();
        $this->inquiry->forceFill(['attachment_path' => 'inquiries/gambar-a1.pdf'])->save();
        Storage::disk('secure')->put('inquiries/gambar-a1.pdf', '%PDF-1.4 secure');

        $this->invoice = Invoice::whereHas('jobSheet.purchaseOrder.quotation.inquiry', fn ($q) => $q->where('customer_id', $owner->id))->firstOrFail();
        $this->invoice->forceFill(['dp_proof_path' => 'payment_proofs/dp-a1.png', 'payment_proof_path' => 'payment_proofs/lunas-a1.docx'])->save();
        Storage::disk('secure')->put('payment_proofs/dp-a1.png', 'PNG');
        Storage::disk('public')->put('payment_proofs/lunas-a1.docx', 'DOCX legacy'); // uploaded before the cutover

        $this->po = $this->invoice->jobSheet->purchaseOrder;
        $this->po->forceFill(['document_path' => 'po-documents/po-a1.pdf'])->save();
        Storage::disk('secure')->put('po-documents/po-a1.pdf', '%PDF-1.4 po');
    }

    private function as(string $email): static
    {
        return $this->actingAs(User::where('email', $email)->firstOrFail());
    }

    public function test_guest_is_redirected_to_login(): void
    {
        $this->get(route('files.inquiry-attachment', $this->inquiry))->assertRedirect(route('login'));
        $this->get(route('files.invoice-proof', [$this->invoice, 'dp-proof']))->assertRedirect(route('login'));
        $this->get(route('files.purchase-order-document', $this->po))->assertRedirect(route('login'));
    }

    public function test_owner_customer_and_entitled_staff_can_preview_with_safe_headers(): void
    {
        foreach (['customer@polman.com', 'staff.dpb@polman.com', 'ketua.dpb@polman.com'] as $email) {
            $response = $this->as($email)->get(route('files.inquiry-attachment', $this->inquiry))->assertOk();
            $this->assertSame('application/pdf', $response->headers->get('Content-Type'));
            $this->assertStringStartsWith('inline;', $response->headers->get('Content-Disposition'));
            $this->assertSame('nosniff', $response->headers->get('X-Content-Type-Options'));
            $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
            $this->assertSame('%PDF-1.4 secure', $response->streamedContent());
        }
        foreach (['customer@polman.com', 'staff.finance@polman.com', 'ketua.finance@polman.com'] as $email) {
            $this->as($email)->get(route('files.invoice-proof', [$this->invoice, 'dp-proof']))->assertOk()->assertHeader('Content-Type', 'image/png');
        }
        foreach (['customer@polman.com', 'staff.dpb@polman.com'] as $email) {
            $this->as($email)->get(route('files.purchase-order-document', $this->po))->assertOk();
        }
    }

    public function test_download_parameter_forces_attachment_and_non_previewable_types_always_download(): void
    {
        $this->as('staff.dpb@polman.com')->get(route('files.inquiry-attachment', $this->inquiry).'?download=1')
            ->assertOk()->assertHeader('Content-Disposition', 'attachment; filename=lampiran-'.$this->inquiry->document_number.'.pdf');
        $response = $this->as('staff.finance@polman.com')->get(route('files.invoice-proof', [$this->invoice, 'payment-proof']))->assertOk();
        $this->assertStringStartsWith('attachment;', $response->headers->get('Content-Disposition'));
        $this->assertSame('DOCX legacy', $response->streamedContent(), 'legacy file on the public disk is still delivered');
    }

    public function test_unentitled_roles_are_forbidden(): void
    {
        foreach (['staff.finance@polman.com', 'staff.ppc@polman.com', 'staff.logistik@polman.com'] as $email) {
            $this->as($email)->get(route('files.inquiry-attachment', $this->inquiry))->assertForbidden();
        }
        foreach (['staff.dpb@polman.com', 'ketua.dpb@polman.com', 'ketua.ppc@polman.com'] as $email) {
            $this->as($email)->get(route('files.invoice-proof', [$this->invoice, 'dp-proof']))->assertForbidden();
        }
        foreach (['ketua.dpb@polman.com', 'staff.finance@polman.com'] as $email) {
            $this->as($email)->get(route('files.purchase-order-document', $this->po))->assertForbidden();
        }
    }

    public function test_other_customer_is_forbidden_on_every_kind(): void
    {
        $this->as(E2EBaselineSeeder::SECOND_CUSTOMER_EMAIL);
        $this->get(route('files.inquiry-attachment', $this->inquiry))->assertForbidden();
        $this->get(route('files.invoice-proof', [$this->invoice, 'dp-proof']))->assertForbidden();
        $this->get(route('files.invoice-proof', [$this->invoice, 'payment-proof']))->assertForbidden();
        $this->get(route('files.purchase-order-document', $this->po))->assertForbidden();
    }

    public function test_cross_record_and_invalid_identifiers_do_not_leak(): void
    {
        $other = Inquiry::where('id', '!=', $this->inquiry->id)->where('customer_id', $this->inquiry->customer_id)->first();
        if ($other) {
            // Same owner, record without a file: 404, never the file of another record.
            $this->as('customer@polman.com')->get(route('files.inquiry-attachment', $other))->assertNotFound();
        }
        $this->as('staff.dpb@polman.com')->get('/files/inquiries/999999/attachment')->assertNotFound();
        $this->get('/files/inquiries/abc/attachment')->assertNotFound();
        $this->as('staff.finance@polman.com')->get('/files/invoices/'.$this->invoice->id.'/receipt')->assertNotFound();
    }

    public function test_stored_path_outside_its_directory_or_with_traversal_is_refused(): void
    {
        Storage::disk('secure')->put('payment_proofs/x.pdf', 'other kind');
        foreach (['../.env', 'inquiries/../../.env', 'payment_proofs/x.pdf', '/etc/passwd', 'inquiries/a/../../b.pdf'] as $path) {
            $this->inquiry->forceFill(['attachment_path' => $path])->save();
            $this->as('staff.dpb@polman.com')->get(route('files.inquiry-attachment', $this->inquiry))->assertNotFound();
        }
    }

    public function test_missing_file_and_unserved_type_return_404(): void
    {
        $this->inquiry->forceFill(['attachment_path' => 'inquiries/hilang.pdf'])->save();
        $this->as('staff.dpb@polman.com')->get(route('files.inquiry-attachment', $this->inquiry))->assertNotFound();

        Storage::disk('secure')->put('inquiries/halaman.html', '<script>alert(1)</script>');
        $this->inquiry->forceFill(['attachment_path' => 'inquiries/halaman.html'])->save();
        $this->as('staff.dpb@polman.com')->get(route('files.inquiry-attachment', $this->inquiry))->assertNotFound();
    }

    public function test_new_uploads_go_to_the_private_disk_and_delete_covers_both_disks(): void
    {
        $path = SecureFiles::store(UploadedFile::fake()->create('gambar.pdf', 10, 'application/pdf'), 'inquiries');
        Storage::disk('secure')->assertExists($path);
        Storage::disk('public')->assertMissing($path);

        Storage::disk('public')->put('inquiries/legacy.pdf', 'x');
        SecureFiles::delete('inquiries/legacy.pdf');
        SecureFiles::delete($path);
        Storage::disk('public')->assertMissing('inquiries/legacy.pdf');
        Storage::disk('secure')->assertMissing($path);

        $this->expectException(\InvalidArgumentException::class);
        SecureFiles::store(UploadedFile::fake()->create('a.pdf'), '../public');
    }

    public function test_private_file_is_not_reachable_through_the_public_storage_url(): void
    {
        // The secure disk has no URL and is outside public/; /storage/* is only the public disk (web server symlink).
        $this->assertNull(config('filesystems.disks.secure.url'));
        $this->assertFalse(config('filesystems.disks.secure.serve'));
        $this->assertStringNotContainsString(public_path(), config('filesystems.disks.secure.root'));
        // Laravel's signed `local` route owns /storage/{path} and refuses unsigned requests (403); either way no file.
        $response = $this->get('/storage/inquiries/gambar-a1.pdf');
        $this->assertContains($response->getStatusCode(), [403, 404]);
        $this->assertStringNotContainsString('%PDF-1.4 secure', (string) $response->getContent());
    }
}
