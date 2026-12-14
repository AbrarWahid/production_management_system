<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Phase 11: the two unauthenticated endpoints that create accounts (and, for the RFQ, store a 10 MB upload) are
 * rate limited per client, then HTTP 429: public RFQ 5 requests per minute, register 10 per minute.
 */
class UnauthenticatedWriteThrottleTest extends TestCase
{
    use RefreshDatabase;

    public static function endpoints(): array
    {
        return [
            'public RFQ' => ['/public-inquiry', 5],
            'register' => ['/register', 10],
        ];
    }

    #[DataProvider('endpoints')]
    public function test_endpoint_returns_429_after_its_per_minute_limit(string $uri, int $limit): void
    {
        for ($i = 0; $i < $limit; $i++) {
            $this->post($uri, [])->assertStatus(302);
        }

        $this->post($uri, [])->assertStatus(429);
    }
}
