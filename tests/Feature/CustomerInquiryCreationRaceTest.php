<?php

namespace Tests\Feature;

use App\Models\Inquiry;
use App\Models\User;
use Illuminate\Auth\Events\Authenticated;
use Illuminate\Auth\Events\CurrentDeviceLogout;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class CustomerInquiryCreationRaceTest extends TestCase
{
    use RefreshDatabase;

    private function customer(): User
    {
        return User::factory()->create(['role' => User::ROLE_CUSTOMER]);
    }

    private function sessionFor(User $user): void
    {
        $this->withSession([Auth::guard('web')->getName() => $user->id, 'marker' => 'original']);
    }

    public function test_customer_can_create_multiple_numbered_inquiries_and_cannot_choose_the_owner(): void
    {
        Storage::fake('public');
        // Phase 11: new uploads go to the private 'secure' disk; sharing the root keeps these lifecycle assertions
        // (no orphan, old file removed after commit) over both disks. Disk separation: SecureFileAccessTest.
        Storage::set('secure', Storage::disk('public'));
        $this->sessionFor($customer = $this->customer());
        $other = $this->customer();
        foreach (['Produksi Rekayasa' => ['nama_barang' => 'Poros'], 'Pelatihan' => ['pemesan' => 'Tim A']] as $type => $details) {
            $this->post(route('inquiries.store'), [
                'customer_id' => $other->id, 'request_type' => $type, 'details' => $details,
                'attachment' => $type === 'Pelatihan' ? null : UploadedFile::fake()->create('gambar.pdf', 2, 'application/pdf'),
            ])->assertRedirect(route('inquiries.index'))->assertSessionHas('status', 'Inquiry berhasil dibuat.')
                ->assertSessionHas('marker', 'original');
            $this->assertAuthenticatedAs($customer);
            $row = $customer->inquiries()->where('request_type', $type)->sole();
            $this->assertSame(['pending', reset($details), $details], [$row->feasibility_status, $row->description, $row->details]);
            if ($type === 'Pelatihan') {
                $this->assertNull($row->attachment_path);
            } else {
                Storage::disk('public')->assertExists($row->attachment_path);
            }
        }
        $this->assertSame(2, $customer->inquiries()->distinct()->count('document_number'));
        $this->assertSame(0, $other->inquiries()->count());
    }

    public function test_guest_and_staff_cannot_create_customer_inquiries(): void
    {
        $this->post(route('inquiries.store'), ['request_type' => 'Konsultasi'])->assertRedirect(route('login'));
        $staff = User::factory()->create(['role' => User::ROLE_STAFF_DPB]);
        $this->sessionFor($staff);
        $this->post(route('inquiries.store'), ['request_type' => 'Konsultasi'])->assertForbidden();
        $this->assertAuthenticatedAs($staff);
        $this->assertDatabaseCount('inquiries', 0);
    }

    public function test_deleted_before_authentication_is_handled_as_guest_by_middleware(): void
    {
        $this->sessionFor($customer = $this->customer());
        $customer->delete();
        $this->post(route('inquiries.store'), ['request_type' => 'Konsultasi'])->assertRedirect(route('login'))
            ->assertSessionMissing('status');
        $this->assertGuest();
        $this->assertDatabaseCount('inquiries', 0);
    }

    public function test_deleted_after_authentication_discards_session_and_upload_and_reaches_guest_login(): void
    {
        Storage::fake('public');
        // Phase 11: new uploads go to the private 'secure' disk; sharing the root keeps these lifecycle assertions
        // (no orphan, old file removed after commit) over both disks. Disk separation: SecureFileAccessTest.
        Storage::set('secure', Storage::disk('public'));
        $this->sessionFor($customer = $this->customer());
        Event::listen(Authenticated::class, function (Authenticated $event) use (&$id, &$csrf) {
            [$id, $csrf] = [session()->getId(), session()->token()];
            DB::table('users')->where('id', $event->user->id)->delete();
        });
        $initialLevel = DB::transactionLevel(); // RefreshDatabase wraps this test in its own transaction.
        Event::listen(CurrentDeviceLogout::class, function () use (&$logoutLevel) {
            $logoutLevel = DB::transactionLevel();
        });
        $this->post(route('inquiries.store'), ['request_type' => 'Konsultasi',
            'attachment' => UploadedFile::fake()->create('desain.pdf', 2, 'application/pdf'),
        ])->assertRedirect(route('login'))->assertSessionHas('status', 'Akun sudah tidak tersedia.')
            ->assertSessionMissing('marker')->assertSessionMissing(Auth::guard('web')->getName());

        $this->assertSame($initialLevel, $logoutLevel);
        $this->assertNotNull($csrf);
        $this->assertNotSame($csrf, session()->token());
        $this->assertNotSame($id, session()->getId());
        $this->assertGuest();
        $this->assertDatabaseMissing('users', ['id' => $customer->id]);
        $this->assertDatabaseCount('inquiries', 0);
        $this->assertSame([], Storage::disk('public')->allFiles());
        Auth::forgetGuards();
        $this->withCookie(config('session.cookie'), session()->getId())->get(route('login'))->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page->component('Auth/Login')
                ->where('auth.user', null)->where('status', 'Akun sudah tidak tersedia.'));
    }

    public function test_role_changed_after_authentication_denies_creation_without_logging_out(): void
    {
        $this->sessionFor($customer = $this->customer());
        Event::listen(Authenticated::class, fn () => DB::table('users')->where('id', $customer->id)->update(['role' => User::ROLE_STAFF_PPC]));
        $this->post(route('inquiries.store'), ['request_type' => 'Pelatihan'])->assertForbidden();
        $this->assertAuthenticatedAs($customer);
        $this->assertDatabaseCount('inquiries', 0);
    }

    public function test_validation_failures_do_not_write_or_end_the_session(): void
    {
        Storage::fake('public');
        // Phase 11: new uploads go to the private 'secure' disk; sharing the root keeps these lifecycle assertions
        // (no orphan, old file removed after commit) over both disks. Disk separation: SecureFileAccessTest.
        Storage::set('secure', Storage::disk('public'));
        $this->sessionFor($customer = $this->customer());
        $this->post(route('inquiries.store'), ['request_type' => str_repeat('x', 256), 'details' => 'bukan array',
            'attachment' => UploadedFile::fake()->create('bad.exe', 1, 'application/octet-stream'),
        ])->assertSessionHasErrors(['request_type', 'details', 'attachment']);
        $this->post(route('inquiries.store'), ['attachment' => UploadedFile::fake()->create('besar.pdf', 10241, 'application/pdf')])
            ->assertSessionHasErrors(['request_type', 'attachment'])->assertSessionHas('marker', 'original');
        $this->assertAuthenticatedAs($customer);
        $this->assertDatabaseCount('inquiries', 0);
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_unrelated_db_failure_is_propagated_without_logout(): void
    {
        $this->sessionFor($customer = $this->customer());
        Inquiry::creating(function (Inquiry $inquiry) {
            $inquiry->request_type = null; // Force a real, unrelated NOT NULL error on the insert.
        });
        $this->withoutExceptionHandling();
        try {
            $this->post(route('inquiries.store'), ['request_type' => 'Konsultasi']);
            $this->fail('Expected the NOT NULL constraint to reject the insert');
        } catch (QueryException $e) {
            $this->assertSame('23000', $e->errorInfo[0]);
            $this->assertStringContainsString('inquiries.request_type', $e->getMessage());
        }
        $this->assertAuthenticatedAs($customer);
        $this->assertSame('original', session('marker'));
        $this->assertSame($customer->id, session(Auth::guard('web')->getName()));
        $this->assertDatabaseCount('inquiries', 0);
    }
}
