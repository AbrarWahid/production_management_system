<?php

namespace App\Http\Controllers;

use App\Models\Invoice;
use App\Models\Receipt;
use Illuminate\Http\Request;
use Inertia\Inertia;

class FinanceReceiptController extends Controller
{
    public function index()
    {
        // Invoice yang belum punya kuitansi (unpaid)
        $pendingInvoices = Invoice::with([
            'jobSheet.purchaseOrder.quotation.inquiry.customer',
            'jobSheet.deliveryOrder',
            'receipt'
        ])->doesntHave('receipt')->latest()->get();

        // Riwayat kuitansi
        $receipts = Receipt::with([
            'invoice.jobSheet.purchaseOrder.quotation.inquiry.customer',
            'invoice.jobSheet.deliveryOrder'
        ])->latest()->get();

        return Inertia::render('Finance/Receipts/Index', [
            'pendingInvoices' => $pendingInvoices,
            'receipts' => $receipts
        ]);
    }

    public function create(Invoice $invoice)
    {
        if ($invoice->receipt) {
            return redirect()->route('finance.receipts.index')
                ->with('error', 'Kuitansi untuk Invoice ini sudah terbit.');
        }

        $invoice->load('jobSheet.purchaseOrder.quotation.inquiry.customer', 'jobSheet.deliveryOrder');

        // Extract products descriptions as initial text for 'payment_for'
        $productsText = '';
        if (is_array($invoice->products)) {
            $descriptions = array_map(function($product) {
                $name = $product['name'] ?? '-';
                $price = number_format($product['total_price'] ?? 0, 0, ',', '.');
                return "{$name} (Rp {$price})";
            }, $invoice->products);
            $productsText = implode(', ', $descriptions);
        }

        return Inertia::render('Finance/Receipts/Create', [
            'invoice' => $invoice,
            'initialPaymentFor' => $productsText
        ]);
    }

    public function store(Request $request, Invoice $invoice)
    {
        if ($invoice->receipt) {
            return redirect()->route('finance.receipts.index')
                ->with('error', 'Kuitansi untuk Invoice ini sudah ada.');
        }

        $validated = $request->validate([
            'received_from' => 'required|string',
            'amount_text' => 'required|string',
            'payment_for' => 'required|string',
            'payment_method' => 'required|string',
            'amount' => 'required|numeric'
        ]);

        $invoice->receipt()->create($validated);
        
        // Update status invoice menjadi lunas
        $invoice->update(['status' => 'paid']);

        return redirect()->route('finance.receipts.index')
            ->with('status', 'Kuitansi berhasil diterbitkan dan Invoice dinyatakan Lunas.');
    }

    public function reject(Request $request, Invoice $invoice)
    {
        if ($invoice->receipt) {
            return redirect()->route('finance.receipts.index')
                ->with('error', 'Kuitansi untuk Invoice ini sudah terbit.');
        }

        $invoice->update([
            'status' => 'payment_failed',
            'payment_proof_path' => null // Optional: hapus path lama
        ]);

        return redirect()->route('finance.receipts.index')
            ->with('status', 'Pembayaran ditolak. Customer harus mengunggah ulang bukti pembayaran.');
    }
}
