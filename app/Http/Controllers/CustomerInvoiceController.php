<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

use App\Models\Invoice;
use Inertia\Inertia;

class CustomerInvoiceController extends Controller
{
    public function index(Request $request)
    {
        $invoices = Invoice::with(['jobSheet.purchaseOrder.quotation.inquiry'])
            ->whereHas('jobSheet.purchaseOrder.quotation.inquiry', function ($query) use ($request) {
                $query->where('customer_id', $request->user()->id);
            })
            ->latest()
            ->get();

        return Inertia::render('Customer/Invoices/Index', [
            'invoices' => $invoices
        ]);
    }
}
