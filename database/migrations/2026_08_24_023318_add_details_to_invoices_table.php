<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            $table->string('up')->nullable()->after('amount');
            $table->date('date')->nullable()->after('up');
            $table->json('products')->nullable()->after('date');
            
            // Financial fields
            $table->decimal('sub_total', 15, 2)->default(0)->after('products');
            $table->decimal('down_payment', 15, 2)->default(0)->after('sub_total');
            $table->decimal('discount', 15, 2)->default(0)->after('down_payment');
            $table->decimal('dpp', 15, 2)->default(0)->after('discount');
            $table->decimal('tax_ppn', 15, 2)->default(0)->after('dpp');
            $table->decimal('shipping_cost', 15, 2)->default(0)->after('tax_ppn');
            $table->decimal('grand_total', 15, 2)->default(0)->after('shipping_cost');
            $table->text('remarks')->nullable()->after('grand_total');
        });
    }

    public function down(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            $table->dropColumn([
                'up',
                'date',
                'products',
                'sub_total',
                'down_payment',
                'discount',
                'dpp',
                'tax_ppn',
                'shipping_cost',
                'grand_total',
                'remarks'
            ]);
        });
    }
};
