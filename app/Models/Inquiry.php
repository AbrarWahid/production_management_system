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
                $year = date('y');
                $lastInquiry = self::where('document_number', 'like', "RFQ{$year}.%")->orderBy('id', 'desc')->first();
                
                if ($lastInquiry) {
                    $lastNumber = intval(substr($lastInquiry->document_number, 6));
                    $newNumber = str_pad($lastNumber + 1, 4, '0', STR_PAD_LEFT);
                } else {
                    $newNumber = '0001';
                }

                $inquiry->document_number = "RFQ{$year}.{$newNumber}";
            }
        });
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
