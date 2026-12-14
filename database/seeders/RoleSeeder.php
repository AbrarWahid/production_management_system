<?php

namespace Database\Seeders;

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
        if (! app()->environment(['local', 'testing'])) {
            throw new \RuntimeException('Demo accounts may only be seeded locally or in testing.');
        }

        $password = config('demo.seed_password');
        if (! is_string($password) || strlen($password) < 16) {
            throw new \RuntimeException('Set DEMO_SEED_PASSWORD to a unique value of at least 16 characters before seeding.');
        }

        $roles = [
            [
                'name' => 'Customer',
                'email' => 'customer@example.test',
                'role' => User::ROLE_CUSTOMER,
            ],
            [
                'name' => 'Staff DPB',
                'email' => 'staff.dpb@example.test',
                'role' => User::ROLE_STAFF_DPB,
            ],
            [
                'name' => 'Ketua DPB',
                'email' => 'ketua.dpb@example.test',
                'role' => User::ROLE_KETUA_DPB,
            ],
            [
                'name' => 'Staff PPC Jurusan',
                'email' => 'staff.ppc@example.test',
                'role' => User::ROLE_STAFF_PPC,
            ],
            [
                'name' => 'Ketua PPC Jurusan',
                'email' => 'ketua.ppc@example.test',
                'role' => User::ROLE_KETUA_PPC,
            ],
            [
                'name' => 'Staff UPT Logistik',
                'email' => 'staff.logistik@example.test',
                'role' => User::ROLE_STAFF_LOGISTIK,
            ],
            [
                'name' => 'Ketua UPT Logistik',
                'email' => 'ketua.logistik@example.test',
                'role' => User::ROLE_KETUA_LOGISTIK,
            ],
            [
                'name' => 'Staff Finance',
                'email' => 'staff.finance@example.test',
                'role' => User::ROLE_STAFF_FINANCE,
            ],
            [
                'name' => 'Ketua Finance',
                'email' => 'ketua.finance@example.test',
                'role' => User::ROLE_KETUA_FINANCE,
            ],
        ];

        foreach ($roles as $roleData) {
            User::firstOrCreate(
                ['email' => $roleData['email']],
                [
                    'name' => $roleData['name'],
                    'password' => Hash::make($password),
                    'role' => $roleData['role'],
                ]
            );
        }
    }
}
