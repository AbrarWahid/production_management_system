<?php

namespace App\Support;

use InvalidArgumentException;

/**
 * Phase 9 · Checkpoint 6E.2 (option A2, approved) — text representation of an already computed money
 * float for a `numeric(15,2)` parameter. It never recomputes or rounds; PostgreSQL rounds to the column
 * scale exactly as it always did for the legacy text.
 *
 *  - |x| < 1e12  → `(string) $x`, byte-identical to what PDO sent before (legacy rounding, incl. the
 *                  14-digit double rounding, is preserved).
 *  - |x| ≥ 1e12  → shortest round-trip text (`var_export`, serialize_precision = -1), so cents that the
 *                  14-digit legacy text dropped reach PostgreSQL. Exponent forms are valid numeric input.
 *
 * Used ONLY for `invoices.sub_total` and `quotations.total_amount`. Evidence:
 * docs/redesign/phase-9-checkpoint-6e1-rounding-parity.md.
 */
final class DecimalColumnParam
{
    public const LEGACY_TEXT_LIMIT = 1e12;

    public static function fromFloat(int|float $value): int|string
    {
        if (is_int($value)) {
            return $value; // integers were bound exactly before and still are
        }
        if (! is_finite($value)) {
            throw new InvalidArgumentException('Nominal tidak valid (bukan bilangan hingga).');
        }

        return abs($value) < self::LEGACY_TEXT_LIMIT ? (string) $value : var_export($value, true);
    }
}
