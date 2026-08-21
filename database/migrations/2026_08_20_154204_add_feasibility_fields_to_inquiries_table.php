<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('inquiries', function (Blueprint $table) {
            $table->string('sifat_pesanan')->nullable()->after('feasibility_status');
            $table->string('jenis_pesanan')->nullable()->after('sifat_pesanan');
            $table->string('dasar_pesanan')->nullable()->after('jenis_pesanan');
            $table->string('status_gambar_kerja')->nullable()->after('dasar_pesanan');
            $table->string('contoh_benda_jadi')->nullable()->after('status_gambar_kerja');
            $table->string('no_gambar')->nullable()->after('contoh_benda_jadi');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('inquiries', function (Blueprint $table) {
            $table->dropColumn([
                'sifat_pesanan',
                'jenis_pesanan',
                'dasar_pesanan',
                'status_gambar_kerja',
                'contoh_benda_jadi',
                'no_gambar',
            ]);
        });
    }
};
