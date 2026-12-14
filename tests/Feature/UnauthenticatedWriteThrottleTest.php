<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Phase 11: the two unauthenticated endpoints that create accounts (and, for the RFQ, store a 10 MB upload) are
 * rate limited per client: 10 requests per minute, then HTTP 429.
 */
class UnauthenticatedWriteThrottleTest extends TestCase
{
    use RefreshDatabase;

    public static function endpoints(): array
    {
        return [
            'public RFQ' => ['/public-inquiry'],
            'register' => ['/register'],
        ];
    }

    #[DataProvider('endpoints')]
    public function test_endpoint_returns_429_after_ten_requests_per_minute(string $uri): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->post($uri, [])->assertStatus(302);
        }

        $this->post($uri, [])->assertStatus(429);
    }
}
