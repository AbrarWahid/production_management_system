<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class JobSheet extends Model
{
    protected $fillable = [
        'po_id',
        'job_sheet_number',
        'execution_type',
        'status',
        'pic',
        'delivery_date',
        'details',
    ];

    public function purchaseOrder()
    {
        return $this->belongsTo(PurchaseOrder::class, 'po_id');
    }

    public function outboundPo()
    {
        return $this->hasOne(OutboundPo::class);
    }

    public function invoice()
    {
        return $this->hasOne(Invoice::class);
    }

    public function deliveryOrder()
    {
        return $this->hasOne(DeliveryOrder::class);
    }
}
