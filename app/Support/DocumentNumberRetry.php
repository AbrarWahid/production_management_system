<?php

namespace App\Support;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/**
 * Phase 9 · Checkpoint 12D — bounded retry for "latest number + 1" document numbers (same pattern as 11E/11F).
 *
 * Runs one insert (number choice included) in its own savepoint inside the caller's transaction. The existing unique
 * constraint arbitrates concurrent allocations: a competing insert waits for the first one to commit and then fails.
 * Only that constraint's violation is retried; under READ COMMITTED each new statement sees the committed number, so
 * the next attempt chooses a fresh one. Any other error, including other unique violations, is rethrown unchanged.
 */
final class DocumentNumberRetry
{
    public const ATTEMPTS = 5;

    public static function run(callable $create, string $table, string $column, string $constraint): mixed
    {
        for ($attempt = 1; ; $attempt++) {
            try {
                return DB::transaction($create);
            } catch (QueryException $e) {
                if ($attempt >= self::ATTEMPTS || ! self::isConflict($e, $table, $column, $constraint)) {
                    throw $e;
                }
            }
        }
    }

    public static function isConflict(QueryException $e, string $table, string $column, string $constraint): bool
    {
        $state = $e->errorInfo[0] ?? null;

        return ($state === '23505' && str_contains($e->getMessage(), '"'.$constraint.'"'))
            || ($state === '23000' && str_contains($e->getMessage(), "UNIQUE constraint failed: {$table}.{$column}"));
    }
}
