<?php

namespace App\Http\Middleware;

use Illuminate\Http\Middleware\TrustProxies;

/**
 * Phase 11: trusted reverse proxies from configuration (`app.trusted_proxies` / TRUSTED_PROXIES), read per request
 * so it also works with `config:cache`. Unset = trust no proxy (unchanged default). Set it to the proxy address(es)
 * when TLS terminates at a reverse proxy, so HTTPS, client IP (rate limits, logs) and generated URLs are correct.
 * Never use "*" unless the application is reachable only through that proxy.
 */
class TrustConfiguredProxies extends TrustProxies
{
    protected function proxies()
    {
        return static::$alwaysTrustProxies ?: (config('app.trusted_proxies') ?: $this->proxies);
    }
}
