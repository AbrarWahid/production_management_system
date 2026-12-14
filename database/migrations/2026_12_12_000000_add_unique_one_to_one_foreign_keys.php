<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 9 · Checkpoint 12J — at most one child per parent, forever (approved business rule):
 * Inquiry → Quotation, Quotation → customer PO, PO → Job Sheet, Job Sheet → Delivery Order, Job Sheet → vendor PO.
 * Fail-closed: any duplicate or an already existing index name stops the migration before DDL; no data is changed.
 * On PostgreSQL the migration runs in one transaction (all five constraints or none); each ADD CONSTRAINT takes an
 * ACCESS EXCLUSIVE lock on its child table while the index is built (bounded by lock_timeout). Existing FKs
 * (ON DELETE RESTRICT), types, nullability and other indexes are untouched.
 */
return new class extends Migration
{
    private const CONSTRAINTS = [
        'quotations_inquiry_id_unique' => ['quotations', 'inquiry_id'],
        'purchase_orders_quotation_id_unique' => ['purchase_orders', 'quotation_id'],
        'job_sheets_po_id_unique' => ['job_sheets', 'po_id'],
        'delivery_orders_job_sheet_id_unique' => ['delivery_orders', 'job_sheet_id'],
        'outbound_pos_job_sheet_id_unique' => ['outbound_pos', 'job_sheet_id'],
    ];

    public function up(): void
    {
        foreach (self::CONSTRAINTS as $name => [$table, $column]) {
            if (! Schema::hasColumn($table, $column)) {
                throw new RuntimeException("Kolom {$table}.{$column} tidak ditemukan; schema tidak sesuai audit 12I. Migrasi dihentikan tanpa perubahan.");
            }
            if (Schema::hasIndex($table, $name)) {
                throw new RuntimeException("Index {$name} sudah ada (schema drift). Migrasi dihentikan tanpa perubahan.");
            }
            $duplicates = DB::table($table)->select($column)->groupBy($column)->havingRaw('count(*) > 1')->orderBy($column)->limit(10)->pluck($column);
            if ($duplicates->isNotEmpty()) {
                throw new RuntimeException("Duplikat {$table}.{$column} ditemukan (contoh {$column}: {$duplicates->implode(', ')}). Rekonsiliasi lewat proses bisnis sebelum migrasi; data tidak diubah.");
            }
        }

        if (DB::getDriverName() === 'pgsql') {
            DB::statement("SET LOCAL lock_timeout = '5s'");
        }

        foreach (self::CONSTRAINTS as $name => [$table, $column]) {
            Schema::table($table, fn (Blueprint $t) => $t->unique($column, $name));
        }
    }

    public function down(): void
    {
        foreach (array_reverse(self::CONSTRAINTS, true) as $name => [$table]) {
            Schema::table($table, fn (Blueprint $t) => $t->dropUnique($name));
        }
    }
};
