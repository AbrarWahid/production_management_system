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
        $users = [
            [
                'name' => 'Client Keren',
                'email' => 'client@polman.com',
                'password' => Hash::make('password'),
                'role' => 'client',
            ],
            [
                'name' => 'Admin PPC',
                'email' => 'admin@polman.com',
                'password' => Hash::make('password'),
                'role' => 'admin_ppc',
            ],
            [
                'name' => 'Operator Bengkel',
                'email' => 'operator@polman.com',
                'password' => Hash::make('password'),
                'role' => 'operator',
            ],
            [
                'name' => 'Instruktur Handal',
                'email' => 'instruktur@polman.com',
                'password' => Hash::make('password'),
                'role' => 'instruktur',
            ],
            [
                'name' => 'Direktur Manajemen',
                'email' => 'manajemen@polman.com',
                'password' => Hash::make('password'),
                'role' => 'manajemen',
            ],
        ];

        foreach ($users as $user) {
            User::updateOrCreate(['email' => $user['email']], $user);
        }
    }
}
