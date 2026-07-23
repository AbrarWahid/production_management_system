<?php

namespace App\Http\Controllers;

use App\Models\JobSheet;
use App\Models\PurchaseOrder;
use Illuminate\Http\Request;
use Inertia\Inertia;

class UpmJobSheetController extends Controller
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

        return Inertia::render('UPM/JobSheets/Index', [
            'pendingPOs' => $pendingPOs,
            'jobSheets' => $jobSheets
        ]);
    }

    public function create(PurchaseOrder $purchaseOrder)
    {
        $purchaseOrder->load('quotation.inquiry.customer');
        
        return Inertia::render('UPM/JobSheets/Create', [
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

        return redirect()->route('upm.job-sheets.index')->with('status', 'Job Sheet berhasil diregistrasi.');
    }
}
