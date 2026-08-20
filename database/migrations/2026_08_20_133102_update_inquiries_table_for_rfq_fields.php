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
            $table->string('document_number')->unique()->nullable()->after('id');
            $table->integer('quantity')->default(1)->after('request_type');
            $table->decimal('weight', 8, 2)->nullable()->after('quantity');
            $table->date('target_delivery')->nullable()->after('weight');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        //
    }
};
