<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class OutboundPo extends Model
{
    protected $fillable = [
        'job_sheet_id',
        'vendor_id',
        'po_number',
        'status',
        'amount',
        'payment_status',
    ];

    public function jobSheet()
    {
        return $this->belongsTo(JobSheet::class);
    }

    public function vendor()
    {
        return $this->belongsTo(Vendor::class);
    }
}
