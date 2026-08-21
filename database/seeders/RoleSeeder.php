<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use App\Models\User;
use Illuminate\Support\Facades\Hash;

class RoleSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $roles = [
            [
                'name' => 'Customer',
                'email' => 'customer@polman.com',
                'role' => User::ROLE_CUSTOMER,
            ],
            [
                'name' => 'Staff DPB',
                'email' => 'staff.dpb@polman.com',
                'role' => User::ROLE_STAFF_DPB,
            ],
            [
                'name' => 'Ketua DPB',
                'email' => 'ketua.dpb@polman.com',
                'role' => User::ROLE_KETUA_DPB,
            ],
            [
                'name' => 'Staff PPC Jurusan',
                'email' => 'staff.ppc@polman.com',
                'role' => User::ROLE_STAFF_PPC,
            ],
            [
                'name' => 'Ketua PPC Jurusan',
                'email' => 'ketua.ppc@polman.com',
                'role' => User::ROLE_KETUA_PPC,
            ],
            [
                'name' => 'Staff UPT Logistik',
                'email' => 'staff.logistik@polman.com',
                'role' => User::ROLE_STAFF_LOGISTIK,
            ],
            [
                'name' => 'Ketua UPT Logistik',
                'email' => 'ketua.logistik@polman.com',
                'role' => User::ROLE_KETUA_LOGISTIK,
            ],
            [
                'name' => 'Staff Finance',
                'email' => 'staff.finance@polman.com',
                'role' => User::ROLE_STAFF_FINANCE,
            ],
            [
                'name' => 'Ketua Finance',
                'email' => 'ketua.finance@polman.com',
                'role' => User::ROLE_KETUA_FINANCE,
            ],
        ];

        foreach ($roles as $roleData) {
            User::updateOrCreate(
                ['email' => $roleData['email']],
                [
                    'name' => $roleData['name'],
                    'password' => Hash::make('password'),
                    'role' => $roleData['role'],
                ]
            );
        }
    }
}
