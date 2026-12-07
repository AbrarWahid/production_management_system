<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 9 · Checkpoint 2D (approved): one invoice per Job Sheet and one receipt per invoice,
 * matching JobSheet::invoice() and Invoice::receipt() (hasOne). Defence in depth behind the row
 * locks in FinanceInvoiceController / FinanceReceiptController.
 *
 * Non-destructive: aborts with a clear message if duplicates exist; never deletes or merges data.
 * Not to be run on the development or production PostgreSQL without further approval.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['invoices' => 'job_sheet_id', 'receipts' => 'invoice_id'] as $table => $column) {
            $duplicates = DB::table($table)->select($column)->groupBy($column)->havingRaw('count(*) > 1')->pluck($column);
            if ($duplicates->isNotEmpty()) {
                throw new RuntimeException("Duplikat {$table}.{$column} ditemukan ({$duplicates->implode(', ')}). Rekonsiliasi lewat proses Finance sebelum migrasi; data tidak diubah.");
            }
        }

        Schema::table('invoices', function (Blueprint $table) {
            $table->unique('job_sheet_id', 'invoices_job_sheet_id_unique');
        });

        Schema::table('receipts', function (Blueprint $table) {
            $table->unique('invoice_id', 'receipts_invoice_id_unique');
        });
    }

    public function down(): void
    {
        Schema::table('receipts', function (Blueprint $table) {
            $table->dropUnique('receipts_invoice_id_unique');
        });

        Schema::table('invoices', function (Blueprint $table) {
            $table->dropUnique('invoices_job_sheet_id_unique');
        });
    }
};
