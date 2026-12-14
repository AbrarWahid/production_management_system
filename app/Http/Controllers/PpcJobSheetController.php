<?php

namespace App\Http\Controllers;

use App\Models\JobSheet;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class PpcJobSheetController extends Controller
{
    public function index()
    {
        $jobSheets = JobSheet::with('purchaseOrder.quotation.inquiry.customer')
            ->where('execution_type', 'inhouse')
            ->latest()
            ->get();

        return Inertia::render('PPC/JobSheets/Index', [
            'jobSheets' => $jobSheets
        ]);
    }

    public function print(JobSheet $jobSheet, Request $request)
    {
        $jobSheet->load(['purchaseOrder.quotation.inquiry.customer']);
        return Inertia::render('PPC/JobSheets/Print', [
            'jobSheet' => $jobSheet
        ]);
    }

    /** Approved R3 matrix (Checkpoint 3B): the only operational transitions. `completed` is terminal. */
    public const TRANSITIONS = ['pending' => 'in_progress', 'in_progress' => 'completed'];

    public function updateStatus(Request $request, JobSheet $jobSheet)
    {
        $validated = $request->validate([
            'status' => 'required|in:pending,in_progress,completed',
            // Mandatory optimistic-concurrency token: the status the user saw when acting.
            'from' => 'required|in:pending,in_progress,completed',
        ]);

        DB::transaction(function () use ($jobSheet, $validated) {
            $locked = JobSheet::whereKey($jobSheet->getKey())->lockForUpdate()->firstOrFail();

            // Outhouse Job Sheets follow the Logistik vendor flow and are never shown on the PPC Kanban.
            if ($locked->execution_type !== 'inhouse') {
                throw ValidationException::withMessages(['status' => 'Job Sheet outhouse dikelola melalui PO Vendor di modul Logistik.']);
            }

            if ($locked->status !== $validated['from']) {
                throw ValidationException::withMessages(['status' => 'Status Job Sheet sudah berubah oleh pengguna lain. Muat ulang halaman.']);
            }

            if ($locked->status === 'completed') {
                throw ValidationException::withMessages(['status' => 'Job Sheet yang sudah selesai tidak dapat diubah kembali.']);
            }

            if ((self::TRANSITIONS[$locked->status] ?? null) !== $validated['status']) {
                throw ValidationException::withMessages(['status' => 'Perubahan status tidak sesuai alur produksi (Menunggu → Sedang Diproduksi → Selesai).']);
            }

            $locked->update([
                'status' => $validated['status']
            ]);
        });

        return redirect()->back()->with('status', 'Status produksi berhasil diperbarui.');
    }
}
