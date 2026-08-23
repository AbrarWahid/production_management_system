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
        Schema::table('quotations', function (Blueprint $table) {
            $table->dropColumn('calculation_details');
            
            $table->string('quotation_number')->after('inquiry_id')->unique()->nullable();
            $table->json('products')->after('quotation_number')->nullable();
            $table->text('notes')->after('total_amount')->nullable();
            $table->text('payment_terms')->after('notes')->nullable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('quotations', function (Blueprint $table) {
            $table->dropColumn(['quotation_number', 'products', 'notes', 'payment_terms']);
            $table->text('calculation_details')->nullable()->after('inquiry_id');
        });
    }
};
