<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

class Inquiry extends Model
{
    protected $fillable = [
        'customer_id',
        'document_number',
        'request_type',
        'quantity',
        'weight',
        'target_delivery',
        'details',
        'attachment_path',
        'description',
        'feasibility_status',
        'vendor_id',
        'sifat_pesanan',
        'jenis_pesanan',
        'dasar_pesanan',
        'status_gambar_kerja',
        'no_gambar',
        'contoh_benda_jadi',
    ];

    protected $casts = [
        'details' => 'array',
    ];

    protected static function boot()
    {
        parent::boot();

        static::creating(function ($inquiry) {
            if (empty($inquiry->document_number)) {
                $inquiry->document_number = self::generateDocumentNumber();
            }
        });
    }

    /** CP11E (E2): attempts per request when a concurrent request committed the same RFQ number first. */
    public const DOCUMENT_NUMBER_ATTEMPTS = 5;

    /**
     * Runs $create (an insert that lets the `creating` hook allocate the RFQ number) in its own savepoint/transaction.
     * The unique index on document_number arbitrates concurrent allocations across customers: a competing insert waits
     * for the first one to commit and then fails. Only that violation is retried, with a fresh read of the latest
     * number; the format, sequence rule and numbering after deletion are unchanged. Any other error is rethrown.
     */
    public static function createWithDocumentNumber(callable $create): self
    {
        for ($attempt = 1; ; $attempt++) {
            try {
                return DB::transaction($create);
            } catch (QueryException $e) {
                if ($attempt >= self::DOCUMENT_NUMBER_ATTEMPTS || ! self::isDocumentNumberConflict($e)) {
                    throw $e;
                }
            }
        }
    }

    private static function isDocumentNumberConflict(QueryException $e): bool
    {
        $state = $e->errorInfo[0] ?? null;

        return ($state === '23505' && str_contains($e->getMessage(), '"inquiries_document_number_unique"'))
            || ($state === '23000' && str_contains($e->getMessage(), 'UNIQUE constraint failed: inquiries.document_number'));
    }

    public static function generateDocumentNumber(): string
    {
        $year = date('y');
        $prefix = "RFQ{$year}.";

        $lastInquiry = self::where('document_number', 'like', "{$prefix}%")
            ->orderBy('id', 'desc')
            ->lockForUpdate()
            ->first();

        $nextNumber = 1;
        if ($lastInquiry && $lastInquiry->document_number) {
            $parts = explode('.', $lastInquiry->document_number);
            if (count($parts) === 2) {
                $nextNumber = intval($parts[1]) + 1;
            }
        }

        return $prefix . str_pad($nextNumber, 4, '0', STR_PAD_LEFT);
    }

    public function customer()
    {
        return $this->belongsTo(User::class, 'customer_id');
    }

    public function quotation()
    {
        return $this->hasOne(Quotation::class);
    }
}
