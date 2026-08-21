<?php

namespace App\Http\Controllers;

use App\Models\Inquiry;
use App\Models\Quotation;
use Illuminate\Http\Request;
use Inertia\Inertia;

class DpbQuotationController extends Controller
{
    public function index()
    {
        // Ambil inquiry yang sudah feasible tapi belum punya quotation
        $inquiries = Inquiry::with('customer')
            ->whereIn('feasibility_status', ['feasible_inhouse', 'feasible_outhouse'])
            ->doesntHave('quotation')
            ->latest()
            ->get();

        // Ambil quotation yang sudah dibuat (untuk history)
        $quotations = Quotation::with('inquiry.customer')->latest()->get();

        return Inertia::render('DPB/Quotations/Index', [
            'inquiries' => $inquiries,
            'quotations' => $quotations
        ]);
    }

    public function create(Inquiry $inquiry)
    {
        $inquiry->load('customer');
        return Inertia::render('DPB/Quotations/Create', [
            'inquiry' => $inquiry
        ]);
    }

    public function store(Request $request, Inquiry $inquiry)
    {
        $validated = $request->validate([
            'calculation_details' => 'required|string',
            'total_amount' => 'required|numeric|min:0',
        ]);

        $inquiry->quotation()->create([
            'calculation_details' => $validated['calculation_details'],
            'total_amount' => $validated['total_amount'],
            'status' => 'pending_customer_approval',
        ]);

        return redirect()->route('dpb.quotations.index')->with('status', 'Quotation berhasil dikirim ke Customer.');
    }

    public function edit(Quotation $quotation)
    {
        if ($quotation->status !== 'pending_customer_approval') {
            return redirect()->route('dpb.quotations.index')->with('error', 'Quotation yang sudah direspon tidak dapat diubah.');
        }

        $quotation->load('inquiry.customer');
        return Inertia::render('DPB/Quotations/Edit', [
            'quotation' => $quotation
        ]);
    }

    public function update(Request $request, Quotation $quotation)
    {
        if ($quotation->status !== 'pending_customer_approval') {
            return redirect()->route('dpb.quotations.index')->with('error', 'Quotation yang sudah direspon tidak dapat diubah.');
        }

        $validated = $request->validate([
            'calculation_details' => 'required|string',
            'total_amount' => 'required|numeric|min:0',
        ]);

        $quotation->update([
            'calculation_details' => $validated['calculation_details'],
            'total_amount' => $validated['total_amount'],
        ]);

        return redirect()->route('dpb.quotations.index')->with('status', 'Quotation berhasil diperbarui.');
    }

    public function destroy(Quotation $quotation)
    {
        if (auth()->user()->role !== \App\Models\User::ROLE_KETUA_DPB) {
            abort(403, 'Hanya Ketua DPB yang dapat menghapus Quotation.');
        }

        if ($quotation->status !== 'pending_customer_approval') {
            return back()->with('error', 'Hanya Quotation dengan status Pending yang dapat dihapus.');
        }

        $quotation->delete();

        return redirect()->route('dpb.quotations.index')->with('status', 'Quotation berhasil dihapus secara permanen.');
    }
}
