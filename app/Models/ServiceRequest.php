<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ServiceRequest extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'request_type',
        'title',
        'description',
        'document_path',
        'status',
        'expected_date',
    ];

    protected $casts = [
        'expected_date' => 'date',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function productionOrder()
    {
        return $this->hasOne(ProductionOrder::class, 'request_id');
    }

    public function trainingProgram()
    {
        return $this->hasOne(TrainingProgram::class, 'request_id');
    }
}
