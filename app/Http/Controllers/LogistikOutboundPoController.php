<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

use App\Models\JobSheet;
use App\Models\OutboundPo;
use App\Models\Vendor;
use Inertia\Inertia;

class LogistikOutboundPoController extends Controller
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

        return Inertia::render('Logistik/OutboundPos/Index', [
            'pendingJobSheets' => $pendingJobSheets,
            'outboundPos' => $outboundPos
        ]);
    }

    public function create(JobSheet $jobSheet)
    {
        $jobSheet->load('purchaseOrder.quotation.inquiry.customer');
        
        $inquiryId = $jobSheet->purchaseOrder->quotation->inquiry_id;
        $vendorQuotation = \App\Models\VendorQuotation::where('inquiry_id', $inquiryId)->first();
        $selectedVendor = $vendorQuotation ? \App\Models\Vendor::find($vendorQuotation->vendor_id) : null;
        
        $vendors = Vendor::all();

        return Inertia::render('Logistik/OutboundPos/Create', [
            'jobSheet' => $jobSheet,
            'vendors' => $vendors,
            'selectedVendor' => $selectedVendor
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

        return redirect()->route('logistik.outbound-pos.index')->with('status', 'Outbound PO berhasil dikirim ke Vendor.');
    }

    public function edit(OutboundPo $outboundPo)
    {
        $outboundPo->load('jobSheet.purchaseOrder.quotation.inquiry.customer', 'vendor');
        
        return Inertia::render('Logistik/OutboundPos/Edit', [
            'outboundPo' => $outboundPo,
            'selectedVendor' => $outboundPo->vendor,
        ]);
    }

    public function update(Request $request, OutboundPo $outboundPo)
    {
        $validated = $request->validate([
            'po_number' => 'required|string|max:255|unique:outbound_pos,po_number,' . $outboundPo->id,
            'amount' => 'required|numeric|min:0',
        ]);

        $outboundPo->update([
            'po_number' => $validated['po_number'],
            'amount' => $validated['amount'],
        ]);

        return redirect()->route('logistik.outbound-pos.index')->with('status', 'Outbound PO berhasil diperbarui.');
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
