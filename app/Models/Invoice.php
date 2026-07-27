<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Invoice extends Model
{
    protected $fillable = [
        'job_sheet_id',
        'invoice_number',
        'amount',
        'due_date',
        'status',
    ];

    public function jobSheet()
    {
        return $this->belongsTo(JobSheet::class);
    }
}
