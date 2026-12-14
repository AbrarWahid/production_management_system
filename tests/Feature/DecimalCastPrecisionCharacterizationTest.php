<?php

namespace Tests\Feature;

use App\Models\Invoice;
use App\Models\Quotation;
use App\Support\LegacyInvoiceCalculator;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Group;
use Tests\TestCase;

/**
 * Phase 9 · Checkpoint 6D (AUDIT-ONLY) — where precision is lost around `decimal:2`.
 *  - SET: the cast does not convert; a PHP float stays a float in the attributes.
 *  - WRITE: PDO binds that float as text via PHP's float→string conversion (ini precision=14), so floats with
 *    ≥ 15 significant digits are rounded before reaching the database. Decimal strings are exact.
 *  - READ: asDecimal() starts with `(string) $value` — exact for PostgreSQL (numeric arrives as a string),
 *    rounded for SQLite (REAL arrives as a float; affects tests only).
 * PostgreSQL evidence: docs/redesign/evidence/phase-9/pgsql-decimal-matrix.json.
 */
class DecimalCastPrecisionCharacterizationTest extends TestCase
{
    public static function values(): array
    {
        return [
            'Rp0,01' => ['0.01', '0.01', '0.01'],
            'Rp4.110,89' => ['4110.89', '4110.89', '4110.89'],
            'Rp999.999,99' => ['999999.99', '999999.99', '999999.99'],
            'Rp1.000.000.000,01' => ['1000000000.01', '1000000000.01', '1000000000.01'],
            'Rp999.999.999.999,99 (14 digit)' => ['999999999999.99', '999999999999.99', '999999999999.99'],
            'Rp1.000.000.000.000,01 (15 digit)' => ['1000000000000.01', '1000000000000.01', '1000000000000.00'],
            'Rp9.999.999.999.999,99 (batas kolom)' => ['9999999999999.99', '9999999999999.99', '10000000000000.00'],
        ];
    }

    #[DataProvider('values')]
    public function test_decimal_strings_are_exact_through_set_and_read_cast(string $value, string $fromString, string $fromFloat): void
    {
        $invoice = (new Invoice)->forceFill(['sub_total' => $value]);

        $this->assertSame($value, $invoice->getAttributes()['sub_total']);
        $this->assertSame($fromString, $invoice->sub_total);
    }

    #[DataProvider('values')]
    public function test_the_cast_does_not_convert_floats_on_set(string $value, string $fromString, string $fromFloat): void
    {
        $this->assertIsFloat((new Invoice)->forceFill(['sub_total' => (float) $value])->getAttributes()['sub_total']);
        $this->assertIsFloat((new Quotation)->forceFill(['total_amount' => (float) $value])->getAttributes()['total_amount']);
    }

    /** Known gap: what PDO receives for a float binding (sub_total from LegacyInvoiceCalculator, quotation total_amount sum). */
    #[Group('known-gap')]
    #[DataProvider('values')]
    public function test_currently_floats_with_15_or_more_significant_digits_are_rounded_when_bound(string $value, string $fromString, string $fromFloat): void
    {
        $this->assertSame('14', ini_get('precision'));
        $bound = (string) (float) $value; // PHP float→string, as used for PDO text binding
        $this->assertSame($fromFloat, number_format((float) $bound, 2, '.', ''));
        $this->assertSame($fromFloat === $fromString, number_format((float) $bound, 2, '.', '') === $value);
    }

    /** The calculator itself is exact: its string outputs keep every cent; only the float sub_total is exposed. */
    public function test_calculator_string_outputs_keep_the_cent_at_15_digits(): void
    {
        $calc = LegacyInvoiceCalculator::calculate([['total_price' => 1000000000000.01]], 0, 0, 0);

        $this->assertSame('1110000000000.01', $calc['grand_total']);
        $this->assertSame('1000000000000.01', LegacyInvoiceCalculator::toFixed2($calc['sub_total']));
        $this->assertIsFloat($calc['sub_total']);
        $this->assertSame('1000000000000', (string) $calc['sub_total'], 'known gap: Rp0,01 hilang saat float diikat ke query');
    }
}
