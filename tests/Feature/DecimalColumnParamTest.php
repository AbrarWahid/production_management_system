<?php

namespace Tests\Feature;

use App\Support\DecimalColumnParam;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** Phase 9 · Checkpoint 6E.2 — A2 storage text for invoices.sub_total and quotations.total_amount. */
class DecimalColumnParamTest extends TestCase
{
    public static function belowLimit(): array
    {
        return ['nol' => [0.0], 'kecil' => [0.01], 'Rp0,50' => [0.5], 'Rp1' => [1.0], 'Rp1,005' => [3 * 0.335], 'Rp2,675' => [2.675],
            'Rp4.110,89' => [4110.89], 'Rp999.999,99' => [999999.99], 'Rp999.999.999.999,99' => [999999999999.99],
            'Rp999.999.999.999,995' => [999999999999.995], 'negatif' => [-2.675], 'kecil ilmiah' => [1.0E-7], 'tepat di bawah ambang' => [999999999999.9999]];
    }

    /** Below 1e12 the text is byte-identical to what PDO sent for the float before (legacy). */
    #[DataProvider('belowLimit')]
    public function test_below_one_trillion_the_legacy_text_is_kept(float $value): void
    {
        $this->assertSame((string) $value, DecimalColumnParam::fromFloat($value));
    }

    public static function fromLimit(): array
    {
        return [
            'tepat Rp1 T' => [1e12, '1000000000000.0'],
            'Rp1 T + 0,01' => [1000000000000.01, '1000000000000.01'],
            'Rp1 T + 0,02' => [1000000000000.02, '1000000000000.02'],
            'Rp1 T + 0,005' => [1000000000000.005, '1000000000000.005'],
            'Rp1.234.567.890.123,45' => [1234567890123.45, '1234567890123.45'],
            'Rp1.234.567.890.123,455' => [1234567890123.455, '1234567890123.455'],
            'Rp9.999.999.999.999,99' => [9999999999999.99, '9999999999999.99'],
            'negatif besar' => [-1000000000000.015, '-1000000000000.015'],
            'notasi ilmiah' => [1.0E+25, '1.0E+25'],
        ];
    }

    #[DataProvider('fromLimit')]
    public function test_from_one_trillion_the_shortest_round_trip_text_is_used(float $value, string $expected): void
    {
        $text = DecimalColumnParam::fromFloat($value);

        $this->assertSame($expected, $text);
        $this->assertSame($value, (float) $text, 'teks round-trip ke float yang sama (tidak mengubah nilai)');
    }

    public function test_integers_are_returned_unchanged(): void
    {
        $this->assertSame(4720001, DecimalColumnParam::fromFloat(4720001));
        $this->assertSame(0, DecimalColumnParam::fromFloat(0));
    }

    public static function nonFinite(): array
    {
        return ['NaN' => [NAN], 'INF' => [INF], '-INF' => [-INF]];
    }

    #[DataProvider('nonFinite')]
    public function test_non_finite_values_are_rejected_not_converted(float $value): void
    {
        $this->expectException(InvalidArgumentException::class);
        DecimalColumnParam::fromFloat($value);
    }
}
