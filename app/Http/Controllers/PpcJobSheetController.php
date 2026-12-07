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

    public function updateStatus(Request $request, JobSheet $jobSheet)
    {
        $validated = $request->validate([
            'status' => 'required|in:pending,in_progress,completed',
            // Optional optimistic-concurrency token: the status the user saw when acting (sent by the Kanban).
            'from' => 'nullable|in:pending,in_progress,completed',
        ]);

        // R3 Category A: lock the row and re-read it so concurrent or stale requests cannot overwrite each other.
        // The transition matrix itself is unchanged (pending business decision, see phase-9-checkpoint-3-r3-ppc.md).
        DB::transaction(function () use ($jobSheet, $validated) {
            $locked = JobSheet::whereKey($jobSheet->getKey())->lockForUpdate()->firstOrFail();

            // Outhouse Job Sheets follow the Logistik vendor flow and are never shown on the PPC Kanban.
            if ($locked->execution_type !== 'inhouse') {
                throw ValidationException::withMessages(['status' => 'Job Sheet outhouse dikelola melalui PO Vendor di modul Logistik.']);
            }

            if (isset($validated['from']) && $locked->status !== $validated['from']) {
                throw ValidationException::withMessages(['status' => 'Status Job Sheet sudah berubah oleh pengguna lain. Muat ulang halaman.']);
            }

            $locked->update([
                'status' => $validated['status']
            ]);
        });

        return redirect()->back()->with('status', 'Status produksi berhasil diperbarui.');
    }
}
