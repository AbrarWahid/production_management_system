<?php

namespace App\Http\Controllers;

use App\Models\JobSheet;
use App\Models\Invoice;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class FinanceInvoiceController extends Controller
{
    public function index()
    {
        // Get all Job Sheets that have a Delivery Order, separated by whether they have an Invoice
        $jobSheets = JobSheet::with([
            'deliveryOrder', 
            'invoice',
            'purchaseOrder.quotation.inquiry.customer'
        ])->whereHas('deliveryOrder')
          ->latest()
          ->get();

        $pendingInvoices = $jobSheets->filter(function ($job) {
            return $job->invoice === null;
        })->values();

        $completedInvoices = Invoice::with([
            'jobSheet.deliveryOrder',
            'jobSheet.purchaseOrder.quotation.inquiry.customer'
        ])->latest()->get();

        return Inertia::render('Finance/Invoices/Index', [
            'pendingInvoices' => $pendingInvoices,
            'completedInvoices' => $completedInvoices
        ]);
    }

    public function create(JobSheet $jobSheet)
    {
        // Ensure Invoice doesn't exist yet
        if ($jobSheet->invoice) {
            return redirect()->route('finance.invoices.index')
                ->with('error', 'Invoice untuk Job Sheet ini sudah ada.');
        }

        $jobSheet->load('deliveryOrder', 'purchaseOrder.quotation.inquiry.customer');
        
        $invoiceNumber = $this->generateInvoiceNumber();

        return Inertia::render('Finance/Invoices/Create', [
            'jobSheet' => $jobSheet,
            'generatedInvoiceNumber' => $invoiceNumber
        ]);
    }

    public function store(Request $request, JobSheet $jobSheet)
    {
        if ($jobSheet->invoice) {
            return redirect()->route('finance.invoices.index')
                ->with('error', 'Invoice untuk Job Sheet ini sudah ada.');
        }

        $validated = $request->validate([
            'address' => 'required|string',
            'invoice_number' => 'required|string',
            'up' => 'nullable|string',
            'date' => 'required|date',
            'products' => 'required|array',
            
            'sub_total' => 'required|numeric',
            'down_payment' => 'required|numeric',
            'discount' => 'required|numeric',
            'dpp' => 'required|numeric',
            'tax_ppn' => 'required|numeric',
            'shipping_cost' => 'required|numeric',
            'grand_total' => 'required|numeric',
            
            'remarks' => 'nullable|string',
        ]);

        // Update customer address if provided
        $jobSheet->load('purchaseOrder.quotation.inquiry.customer');
        $customer = $jobSheet->purchaseOrder->quotation->inquiry->customer;
        $alreadyCreated = false;

        DB::transaction(function () use ($jobSheet, $customer, $validated, &$alreadyCreated) {
            if ($jobSheet->invoice()->lockForUpdate()->exists()) {
                $alreadyCreated = true;
                return;
            }

            if ($customer && $validated['address']) {
                $customer->update(['address' => $validated['address']]);
            }

            $invoiceNumber = $validated['invoice_number'];
            if (Invoice::where('invoice_number', $invoiceNumber)->lockForUpdate()->exists()) {
                $invoiceNumber = $this->generateInvoiceNumber(true);
            }

            $jobSheet->invoice()->create([
                'invoice_number' => $invoiceNumber,
                'up' => $validated['up'],
                'date' => $validated['date'],
                'products' => $validated['products'],
                
                'sub_total' => $validated['sub_total'],
                'down_payment' => $validated['down_payment'],
                'discount' => $validated['discount'],
                'dpp' => $validated['dpp'],
                'tax_ppn' => $validated['tax_ppn'],
                'shipping_cost' => $validated['shipping_cost'],
                'grand_total' => $validated['grand_total'],
                
                'remarks' => $validated['remarks'],
                'amount' => $validated['grand_total'], // legacy column keeping sync
                'payment_method_preference' => $jobSheet->purchaseOrder?->quotation?->inquiry?->details['terms_of_payment'] ?? 'Transfer',
                'status' => 'unpaid',
            ]);
        });

        if ($alreadyCreated) {
            return redirect()->route('finance.invoices.index')
                ->with('error', 'Invoice untuk Job Sheet ini sudah ada.');
        }

        return redirect()->route('finance.invoices.index')
            ->with('status', 'Invoice berhasil diterbitkan.');
    }

    private function generateInvoiceNumber(bool $lock = false)
    {
        $year = date('y'); // 2 digits year e.g. 26
        $month = date('m'); // 2 digits month e.g. 08
        $prefix = "Inv-{$year}.{$month}"; // Inv-26.08

        $query = Invoice::where('invoice_number', 'like', "{$prefix}.%")
            ->orderBy('id', 'desc');

        if ($lock) {
            $query->lockForUpdate();
        }

        $lastInvoice = $query->first();

        $sequence = 1;
        if ($lastInvoice) {
            $parts = explode('.', $lastInvoice->invoice_number);
            // format: Inv-26.08.0001 -> parts[0]="Inv-26", parts[1]="08", parts[2]="0001"
            if (count($parts) == 3) {
                $sequence = (int) $parts[2] + 1;
            }
        }

        $paddedSequence = str_pad($sequence, 4, '0', STR_PAD_LEFT);
        return "{$prefix}.{$paddedSequence}";
    }

    public function print(Invoice $invoice, Request $request)
    {
        $invoice->load([
            'jobSheet.purchaseOrder.quotation.inquiry.customer',
            'jobSheet.deliveryOrder'
        ]);

        if ($request->user()->role === 'customer') {
            $ownerId = $invoice->jobSheet?->purchaseOrder?->quotation?->inquiry?->customer_id;
            if ($ownerId !== $request->user()->id) {
                abort(403, 'Anda tidak memiliki akses untuk mencetak dokumen ini.');
            }
        }
        
        return Inertia::render('Finance/Invoices/Print', [
            'invoice' => $invoice
        ]);
    }
}
