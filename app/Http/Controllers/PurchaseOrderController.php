<?php

namespace App\Http\Controllers;

use App\Models\PurchaseOrder;
use App\Models\Quotation;
use Illuminate\Http\Request;
use Inertia\Inertia;

class PurchaseOrderController extends Controller
{
    public function index(Request $request)
    {
        $purchaseOrders = PurchaseOrder::whereHas('quotation.inquiry', function($query) use ($request) {
            $query->where('customer_id', $request->user()->id);
        })->with('quotation.inquiry')->latest()->get();

        return Inertia::render('PurchaseOrders/Index', [
            'purchaseOrders' => $purchaseOrders
        ]);
    }

    public function create(Request $request)
    {
        // Parameter 'quotation' dikirim lewat URL
        $quotationId = $request->query('quotation');
        
        $quotation = Quotation::with('inquiry')
            ->where('id', $quotationId)
            ->whereHas('inquiry', function($query) use ($request) {
                $query->where('customer_id', $request->user()->id);
            })
            ->where('status', 'approved')
            ->firstOrFail();

        return Inertia::render('PurchaseOrders/Create', [
            'quotation' => $quotation
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'quotation_id' => 'required|exists:quotations,id',
            'po_number' => 'required|string|max:255',
            'issued_date' => 'required|date',
        ]);

        $quotation = Quotation::findOrFail($validated['quotation_id']);
        if ($quotation->inquiry->customer_id !== $request->user()->id || $quotation->status !== 'approved') {
            abort(403);
        }

        PurchaseOrder::create([
            'quotation_id' => $validated['quotation_id'],
            'po_number' => $validated['po_number'],
            'issued_date' => $validated['issued_date'],
        ]);

        return redirect()->route('purchase-orders.index')->with('status', 'Purchase Order berhasil diterbitkan.');
    }
}
