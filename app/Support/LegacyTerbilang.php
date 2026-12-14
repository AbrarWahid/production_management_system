<?php

namespace App\Support;

/**
 * Exact PHP twin of terbilang() + toTitleCase() in resources/js/Pages/Finance/Receipts/Create.jsx,
 * which produces the official receipt "Uang Sejumlah" text. Output is byte-identical for integer
 * amounts 1 … 999.999.999.999.999 (including the legacy double space, e.g. "Dua Puluh  Juta").
 *
 * The legacy browser code cannot represent other amounts (decimals print "Undefined", values below 1
 * throw, 0 gives an empty string), so text() returns null for them and the caller keeps the existing
 * behaviour until Finance decides the official format.
 */
final class LegacyTerbilang
{
    private const WORDS = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];

    public static function text(float $amount): ?string
    {
        if (! is_finite($amount) || $amount < 1 || $amount >= 1e15 || floor($amount) !== $amount) {
            return null;
        }

        return self::titleCase(self::words((int) $amount)).' Rupiah';
    }

    private static function words(int $n): string
    {
        return match (true) {
            $n < 12 => self::WORDS[$n],
            $n < 20 => self::words($n - 10).' belas',
            $n < 100 => self::words(intdiv($n, 10)).' puluh '.self::words($n % 10),
            $n < 200 => 'seratus '.self::words($n - 100),
            $n < 1000 => self::words(intdiv($n, 100)).' ratus '.self::words($n % 100),
            $n < 2000 => 'seribu '.self::words($n - 1000),
            $n < 1000000 => self::words(intdiv($n, 1000)).' ribu '.self::words($n % 1000),
            $n < 1000000000 => self::words(intdiv($n, 1000000)).' juta '.self::words($n % 1000000),
            $n < 1000000000000 => self::words(intdiv($n, 1000000000)).' milyar '.self::words($n % 1000000000),
            $n < 1000000000000000 => self::words(intdiv($n, 1000000000000)).' triliun '.self::words($n % 1000000000000),
            default => '',
        };
    }

    /** JS: str.replace(/\w\S*\/g, t => t[0].toUpperCase() + t.slice(1).toLowerCase()).trim() */
    private static function titleCase(string $text): string
    {
        return trim(preg_replace_callback('/\w\S*/', fn ($m) => strtoupper($m[0][0]).strtolower(substr($m[0], 1)), $text));
    }
}
