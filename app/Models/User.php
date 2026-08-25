<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable(['name', 'email', 'password', 'role', 'phone', 'institution', 'address'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    // Role Constants
    public const ROLE_CUSTOMER = 'customer';
    public const ROLE_STAFF_DPB = 'staff_dpb';
    public const ROLE_KETUA_DPB = 'ketua_dpb';
    public const ROLE_STAFF_PPC = 'staff_ppc';
    public const ROLE_KETUA_PPC = 'ketua_ppc';
    public const ROLE_STAFF_LOGISTIK = 'staff_logistik';
    public const ROLE_KETUA_LOGISTIK = 'ketua_logistik';
    public const ROLE_STAFF_FINANCE = 'staff_finance';
    public const ROLE_KETUA_FINANCE = 'ketua_finance';

    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function inquiries()
    {
        return $this->hasMany(Inquiry::class, 'customer_id');
    }

    public function serviceRequests()
    {
        return $this->hasMany(ServiceRequest::class);
    }
}
