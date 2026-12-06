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
        'up',
        'date',
        'products',
        'sub_total',
        'down_payment',
        'discount',
        'dpp',
        'tax_ppn',
        'shipping_cost',
        'grand_total',
        'remarks',
        'payment_method_preference',
        'dp_proof_path',
        'payment_proof_path',
    ];

    protected $casts = [
        'products' => 'array',
        'sub_total' => 'decimal:2',
        'down_payment' => 'decimal:2',
        'discount' => 'decimal:2',
        'dpp' => 'decimal:2',
        'tax_ppn' => 'decimal:2',
        'shipping_cost' => 'decimal:2',
        'grand_total' => 'decimal:2',
    ];

    public function jobSheet()
    {
        return $this->belongsTo(JobSheet::class);
    }

    public function receipt()
    {
        return $this->hasOne(Receipt::class);
    }
}
