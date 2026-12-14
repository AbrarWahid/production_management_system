<?php

namespace App\Support;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Validator;

/**
 * Phase 9 · Checkpoint 12E — a user-entered document number taken by a concurrent request after validation.
 *
 * Runs $write; when it fails ONLY because of the given number constraint, the request's own `unique` rule is re-run
 * (the competing row is committed by then, PostgreSQL reports 23505 only after the winner commits), so the user gets
 * exactly the validation error, redirect and kept input the normal rule produces. The number is never changed and
 * never retried. Any other error, including other unique violations, is rethrown unchanged.
 */
final class ManualNumberConflict
{
    public static function guard(callable $write, string $table, string $column, string $constraint, string $field, string $value, string $rule): mixed
    {
        try {
            return $write();
        } catch (QueryException $e) {
            if (DocumentNumberRetry::isConflict($e, $table, $column, $constraint)) {
                Validator::make([$field => $value], [$field => $rule])->validate();
            }
            throw $e;
        }
    }
}
