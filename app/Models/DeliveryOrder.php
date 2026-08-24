<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DeliveryOrder extends Model
{
    protected $fillable = [
        'job_sheet_id',
        'do_number',
        'delivery_date',
        'status',
        'quantity',
        'description',
        'forwarding_instructions',
    ];

    public function jobSheet()
    {
        return $this->belongsTo(JobSheet::class);
    }
}
