<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\E2EBaselineSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use RuntimeException;
use Tests\TestCase;

/**
 * Demo accounts (RoleSeeder) only locally/in testing with an operator-chosen password of 16+ characters; the fixed
 * test accounts (E2EBaselineSeeder) only on an isolated SQLite testing/e2e database. Both refuse everything else
 * before writing anything.
 */
class SeederEnvironmentGuardTest extends TestCase
{
    use RefreshDatabase;

    private function asEnvironment(string $env): void
    {
        $this->app['env'] = $env;
    }

    /** Run the seeder class directly: `db:seed` itself asks for confirmation in production and would never reach it. */
    private function runSeeder(string $class): void
    {
        $this->app->make($class)->setContainer($this->app)->__invoke();
    }

    public function test_demo_seeder_is_refused_outside_local_and_testing(): void
    {
        config(['demo.seed_password' => str_repeat('d', 20)]);
        foreach (['production', 'staging', 'e2e'] as $env) {
            $this->asEnvironment($env);
            try {
                $this->runSeeder(RoleSeeder::class);
                $this->fail("RoleSeeder ran in {$env}");
            } catch (RuntimeException $e) {
                $this->assertStringContainsString('locally or in testing', $e->getMessage());
            }
        }
        $this->assertSame(0, User::count());
    }

    public function test_demo_seeder_requires_a_password_of_at_least_16_characters(): void
    {
        foreach ([null, '', 'password', str_repeat('x', 15)] as $password) {
            config(['demo.seed_password' => $password]);
            try {
                $this->runSeeder(RoleSeeder::class);
                $this->fail('RoleSeeder ran with a weak password');
            } catch (RuntimeException $e) {
                $this->assertStringContainsString('DEMO_SEED_PASSWORD', $e->getMessage());
            }
        }
        $this->assertSame(0, User::count());
    }

    public function test_demo_seeder_creates_demo_accounts_with_the_configured_password_only(): void
    {
        config(['demo.seed_password' => $password = 'demo-'.str_repeat('p', 16)]);
        $this->seed(RoleSeeder::class);

        $this->assertSame(9, User::where('email', 'like', '%@example.test')->count());
        $this->assertSame(0, User::where('email', 'like', '%@polman.com')->count());
        $this->assertTrue(Hash::check($password, User::where('email', 'customer@example.test')->value('password')));
        $this->assertFalse(Hash::check('password', User::where('email', 'customer@example.test')->value('password')));
    }

    public function test_e2e_seeder_is_refused_outside_testing_and_e2e(): void
    {
        foreach (['production', 'local', 'staging'] as $env) {
            $this->asEnvironment($env);
            try {
                $this->runSeeder(E2EBaselineSeeder::class);
                $this->fail("E2EBaselineSeeder ran in {$env}");
            } catch (RuntimeException $e) {
                $this->assertStringContainsString('SQLite testing/e2e', $e->getMessage());
            }
        }
        $this->assertSame(0, User::count(), 'no fixed-password test account may be created');
    }

    public function test_e2e_seeder_creates_its_own_test_accounts_without_the_demo_password(): void
    {
        config(['demo.seed_password' => null]);
        $this->seed(E2EBaselineSeeder::class);

        $this->assertSame(9, User::whereIn('email', [
            'customer@polman.com', 'staff.dpb@polman.com', 'ketua.dpb@polman.com', 'staff.ppc@polman.com', 'ketua.ppc@polman.com',
            'staff.logistik@polman.com', 'ketua.logistik@polman.com', 'staff.finance@polman.com', 'ketua.finance@polman.com',
        ])->count());
        $this->assertSame(0, User::where('email', 'like', '%@example.test')->count());
    }
}
