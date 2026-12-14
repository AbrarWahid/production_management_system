<?php

namespace Tests\Feature;

use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;

class E2EBaselineSeederGuardTest extends TestCase
{
    public function test_seeder_refuses_databases_other_than_e2e_or_memory(): void
    {
        $decoy = sys_get_temp_dir().'/pms-decoy-'.bin2hex(random_bytes(6)).'.sqlite';
        touch($decoy);

        config(['database.connections.sqlite.database' => $decoy]);
        DB::purge('sqlite');

        try {
            $this->expectException(RuntimeException::class);
            (new E2EBaselineSeeder)->run();
        } finally {
            DB::purge('sqlite');
            $this->assertSame(0, filesize($decoy), 'Seeder tidak boleh menulis apa pun ke database yang ditolak.');
            @unlink($decoy);
        }
    }
}
