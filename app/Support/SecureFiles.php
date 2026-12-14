<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/**
 * Phase 11 (B-1): storage of uploaded customer/payment/operational documents.
 *
 * New uploads go to the private `secure` disk. Paths stay relative (`inquiries/<random>.pdf`), exactly the format
 * already stored in the database, so no schema or data change is needed. Files uploaded before the cutover still
 * live on the legacy `public` disk; reads resolve `secure` first and fall back to `public`, deletes remove the path
 * from both. Only the four known directories are accepted, which rules out path traversal from a stored value.
 */
class SecureFiles
{
    public const DISK = 'secure';

    public const LEGACY_DISK = 'public';

    /** Directory per document kind (the prefixes the controllers have always used). */
    public const DIRECTORIES = ['inquiries', 'po-documents', 'payment_proofs'];

    private const PATH = '#^(inquiries|po-documents|payment_proofs)/[A-Za-z0-9][A-Za-z0-9._-]{0,200}$#';

    /** Served types; anything else is refused rather than sent with a guessed type. */
    public const MIME = [
        'pdf' => 'application/pdf', 'png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg',
        'doc' => 'application/msword', 'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'xls' => 'application/vnd.ms-excel', 'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'zip' => 'application/zip', 'rar' => 'application/vnd.rar',
    ];

    /** Types a browser may render inline (preview); the rest is always downloaded. */
    public const INLINE = ['pdf', 'png', 'jpg', 'jpeg'];

    public static function store(UploadedFile $file, string $directory): string
    {
        if (! in_array($directory, self::DIRECTORIES, true)) {
            throw new \InvalidArgumentException("Unknown secure directory {$directory}.");
        }

        return $file->store($directory, self::DISK);
    }

    public static function delete(?string $path): void
    {
        if (! self::isValidPath($path)) {
            return;
        }
        Storage::disk(self::DISK)->delete($path);
        Storage::disk(self::LEGACY_DISK)->delete($path);
    }

    public static function isValidPath(?string $path, ?string $directory = null): bool
    {
        if (! is_string($path) || ! preg_match(self::PATH, $path, $m) || str_contains($path, '..')) {
            return false;
        }

        return $directory === null || $m[1] === $directory;
    }

    /** Disk name holding the path (secure first, then legacy public), or null when the file is missing. */
    public static function locate(?string $path, ?string $directory = null): ?string
    {
        if (! self::isValidPath($path, $directory)) {
            return null;
        }
        foreach ([self::DISK, self::LEGACY_DISK] as $disk) {
            if (Storage::disk($disk)->exists($path)) {
                return $disk;
            }
        }

        return null;
    }

    public static function extension(string $path): string
    {
        return strtolower(pathinfo($path, PATHINFO_EXTENSION));
    }
}
