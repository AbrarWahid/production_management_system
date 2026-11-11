<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Quotation extends Model
{
    protected $fillable = [
        'inquiry_id',
        'quotation_number',
        'products',
        'notes',
        'payment_terms',
        'total_amount',
        'status',
        'rejection_reason',
    ];

    protected $casts = [
        'products' => 'array',
        'total_amount' => 'decimal:2',
    ];

    public function inquiry()
    {
        return $this->belongsTo(Inquiry::class);
    }

    public function purchaseOrder()
    {
        return $this->hasOne(PurchaseOrder::class);
    }
}
