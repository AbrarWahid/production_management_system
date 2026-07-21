<?php

namespace App\Http\Controllers;

use App\Models\Inquiry;
use App\Models\Vendor;
use App\Models\VendorQuotation;
use Illuminate\Http\Request;
use Inertia\Inertia;

class UpmInquiryController extends Controller
{
    public function index()
    {
        $inquiries = Inquiry::with('customer')->latest()->get();
        return Inertia::render('UPM/Inquiries/Index', [
            'inquiries' => $inquiries
        ]);
    }

    public function show(Inquiry $inquiry)
    {
        $inquiry->load('customer');
        $vendors = Vendor::orderBy('name')->get();

        return Inertia::render('UPM/Inquiries/Show', [
            'inquiry' => $inquiry,
            'vendors' => $vendors
        ]);
    }

    public function updateFeasibility(Request $request, Inquiry $inquiry)
    {
        $validated = $request->validate([
            'feasibility_status' => 'required|in:feasible_inhouse,feasible_outhouse,rejected',
            'vendor_id' => 'required_if:feasibility_status,feasible_outhouse|nullable|exists:vendors,id'
        ]);

        $inquiry->update([
            'feasibility_status' => $validated['feasibility_status']
        ]);

        // Jika Outhouse, otomatis buat record permintaan penawaran ke Vendor
        if ($validated['feasibility_status'] === 'feasible_outhouse' && $validated['vendor_id']) {
            VendorQuotation::firstOrCreate([
                'inquiry_id' => $inquiry->id,
                'vendor_id' => $validated['vendor_id']
            ]);
        }

        return redirect()->route('upm.inquiries.index')->with('status', 'Status kelayakan Inquiry berhasil diperbarui.');
    }
}
