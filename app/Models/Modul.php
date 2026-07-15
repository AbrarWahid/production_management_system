<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Modul extends Model
{
    protected $fillable = [
        'judul',
        'program_studi',
        'deskripsi',
        'file_pdf'
    ];
}