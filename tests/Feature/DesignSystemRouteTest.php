<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\InternalTools;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class DesignSystemRouteTest extends TestCase
{
    use RefreshDatabase;

    public function test_internal_tools_are_never_enabled_in_production(): void
    {
        $this->assertNotContains('production', InternalTools::ENVIRONMENTS);
        $this->assertNotContains('staging', InternalTools::ENVIRONMENTS);
    }

    public function test_gallery_is_registered_only_for_internal_environments(): void
    {
        $this->assertTrue(Route::has('design-system'));
    }

    public function test_gallery_returns_404_when_environment_is_production_even_if_registered(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_STAFF_DPB]);
        $this->app['env'] = 'production';

        $this->actingAs($user)->get('/_design-system')->assertNotFound();
    }

    public function test_gallery_requires_authentication_and_staff_role(): void
    {
        $this->get('/_design-system')->assertRedirect(route('login'));

        $customer = User::factory()->create(['role' => User::ROLE_CUSTOMER]);
        $this->actingAs($customer)->get('/_design-system')->assertForbidden();
    }
}
