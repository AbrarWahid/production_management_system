<?php

namespace App\Http\Controllers;

use App\Models\JobSheet;
use Illuminate\Http\Request;
use Inertia\Inertia;

class DivisionJobSheetController extends Controller
{
    public function index()
    {
        $jobSheets = JobSheet::with('purchaseOrder.quotation.inquiry.customer')
            ->where('execution_type', 'inhouse')
            ->latest()
            ->get();

        return Inertia::render('Division/JobSheets/Index', [
            'jobSheets' => $jobSheets
        ]);
    }

    public function updateStatus(Request $request, JobSheet $jobSheet)
    {
        $validated = $request->validate([
            'status' => 'required|in:pending,in_progress,completed'
        ]);

        $jobSheet->update([
            'status' => $validated['status']
        ]);

        return redirect()->back()->with('status', 'Status produksi berhasil diperbarui.');
    }
}
