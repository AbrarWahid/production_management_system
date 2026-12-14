<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/** Phase 11: forwarded headers are honoured only from the configured proxy (TRUSTED_PROXIES). */
class TrustedProxyConfigurationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Route::get('/_proxy-probe', fn () => response()->json(['secure' => request()->secure(), 'ip' => request()->ip()]));
    }

    private function probe(): array
    {
        return $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.5'])
            ->withHeaders(['X-Forwarded-Proto' => 'https', 'X-Forwarded-For' => '203.0.113.7'])
            ->get('/_proxy-probe')->json();
    }

    public function test_without_configuration_forwarded_headers_are_ignored(): void
    {
        config(['app.trusted_proxies' => null]);
        $this->assertSame(['secure' => false, 'ip' => '10.0.0.5'], $this->probe());
    }

    public function test_configured_proxy_is_trusted_for_scheme_and_client_ip(): void
    {
        config(['app.trusted_proxies' => '10.0.0.0/24']);
        $this->assertSame(['secure' => true, 'ip' => '203.0.113.7'], $this->probe());
    }

    public function test_request_from_an_unlisted_address_is_not_trusted(): void
    {
        config(['app.trusted_proxies' => '192.168.1.1']);
        $this->assertSame(['secure' => false, 'ip' => '10.0.0.5'], $this->probe());
    }
}
