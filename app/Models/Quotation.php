<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Quotation extends Model
{
    protected $fillable = [
        'inquiry_id',
        'calculation_details',
        'total_amount',
        'status',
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
