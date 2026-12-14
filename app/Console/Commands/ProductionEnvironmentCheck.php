<?php

namespace App\Console\Commands;

use App\Support\SecureFiles;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Phase 11: read-only production configuration check for the operator (run on the target server):
 *
 *   php artisan pms:check-production [--after-cutover]
 *
 * Prints one line per check (PASS / FAIL / WARN) and exits non-zero on any FAIL. Writes nothing except a probe file
 * on the secure disk that is deleted immediately. Never prints secret values.
 */
class ProductionEnvironmentCheck extends Command
{
    protected $signature = 'pms:check-production {--after-cutover : public/storage must no longer expose upload directories}';

    protected $description = 'Read-only check of the production configuration (env, cookies, storage, mail, database).';

    private array $results = [];

    public function handle(): int
    {
        $this->check('APP_ENV is production', app()->environment('production'));
        $this->check('APP_DEBUG is false', config('app.debug') === false);
        $this->check('APP_KEY is set', filled(config('app.key')));
        $this->check('APP_URL uses https', str_starts_with((string) config('app.url'), 'https://'));
        $this->check('Session cookie is secure (SESSION_SECURE_COOKIE=true)', config('session.secure') === true);
        $this->check('Session cookie is http-only', config('session.http_only') === true);
        $this->check('LOG_LEVEL is not debug', config('logging.channels.daily.level') !== 'debug' && config('logging.channels.single.level') !== 'debug');
        $this->check('Mail transport is not "log"/"array"', ! in_array(config('mail.default'), ['log', 'array'], true));
        $this->warnIf('TRUSTED_PROXIES is set (required behind a TLS-terminating proxy)', filled(config('app.trusted_proxies')));
        $this->check('Trusted proxies are not "*"', ! in_array(config('app.trusted_proxies'), ['*', '**'], true));

        try {
            DB::select('select 1');
            $this->check('Database is reachable', true);
        } catch (\Throwable) {
            $this->check('Database is reachable', false);
        }

        $secureRoot = realpath((string) config('filesystems.disks.secure.root')) ?: (string) config('filesystems.disks.secure.root');
        $this->check('Secure disk is outside public/', ! str_starts_with($secureRoot, public_path()));
        $this->check('Secure disk has no URL and is not served', config('filesystems.disks.secure.url') === null && ! config('filesystems.disks.secure.serve'));
        try {
            $probe = '.pms-check-'.bin2hex(random_bytes(6));
            $ok = Storage::disk(SecureFiles::DISK)->put($probe, 'x') && Storage::disk(SecureFiles::DISK)->get($probe) === 'x';
            Storage::disk(SecureFiles::DISK)->delete($probe);
            $this->check('Secure disk is writable', $ok);
        } catch (\Throwable) {
            $this->check('Secure disk is writable', false);
        }

        $exposed = collect(SecureFiles::DIRECTORIES)->filter(fn ($dir) => is_dir(public_path('storage/'.$dir)))->values()->all();
        if ($this->option('after-cutover')) {
            $this->check('No upload directory reachable under public/storage', $exposed === []);
        } else {
            $this->warnIf('Upload directories under public/storage: '.($exposed ? implode(', ', $exposed) : 'none').' (must be none after the cutover)', $exposed === []);
        }

        $fails = count(array_filter($this->results, fn ($r) => $r === 'FAIL'));
        $this->line(sprintf('SUMMARY: %d checks, %d FAIL, %d WARN', count($this->results), $fails, count(array_filter($this->results, fn ($r) => $r === 'WARN'))));

        return $fails === 0 ? self::SUCCESS : self::FAILURE;
    }

    private function check(string $label, bool $ok): void
    {
        $this->results[] = $ok ? 'PASS' : 'FAIL';
        $this->line(($ok ? 'PASS ' : 'FAIL ').$label);
    }

    private function warnIf(string $label, bool $ok): void
    {
        $this->results[] = $ok ? 'PASS' : 'WARN';
        $this->line(($ok ? 'PASS ' : 'WARN ').$label);
    }
}
