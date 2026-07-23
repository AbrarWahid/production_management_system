<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PurchaseOrder extends Model
{
    protected $fillable = [
        'quotation_id',
        'po_number',
        'document_path',
        'issued_date',
    ];

    public function quotation()
    {
        return $this->belongsTo(Quotation::class);
    }

    public function jobSheet()
    {
        return $this->hasOne(JobSheet::class, 'po_id');
    }
}
