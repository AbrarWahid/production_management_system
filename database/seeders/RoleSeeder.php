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
                'role' => 'customer',
            ],
            [
                'name' => 'UPM Planner',
                'email' => 'upm@polman.com',
                'role' => 'upm',
            ],
            [
                'name' => 'Division Operator',
                'email' => 'division@polman.com',
                'role' => 'division',
            ],
            [
                'name' => 'Purchaser Logistik',
                'email' => 'purchaser@polman.com',
                'role' => 'purchaser',
            ],
            [
                'name' => 'Finance Accounting',
                'email' => 'finance@polman.com',
                'role' => 'finance',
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
