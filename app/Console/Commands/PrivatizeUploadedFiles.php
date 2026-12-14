<?php

namespace App\Console\Commands;

use App\Support\SecureFiles;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Phase 11 (B-1): operator tool to move legacy uploads from the public disk to the private `secure` disk.
 *
 *   php artisan pms:files:privatize                         dry run: inventory + plan, writes nothing
 *   php artisan pms:files:privatize --execute               copy public → secure, verify SHA-256, write a manifest
 *   php artisan pms:files:privatize --rollback=<manifest>   undo that copy (restoring public copies first if purged)
 *   php artisan pms:files:privatize --purge-public=<manifest> --confirm
 *                                                           delete public copies whose private copy is verified
 *
 * Database values are never changed (paths are disk-independent). A file is never overwritten; conflicts, missing
 * and invalid references are reported, not "fixed". Manifests hold paths and checksums only, on the `local` disk.
 */
class PrivatizeUploadedFiles extends Command
{
    protected $signature = 'pms:files:privatize {--execute} {--rollback=} {--purge-public=} {--confirm}';

    protected $description = 'Move legacy uploaded documents from the public disk to the private secure disk (dry run by default).';

    private const REFERENCES = [
        ['inquiries', 'attachment_path'], ['purchase_orders', 'document_path'],
        ['invoices', 'dp_proof_path'], ['invoices', 'payment_proof_path'],
    ];

    public function handle(): int
    {
        if ($manifest = $this->option('rollback')) {
            return $this->rollback($manifest);
        }
        if ($manifest = $this->option('purge-public')) {
            return $this->purge($manifest);
        }

        $plan = $this->inventory();
        $this->line('mode: '.($this->option('execute') ? 'execute' : 'dry-run'));
        foreach ($plan['summary'] as $key => $value) {
            $this->line("{$key}: {$value}");
        }

        if (! $this->option('execute')) {
            $this->info('Dry run: nothing was written. Re-run with --execute after a verified backup.');

            return self::SUCCESS;
        }

        $copied = [];
        $failed = [];
        foreach ($plan['files'] as $path => $file) {
            if ($file['status'] !== 'to_copy') {
                continue;
            }
            Storage::disk(SecureFiles::DISK)->writeStream($path, Storage::disk(SecureFiles::LEGACY_DISK)->readStream($path));
            $hash = $this->hash(SecureFiles::DISK, $path);
            if ($hash === $file['sha256']) {
                $copied[$path] = $hash;
            } else {
                Storage::disk(SecureFiles::DISK)->delete($path);
                $failed[] = $path;
            }
        }

        $name = $this->writeManifest('execute', $plan + ['copied' => $copied, 'failed' => $failed]);
        $this->info(sprintf('Copied and verified %d file(s); %d failed. Manifest: %s', count($copied), count($failed), $name));

        return $failed === [] ? self::SUCCESS : self::FAILURE;
    }

    /** Read-only: every referenced path, where it is, its checksum, and unreferenced public files. */
    private function inventory(): array
    {
        $refs = [];
        foreach (self::REFERENCES as [$table, $column]) {
            foreach (DB::table($table)->whereNotNull($column)->where($column, '!=', '')->pluck($column, 'id') as $id => $path) {
                $refs[$path][] = "{$table}.{$column}#{$id}";
            }
        }

        $files = [];
        foreach ($refs as $path => $where) {
            $entry = ['references' => $where, 'sha256' => null, 'status' => null];
            if (! SecureFiles::isValidPath($path)) {
                $entry['status'] = 'invalid';
            } else {
                $public = Storage::disk(SecureFiles::LEGACY_DISK)->exists($path) ? $this->hash(SecureFiles::LEGACY_DISK, $path) : null;
                $secure = Storage::disk(SecureFiles::DISK)->exists($path) ? $this->hash(SecureFiles::DISK, $path) : null;
                $entry['sha256'] = $public ?? $secure;
                $entry['status'] = match (true) {
                    $public && ! $secure => 'to_copy',
                    $public && $secure => $public === $secure ? 'both_identical' : 'conflict',
                    (bool) $secure => 'already_private',
                    default => 'missing',
                };
            }
            $files[$path] = $entry;
        }

        $orphans = [];
        foreach (SecureFiles::DIRECTORIES as $dir) {
            foreach (Storage::disk(SecureFiles::LEGACY_DISK)->allFiles($dir) as $path) {
                if (! isset($refs[$path])) {
                    $orphans[] = $path;
                }
            }
        }

        $count = fn (string $status) => count(array_filter($files, fn ($f) => $f['status'] === $status));
        $summary = ['referenced_paths' => count($files), 'duplicate_references' => count(array_filter($refs, fn ($w) => count($w) > 1))]
            + array_combine($s = ['to_copy', 'already_private', 'both_identical', 'conflict', 'missing', 'invalid'], array_map($count, $s))
            + ['unreferenced_public_files' => count($orphans)];

        return ['summary' => $summary, 'files' => $files, 'unreferenced_public' => $orphans];
    }

