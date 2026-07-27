<?php

namespace App\Http\Controllers;

use App\Models\Quotation;
use Illuminate\Http\Request;
use Inertia\Inertia;

use App\Models\PurchaseOrder;
use Illuminate\Support\Str;

class CustomerQuotationController extends Controller
{
    public function index(Request $request)
    {
        $quotations = Quotation::whereHas('inquiry', function ($query) use ($request) {
            $query->where('customer_id', $request->user()->id);
        })->with('inquiry')->latest()->get();

        return Inertia::render('Quotations/Index', [
            'quotations' => $quotations
        ]);
    }

    public function show(Quotation $quotation, Request $request)
    {
        // Pastikan quotation ini milik customer yang login
        if ($quotation->inquiry->customer_id !== $request->user()->id) {
            abort(403);
        }

        $quotation->load('inquiry');

        return Inertia::render('Quotations/Show', [
            'quotation' => $quotation
        ]);
    }

    public function updateStatus(Request $request, Quotation $quotation)
    {
        if ($quotation->inquiry->customer_id !== $request->user()->id) {
            abort(403);
        }

        $validated = $request->validate([
            'status' => 'required|in:approved,rejected'
        ]);

        $quotation->update([
            'status' => $validated['status']
        ]);

        if ($validated['status'] === 'approved') {
            // Auto generate PO
            PurchaseOrder::create([
                'quotation_id' => $quotation->id,
                'po_number' => 'PO-' . date('Ymd') . '-' . strtoupper(Str::random(5)),
                'issued_date' => now(),
            ]);

            return redirect()->route('purchase-orders.index')
                ->with('status', 'Penawaran disetujui! Sistem telah secara otomatis menerbitkan dokumen Purchase Order (PO).');
        }

        return redirect()->route('quotations.index')
            ->with('status', 'Penawaran telah ditolak.');
    }
}
