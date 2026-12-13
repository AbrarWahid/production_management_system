<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class SecurityBaselineTest extends TestCase
{
    use RefreshDatabase;

    public function test_guest_cannot_access_internal_dashboard(): void
    {
        $this->get('/dashboard')->assertRedirect(route('login'));
    }

    public function test_customer_cannot_access_internal_division_routes(): void
    {
        $customer = User::factory()->create(['role' => User::ROLE_CUSTOMER]);
        $this->actingAs($customer);
        foreach (['dpb.inquiries.index', 'ppc.job-sheets.index', 'logistik.outbound-pos.index', 'finance.invoices.index'] as $route) {
            $this->get(route($route))->assertForbidden();
        }
    }

    public function test_registration_cannot_select_privileged_role(): void
    {
        $this->post('/register', [
            'name' => 'Synthetic Customer',
            'email' => 'registration@example.test',
            'password' => 'synthetic-test-pass-123',
            'password_confirmation' => 'synthetic-test-pass-123',
            'role' => User::ROLE_STAFF_FINANCE,
        ]);
        $this->assertDatabaseHas('users', ['email' => 'registration@example.test', 'role' => User::ROLE_CUSTOMER]);
    }

    public function test_demo_seeder_requires_explicit_strong_password(): void
    {
        config(['demo.seed_password' => null]);
        $this->expectException(\RuntimeException::class);
        $this->seed(RoleSeeder::class);
    }

    public function test_demo_seeder_uses_synthetic_accounts_and_does_not_reset_existing_password(): void
    {
        $password = Str::random(32);
        config(['demo.seed_password' => $password]);
        $this->seed(RoleSeeder::class);
        $user = User::where('email', 'staff.finance@example.test')->firstOrFail();
        $this->assertTrue(Hash::check($password, $user->password));
        $this->assertSame(User::ROLE_STAFF_FINANCE, $user->role);
        $this->assertSame(9, User::count());
        config(['demo.seed_password' => Str::random(32)]);
        $this->seed(RoleSeeder::class);
        $this->assertTrue(Hash::check($password, $user->fresh()->password));
    }

    public function test_public_inquiry_has_rate_limit(): void
    {
        $route = app('router')->getRoutes()->getByName('public-inquiry.store');
        $this->assertContains('throttle:5,1', $route->gatherMiddleware());
    }
}
