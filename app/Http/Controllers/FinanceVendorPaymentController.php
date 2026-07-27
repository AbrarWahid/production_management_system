<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

use App\Models\OutboundPo;
use Inertia\Inertia;

class FinanceVendorPaymentController extends Controller
{
    public function index()
    {
        // Hanya tampilkan PO vendor yang barangnya sudah "completed/received" oleh Purchaser
        $vendorPayments = OutboundPo::with(['vendor', 'jobSheet.purchaseOrder.quotation.inquiry'])
            ->where('status', 'completed')
            ->latest()
            ->get();

        return Inertia::render('Finance/VendorPayments/Index', [
            'vendorPayments' => $vendorPayments
        ]);
    }

    public function pay(Request $request, OutboundPo $outboundPo)
    {
        // Pastikan hanya bisa dibayar jika status barang sudah completed
        if ($outboundPo->status !== 'completed') {
            abort(403, 'Barang dari vendor belum diterima secara penuh.');
        }

        $outboundPo->update([
            'payment_status' => 'paid'
        ]);

        return redirect()->back()->with('status', 'Tagihan Vendor berhasil dibayar.');
    }
}
