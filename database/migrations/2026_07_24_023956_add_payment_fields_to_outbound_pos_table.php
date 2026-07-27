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
        Schema::table('outbound_pos', function (Blueprint $table) {
            $table->decimal('amount', 15, 2)->default(0)->after('status');
            $table->enum('payment_status', ['unpaid', 'paid'])->default('unpaid')->after('amount');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('outbound_pos', function (Blueprint $table) {
            $table->dropColumn(['amount', 'payment_status']);
        });
    }
};
