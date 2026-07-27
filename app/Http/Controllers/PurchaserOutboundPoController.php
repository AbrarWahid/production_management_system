<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

use App\Models\JobSheet;
use App\Models\OutboundPo;
use App\Models\Vendor;
use Inertia\Inertia;

class PurchaserOutboundPoController extends Controller
{
    public function index()
    {
        $pendingJobSheets = JobSheet::with('purchaseOrder.quotation.inquiry.customer')
            ->where('execution_type', 'outhouse')
            ->doesntHave('outboundPo')
            ->latest()
            ->get();

        $outboundPos = OutboundPo::with(['jobSheet.purchaseOrder.quotation.inquiry.customer', 'vendor'])
            ->latest()
            ->get();

        return Inertia::render('Purchaser/OutboundPos/Index', [
            'pendingJobSheets' => $pendingJobSheets,
            'outboundPos' => $outboundPos
        ]);
    }

    public function create(JobSheet $jobSheet)
    {
        $jobSheet->load('purchaseOrder.quotation.inquiry.customer');
        $vendors = Vendor::all();

        return Inertia::render('Purchaser/OutboundPos/Create', [
            'jobSheet' => $jobSheet,
            'vendors' => $vendors
        ]);
    }

    public function store(Request $request, JobSheet $jobSheet)
    {
        $validated = $request->validate([
            'vendor_id' => 'required|exists:vendors,id',
            'po_number' => 'required|string|unique:outbound_pos,po_number|max:255',
            'amount' => 'required|numeric|min:0',
        ]);

        $jobSheet->outboundPo()->create([
            'vendor_id' => $validated['vendor_id'],
            'po_number' => $validated['po_number'],
            'amount' => $validated['amount'],
            'status' => 'pending',
        ]);

        return redirect()->route('purchaser.outbound-pos.index')->with('status', 'Outbound PO berhasil dikirim ke Vendor.');
    }

    public function updateStatus(Request $request, OutboundPo $outboundPo)
    {
        $validated = $request->validate([
            'status' => 'required|in:pending,completed'
        ]);

        $outboundPo->update([
            'status' => $validated['status']
        ]);

        if ($validated['status'] === 'completed') {
            $outboundPo->jobSheet()->update(['status' => 'completed']);
        }

        return redirect()->back()->with('status', 'Status Vendor PO berhasil diperbarui.');
    }
}
