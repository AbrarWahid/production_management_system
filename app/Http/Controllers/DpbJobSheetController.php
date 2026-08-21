<?php

namespace App\Http\Controllers;

use App\Models\JobSheet;
use App\Models\PurchaseOrder;
use Illuminate\Http\Request;
use Inertia\Inertia;

class DpbJobSheetController extends Controller
{
    public function index()
    {
        // PO yang belum punya Job Sheet
        $pendingPOs = PurchaseOrder::with('quotation.inquiry.customer')
            ->doesntHave('jobSheet')
            ->latest()
            ->get();

        // Job Sheet yang sudah terbit
        $jobSheets = JobSheet::with('purchaseOrder.quotation.inquiry.customer')
            ->latest()
            ->get();

        return Inertia::render('DPB/JobSheets/Index', [
            'pendingPOs' => $pendingPOs,
            'jobSheets' => $jobSheets
        ]);
    }

    public function create(PurchaseOrder $purchaseOrder)
    {
        $purchaseOrder->load('quotation.inquiry.customer');
        
        return Inertia::render('DPB/JobSheets/Create', [
            'purchaseOrder' => $purchaseOrder
        ]);
    }

    public function store(Request $request, PurchaseOrder $purchaseOrder)
    {
        $validated = $request->validate([
            'job_sheet_number' => 'required|string|unique:job_sheets,job_sheet_number|max:255',
        ]);

        $purchaseOrder->load('quotation.inquiry');
        $inquiry = $purchaseOrder->quotation->inquiry;
        
        // Ekstrak tipe eksekusi dari feasibility_status inquiry (feasible_inhouse -> inhouse)
        $executionType = str_replace('feasible_', '', $inquiry->feasibility_status);

        $purchaseOrder->jobSheet()->create([
            'job_sheet_number' => $validated['job_sheet_number'],
            'execution_type' => $executionType,
            'status' => 'pending',
        ]);

        return redirect()->route('dpb.job-sheets.index')->with('status', 'Job Sheet berhasil diregistrasi.');
    }

    public function edit(JobSheet $jobSheet)
    {
        if ($jobSheet->status !== 'pending') {
            return redirect()->route('dpb.job-sheets.index')->with('error', 'Job Sheet yang sudah diproses tidak dapat diubah.');
        }

        $jobSheet->load('purchaseOrder.quotation.inquiry.customer');
        return Inertia::render('DPB/JobSheets/Edit', [
            'jobSheet' => $jobSheet
        ]);
    }

    public function update(Request $request, JobSheet $jobSheet)
    {
        if ($jobSheet->status !== 'pending') {
            return redirect()->route('dpb.job-sheets.index')->with('error', 'Job Sheet yang sudah diproses tidak dapat diubah.');
        }

        $validated = $request->validate([
            'job_sheet_number' => 'required|string|max:255|unique:job_sheets,job_sheet_number,' . $jobSheet->id,
        ]);

        $jobSheet->update([
            'job_sheet_number' => $validated['job_sheet_number'],
        ]);

        return redirect()->route('dpb.job-sheets.index')->with('status', 'Nomor Job Sheet berhasil diperbarui.');
    }

    public function destroy(JobSheet $jobSheet)
    {
        if (auth()->user()->role !== \App\Models\User::ROLE_KETUA_DPB) {
            abort(403, 'Hanya Ketua DPB yang dapat menghapus Job Sheet.');
        }

        if ($jobSheet->status !== 'pending') {
            return back()->with('error', 'Hanya Job Sheet dengan status Pending yang dapat dihapus.');
        }

        $jobSheet->delete();

        return redirect()->route('dpb.job-sheets.index')->with('status', 'Job Sheet berhasil dihapus secara permanen.');
    }
}
