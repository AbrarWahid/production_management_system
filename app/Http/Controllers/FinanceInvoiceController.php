<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

use App\Models\Invoice;
use App\Models\JobSheet;
use Inertia\Inertia;

class FinanceInvoiceController extends Controller
{
    public function index()
    {
        // Job Sheets yang sudah completed dan belum di-invoice
        $readyToInvoice = JobSheet::with('purchaseOrder.quotation.inquiry.customer')
            ->where('status', 'completed')
            ->doesntHave('invoice')
            ->latest()
            ->get();

        // Invoice belum lunas
        $unpaidInvoices = Invoice::with('jobSheet.purchaseOrder.quotation.inquiry.customer')
            ->where('status', 'unpaid')
            ->latest()
            ->get();

        // Invoice sudah lunas
        $paidInvoices = Invoice::with('jobSheet.purchaseOrder.quotation.inquiry.customer')
            ->where('status', 'paid')
            ->latest()
            ->get();

        return Inertia::render('Finance/Invoices/Index', [
            'readyToInvoice' => $readyToInvoice,
            'unpaidInvoices' => $unpaidInvoices,
            'paidInvoices' => $paidInvoices
        ]);
    }

    public function create(JobSheet $jobSheet)
    {
        $jobSheet->load('purchaseOrder.quotation.inquiry.customer');
        $grandTotal = $jobSheet->purchaseOrder->quotation->grand_total;

        return Inertia::render('Finance/Invoices/Create', [
            'jobSheet' => $jobSheet,
            'suggestedAmount' => $grandTotal
        ]);
    }

    public function store(Request $request, JobSheet $jobSheet)
    {
        $validated = $request->validate([
            'invoice_number' => 'required|string|unique:invoices,invoice_number|max:255',
            'amount' => 'required|numeric|min:0',
            'due_date' => 'required|date',
        ]);

        $jobSheet->invoice()->create([
            'invoice_number' => $validated['invoice_number'],
            'amount' => $validated['amount'],
            'due_date' => $validated['due_date'],
            'status' => 'unpaid',
        ]);

        return redirect()->route('finance.invoices.index')->with('status', 'Tagihan / DO berhasil diterbitkan ke Customer.');
    }

    public function markAsPaid(Invoice $invoice)
    {
        $invoice->update([
            'status' => 'paid'
        ]);

        return redirect()->back()->with('status', 'Pembayaran berhasil dikonfirmasi. Siklus pemesanan selesai!');
    }
}
