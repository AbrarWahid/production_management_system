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
        })->with(['quotation.inquiry', 'jobSheet.deliveryOrder'])->latest()->get();

        return Inertia::render('PurchaseOrders/Index', [
            'purchaseOrders' => $purchaseOrders
        ]);
    }

}
