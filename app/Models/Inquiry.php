<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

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
