<?php

namespace App\Support;

/**
 * Server-side twin of the Finance Polman billing formula that the PMS has always applied in
 * resources/js/Pages/Finance/Invoices/Create.jsx. The formula, operation order and rounding are
 * business rules and MUST NOT change here:
 *
 *   SubTotal   = Σ Number(products[i].total_price)
 *   DPP        = max((SubTotal − DP) × 11/12, 0)
 *   PPN        = DPP × 0.12
 *   GrandTotal = SubTotal − DP + Discount + PPN + Shipping
 *
 * Arithmetic uses IEEE-754 doubles exactly like JavaScript, and rounding reproduces
 * Number.prototype.toFixed(2) on the exact binary value (half away from zero), so the stored
 * values are identical to what the browser has always submitted for valid input.
 */
final class LegacyInvoiceCalculator
{
    /**
     * @param  array<int, array<string, mixed>>  $products
     * @return array{sub_total: float, dpp: string, tax_ppn: string, grand_total: string}
     */
    public static function calculate(array $products, mixed $downPayment, mixed $discount, mixed $shipping): array
    {
        $subTotal = 0.0;
        foreach ($products as $product) {
            $subTotal += self::number($product['total_price'] ?? null);
        }

        $dp = self::number($downPayment);
        $diskon = self::number($discount);
        $ongkir = self::number($shipping);

        $calculatedDpp = ($subTotal - $dp) * (11 / 12);
        $dpp = $calculatedDpp > 0 ? $calculatedDpp : 0.0;
        $ppn = $dpp * 0.12;
        $grandTotal = $subTotal - $dp + $diskon + $ppn + $ongkir;

        return [
            'sub_total' => $subTotal,
            'dpp' => self::toFixed2($dpp),
            'tax_ppn' => self::toFixed2($ppn),
            'grand_total' => self::toFixed2($grandTotal),
        ];
    }

    /** JavaScript `Number(x) || 0` for the scalar shapes the form submits. */
    public static function number(mixed $value): float
    {
        if (is_int($value) || is_float($value)) {
            return is_nan((float) $value) ? 0.0 : (float) $value;
        }
        if (is_string($value) && is_numeric(trim($value))) {
            return (float) trim($value);
        }

        return 0.0;
    }

    /**
     * Exact Number.prototype.toFixed(2): picks the integer n closest to x × 100 using the exact
     * binary value of x, choosing the larger magnitude on ties. Uses integer arithmetic on the
     * IEEE-754 mantissa, so no decimal re-rounding occurs.
     */
    public static function toFixed2(float $x): string
    {
        if ($x == 0.0) {
            return '0.00';
        }
        $negative = $x < 0;
        $bits = unpack('J', pack('E', abs($x)))[1];
        $exponent = ($bits >> 52) & 0x7FF;
        $fraction = $bits & 0xFFFFFFFFFFFFF;
        [$mantissa, $power] = $exponent === 0 ? [$fraction, -1074] : [$fraction | (1 << 52), $exponent - 1075];

        if ($power >= 0) {
            // Integral value; |x| < 2^63 / 100 is guaranteed by the decimal(15,2) bounds.
            $cents = $mantissa * (2 ** $power) * 100;
        } elseif (-$power > 62) {
            $cents = 0; // |x| × 100 < 2^60 / 2^63 < 0.5
        } else {
            $numerator = $mantissa * 100;          // < 2^60, fits in int64
            $denominator = 1 << (-$power);
            $cents = intdiv($numerator, $denominator);
            if (2 * ($numerator - $cents * $denominator) >= $denominator) {
                $cents++;
            }
        }

        $cents = (int) $cents;
        $formatted = intdiv($cents, 100).'.'.str_pad((string) ($cents % 100), 2, '0', STR_PAD_LEFT);

        return $negative && $cents !== 0 ? '-'.$formatted : $formatted;
    }
}
