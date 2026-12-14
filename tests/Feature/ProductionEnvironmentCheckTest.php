<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Phase 11: pms:check-production reports every misconfiguration and passes on a correct production config. */
class ProductionEnvironmentCheckTest extends TestCase
{
    private function productionConfig(): void
    {
        $this->app['env'] = 'production';
        config([
            'app.debug' => false, 'app.key' => 'base64:'.base64_encode(str_repeat('k', 32)), 'app.url' => 'https://pms.example.test',
            'session.secure' => true, 'session.http_only' => true, 'mail.default' => 'smtp', 'app.trusted_proxies' => '10.0.0.1',
            'logging.channels.daily.level' => 'warning', 'logging.channels.single.level' => 'warning',
        ]);
        Storage::fake('secure');
    }

    public function test_testing_configuration_fails_the_production_checks(): void
    {
        Storage::fake('secure');
        $this->artisan('pms:check-production')
            ->expectsOutputToContain('FAIL APP_ENV is production')
            ->assertFailed();
    }

    public function test_correct_production_configuration_passes_before_the_cutover(): void
    {
        $this->productionConfig();
        $this->artisan('pms:check-production')->expectsOutputToContain('0 FAIL')->assertSuccessful();
    }

    public function test_insecure_cookie_debug_and_wildcard_proxy_are_reported(): void
    {
        $this->productionConfig();
        config(['session.secure' => null, 'app.debug' => true, 'app.trusted_proxies' => '*']);
        $this->artisan('pms:check-production')
            ->expectsOutputToContain('FAIL APP_DEBUG is false')
            ->expectsOutputToContain('FAIL Session cookie is secure')
            ->expectsOutputToContain('FAIL Trusted proxies are not "*"')
            ->assertFailed();
    }

    public function test_after_cutover_any_upload_directory_under_public_storage_fails(): void
    {
        $this->productionConfig();
        $exposed = collect(['inquiries', 'po-documents', 'payment_proofs'])->contains(fn ($d) => is_dir(public_path("storage/{$d}")));
        $command = $this->artisan('pms:check-production --after-cutover');
        $exposed ? $command->expectsOutputToContain('FAIL No upload directory')->assertFailed() : $command->assertSuccessful();
    }
}
