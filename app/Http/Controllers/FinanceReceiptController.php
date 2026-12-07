<?php

namespace App\Http\Controllers;

use App\Models\Invoice;
use App\Models\Receipt;
use Illuminate\Http\Request;
use App\Support\LegacyInvoiceCalculator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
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
        $blocked = null;

        DB::transaction(function () use ($invoice, $validated, &$alreadyCreated, &$blocked) {
            // Lock the invoice row itself (it always exists) before checking for a receipt.
            $locked = Invoice::whereKey($invoice->getKey())->lockForUpdate()->firstOrFail();

            if ($locked->receipt()->exists()) {
                $alreadyCreated = true;
                return;
            }

            // Existing workflow: "Buat Kuitansi" is only offered once the settlement proof is awaiting verification.
            if ($locked->status !== 'pending_verification') {
                $blocked = 'Kuitansi hanya dapat diterbitkan untuk pembayaran yang sedang menunggu verifikasi Finance.';
                return;
            }

            // The receipt amount has always been the invoice Grand Total (read-only on the form).
            if (LegacyInvoiceCalculator::toFixed2(LegacyInvoiceCalculator::number($validated['amount'])) !== LegacyInvoiceCalculator::toFixed2((float) $locked->grand_total)) {
                throw ValidationException::withMessages(['amount' => 'Nominal kuitansi harus sama dengan Grand Total invoice. Muat ulang halaman.']);
            }
            $validated['amount'] = $locked->grand_total;

            $locked->receipt()->create($validated);

            // Update status invoice menjadi lunas
            $locked->update(['status' => 'paid']);
        });

        if ($alreadyCreated) {
            return redirect()->route('finance.receipts.index')
                ->with('error', 'Kuitansi untuk Invoice ini sudah ada.');
        }

        if ($blocked) {
            return redirect()->route('finance.receipts.index')->with('error', $blocked);
        }

        return redirect()->route('finance.receipts.index')
            ->with('status', 'Kuitansi berhasil diterbitkan dan Invoice dinyatakan Lunas.');
    }

    public function approveDp(Request $request, Invoice $invoice)
    {
        return DB::transaction(function () use ($invoice) {
            $locked = Invoice::whereKey($invoice->getKey())->lockForUpdate()->firstOrFail();

            if ($locked->receipt()->exists()) {
                return redirect()->route('finance.receipts.index')
                    ->with('error', 'Kuitansi untuk Invoice ini sudah terbit.');
            }

            // Existing workflow: "Verifikasi DP" is only offered while a DP confirmation awaits review.
            if ($locked->status !== 'pending_dp_verification') {
                return redirect()->route('finance.receipts.index')
                    ->with('error', 'Pembayaran DP untuk invoice ini tidak sedang menunggu verifikasi.');
            }

            $locked->update([
                'status' => 'dp_paid',
            ]);

            return redirect()->route('finance.receipts.index')
                ->with('status', 'Pembayaran Uang Muka (DP) berhasil diverifikasi. Menunggu pelunasan sisa tagihan dari Customer.');
        });
    }

    public function reject(Request $request, Invoice $invoice)
    {
        return DB::transaction(function () use ($invoice) {
            $locked = Invoice::whereKey($invoice->getKey())->lockForUpdate()->firstOrFail();

            if ($locked->receipt()->exists()) {
                return redirect()->route('finance.receipts.index')
                    ->with('error', 'Kuitansi untuk Invoice ini sudah terbit.');
            }

            if ($locked->status === 'pending_dp_verification') {
                $locked->update([
                    'status' => 'dp_payment_failed',
                    'dp_proof_path' => null,
                ]);

                return redirect()->route('finance.receipts.index')
                    ->with('status', 'Bukti Uang Muka (DP) ditolak. Customer harus mengunggah ulang bukti pembayaran DP.');
            }

            // Existing workflow: settlement rejection is only offered while it awaits verification.
            if ($locked->status !== 'pending_verification') {
                return redirect()->route('finance.receipts.index')
                    ->with('error', 'Pembayaran untuk invoice ini tidak sedang menunggu verifikasi.');
            }

            $locked->update([
                'status' => 'payment_failed',
                'payment_proof_path' => null // Optional: hapus path lama
            ]);

            return redirect()->route('finance.receipts.index')
                ->with('status', 'Pembayaran ditolak. Customer harus mengunggah ulang bukti pembayaran.');
        });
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
