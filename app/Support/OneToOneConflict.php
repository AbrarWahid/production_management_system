<?php

namespace App\Support;

use Illuminate\Database\QueryException;

/**
 * Phase 9 · Checkpoint 12J — identifies a violation of one of the five one-to-one unique constraints
 * (migration 2026_12_12_000000). Callers decide AFTER their transaction has rolled back and answer with their
 * existing "already created" response; nothing is retried. Any other error (document number uniques, FK, CHECK,
 * other 23505) does not match and must be rethrown unchanged.
 */
final class OneToOneConflict
{
    public const CONSTRAINTS = [
        'quotations_inquiry_id_unique' => ['quotations', 'inquiry_id'],
        'purchase_orders_quotation_id_unique' => ['purchase_orders', 'quotation_id'],
        'job_sheets_po_id_unique' => ['job_sheets', 'po_id'],
        'delivery_orders_job_sheet_id_unique' => ['delivery_orders', 'job_sheet_id'],
        'outbound_pos_job_sheet_id_unique' => ['outbound_pos', 'job_sheet_id'],
    ];

    public static function matches(QueryException $e, string $constraint): bool
    {
        [$table, $column] = self::CONSTRAINTS[$constraint];

        return DocumentNumberRetry::isConflict($e, $table, $column, $constraint);
    }
}
