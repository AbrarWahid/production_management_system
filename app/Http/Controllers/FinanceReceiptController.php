<?php

namespace App\Http\Controllers;

use App\Models\Invoice;
use App\Models\Receipt;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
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

        // Auto-calculate default text for 'payment_for' (e.g. Pelunasan 70%\n6 pcs)
        $productsText = '';
        if (is_array($invoice->products)) {
            $totalQty = 0;
            $totalPrice = 0;
            foreach ($invoice->products as $product) {
                $totalQty += (int)($product['quantity'] ?? 0);
                $totalPrice += (float)($product['total_price'] ?? 0);
            }
            
            $dp = (float)($invoice->down_payment ?? 0);
            
            if ($totalPrice > 0 && $dp > 0) {
                $dpPercentage = round(($dp / $totalPrice) * 100);
                $pelunasanPercentage = 100 - $dpPercentage;
                $productsText = "Pelunasan {$pelunasanPercentage}%\n" . $totalQty . " pcs";
            } else if ($totalPrice > 0 && $dp == 0) {
                $productsText = "Pelunasan 100%\n" . $totalQty . " pcs";
            } else {
                $productsText = "Pelunasan\n" . $totalQty . " pcs";
            }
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

        $alreadyCreated = false;

        DB::transaction(function () use ($invoice, $validated, &$alreadyCreated) {
            if ($invoice->receipt()->lockForUpdate()->exists()) {
                $alreadyCreated = true;
                return;
            }

            $invoice->receipt()->create($validated);
            
            // Update status invoice menjadi lunas
            $invoice->update(['status' => 'paid']);
        });

        if ($alreadyCreated) {
            return redirect()->route('finance.receipts.index')
                ->with('error', 'Kuitansi untuk Invoice ini sudah ada.');
        }

        return redirect()->route('finance.receipts.index')
            ->with('status', 'Kuitansi berhasil diterbitkan dan Invoice dinyatakan Lunas.');
    }

    public function approveDp(Request $request, Invoice $invoice)
    {
        if ($invoice->receipt) {
            return redirect()->route('finance.receipts.index')
                ->with('error', 'Kuitansi untuk Invoice ini sudah terbit.');
        }

        $invoice->update([
            'status' => 'dp_paid',
        ]);

        return redirect()->route('finance.receipts.index')
            ->with('status', 'Pembayaran Uang Muka (DP) berhasil diverifikasi. Menunggu pelunasan sisa tagihan dari Customer.');
    }

    public function reject(Request $request, Invoice $invoice)
    {
        if ($invoice->receipt) {
            return redirect()->route('finance.receipts.index')
                ->with('error', 'Kuitansi untuk Invoice ini sudah terbit.');
        }

        if ($invoice->status === 'pending_dp_verification') {
            $invoice->update([
                'status' => 'dp_payment_failed',
                'dp_proof_path' => null,
            ]);

            return redirect()->route('finance.receipts.index')
                ->with('status', 'Bukti Uang Muka (DP) ditolak. Customer harus mengunggah ulang bukti pembayaran DP.');
        }

        $invoice->update([
            'status' => 'payment_failed',
            'payment_proof_path' => null // Optional: hapus path lama
        ]);

        return redirect()->route('finance.receipts.index')
            ->with('status', 'Pembayaran ditolak. Customer harus mengunggah ulang bukti pembayaran.');
    }

    public function print(Receipt $receipt, Request $request)
    {
        $receipt->load([
            'invoice.jobSheet.purchaseOrder.quotation.inquiry.customer',
            'invoice.jobSheet.deliveryOrder'
        ]);

        if ($request->user()->role === 'customer') {
            $ownerId = $receipt->invoice?->jobSheet?->purchaseOrder?->quotation?->inquiry?->customer_id;
            if ($ownerId !== $request->user()->id) {
                abort(403, 'Anda tidak memiliki akses untuk mencetak dokumen ini.');
            }
        }
        
        return Inertia::render('Finance/Receipts/Print', [
            'receipt' => $receipt
        ]);
    }
}
