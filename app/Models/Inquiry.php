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
        'description',
        'feasibility_status',
        'sifat_pesanan',
        'jenis_pesanan',
        'dasar_pesanan',
        'status_gambar_kerja',
        'contoh_benda_jadi',
        'no_gambar',
    ];

    public function customer()
    {
        return $this->belongsTo(User::class, 'customer_id');
    }

    public function quotation()
    {
        return $this->hasOne(Quotation::class);
    }
}
