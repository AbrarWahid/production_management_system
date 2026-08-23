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
        Schema::table('job_sheets', function (Blueprint $table) {
            $table->string('pic')->nullable()->after('po_id');
            $table->date('delivery_date')->nullable()->after('pic');
            $table->text('details')->nullable()->after('delivery_date');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('job_sheets', function (Blueprint $table) {
            $table->dropColumn(['pic', 'delivery_date', 'details']);
        });
    }
};