    private function rollback(string $name): int
    {
        $manifest = $this->readManifest($name);
        $problems = [];
        foreach ($manifest['copied'] ?? [] as $path => $hash) {
            if (! SecureFiles::isValidPath($path)) {
                $problems[] = "{$path}: not an upload path; ignored (manifest edited?)";

                continue;
            }
            if (! Storage::disk(SecureFiles::DISK)->exists($path) || $this->hash(SecureFiles::DISK, $path) !== $hash) {
                $problems[] = "{$path}: private copy missing or changed; left as is";

                continue;
            }
            if (! Storage::disk(SecureFiles::LEGACY_DISK)->exists($path)) {
                Storage::disk(SecureFiles::LEGACY_DISK)->writeStream($path, Storage::disk(SecureFiles::DISK)->readStream($path));
                if ($this->hash(SecureFiles::LEGACY_DISK, $path) !== $hash) {
                    $problems[] = "{$path}: restored public copy does not verify; private copy kept";

                    continue;
                }
            }
            Storage::disk(SecureFiles::DISK)->delete($path);
        }
        $this->info(sprintf('Rollback of %s: %d problem(s).', $name, count($problems)));
        array_map(fn ($p) => $this->warn($p), $problems);

        return $problems === [] ? self::SUCCESS : self::FAILURE;
    }

    private function purge(string $name): int
    {
        if (! $this->option('confirm')) {
            $this->error('Refusing to delete public copies without --confirm (take and verify a backup first).');

            return self::FAILURE;
        }
        $manifest = $this->readManifest($name);
        $purged = [];
        $kept = [];
        foreach ($manifest['copied'] ?? [] as $path => $hash) {
            $ok = SecureFiles::isValidPath($path) && Storage::disk(SecureFiles::DISK)->exists($path) && $this->hash(SecureFiles::DISK, $path) === $hash
                && Storage::disk(SecureFiles::LEGACY_DISK)->exists($path) && $this->hash(SecureFiles::LEGACY_DISK, $path) === $hash;
            if ($ok) {
                Storage::disk(SecureFiles::LEGACY_DISK)->delete($path);
                $purged[] = $path;
            } else {
                $kept[] = $path;
            }
        }
        $out = $this->writeManifest('purge', ['source' => $name, 'purged' => $purged, 'kept' => $kept, 'copied' => $manifest['copied'] ?? []]);
        $this->info(sprintf('Deleted %d verified public copies; kept %d. Manifest: %s', count($purged), count($kept), $out));

        return $kept === [] ? self::SUCCESS : self::FAILURE;
    }

    private function hash(string $disk, string $path): string
    {
        return hash_file('sha256', Storage::disk($disk)->path($path));
    }

    private function writeManifest(string $mode, array $data): string
    {
        $name = 'file-migrations/'.now()->format('Ymd-His').'-'.$mode.'.json';
        Storage::disk('local')->put($name, json_encode(['mode' => $mode, 'at' => now()->toIso8601String()] + $data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));

        return $name;
    }

    private function readManifest(string $name): array
    {
        if (! preg_match('#^file-migrations/[0-9]{8}-[0-9]{6}-(execute|purge)\.json$#', $name) || ! Storage::disk('local')->exists($name)) {
            throw new \InvalidArgumentException("Unknown manifest {$name}.");
        }

        return json_decode(Storage::disk('local')->get($name), true, flags: JSON_THROW_ON_ERROR);
    }
}
