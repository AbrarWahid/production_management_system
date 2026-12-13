<?php

namespace App\Http\Controllers;

use App\Models\JobSheet;
use App\Models\Invoice;
use App\Support\DecimalColumnParam;
use App\Support\DocumentNumberRetry;
use App\Support\LegacyInvoiceCalculator;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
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

        // Checkpoint 2D (approved): amounts are non-negative and within decimal(15,2); no new maximums.
        $money = 'numeric|min:0|max:9999999999999.99';
        $validated = $request->validate([
            'address' => 'required|string',
            'invoice_number' => 'required|string',
            'up' => 'nullable|string',
            'date' => 'required|date',

            // Inputs Finance may edit.
            'down_payment' => "required|$money",
            'discount' => "required|$money",
            'shipping_cost' => "required|$money",

            // Browser estimates: consistency checks only, never stored.
            'products' => 'nullable|array',
            'sub_total' => 'nullable|numeric',
            'dpp' => 'nullable|numeric',
            'tax_ppn' => 'nullable|numeric',
            'grand_total' => 'nullable|numeric',

            'remarks' => 'nullable|string',
        ]);

        $alreadyCreated = false;

        DB::transaction(function () use ($jobSheet, $validated, $request, &$alreadyCreated) {
            // Lock the existing parent row first; a FOR UPDATE on an empty invoice query locks nothing.
            $lockedJobSheet = JobSheet::whereKey($jobSheet->getKey())->lockForUpdate()->firstOrFail();

            if ($lockedJobSheet->invoice()->exists()) {
                $alreadyCreated = true;
                return;
            }

            $lockedJobSheet->load('purchaseOrder.quotation.inquiry.customer', 'deliveryOrder');
            $quotation = $lockedJobSheet->purchaseOrder?->quotation;
            if (! $quotation || ! is_array($quotation->products) || $quotation->products === []) {
                throw ValidationException::withMessages(['products' => 'Data quotation untuk Job Sheet ini tidak ditemukan atau tidak lengkap.']);
            }

            // Checkpoint 2D (approved) prerequisites: approved quotation and an issued Surat Jalan for this Job Sheet.
            if ($quotation->status !== 'approved') {
                throw ValidationException::withMessages(['products' => 'Invoice hanya dapat diterbitkan untuk quotation yang sudah disetujui customer.']);
            }
            $deliveryOrder = $lockedJobSheet->deliveryOrder;
            if (! $deliveryOrder || (int) $deliveryOrder->job_sheet_id !== (int) $lockedJobSheet->getKey()) {
                throw ValidationException::withMessages(['products' => 'Invoice hanya dapat diterbitkan setelah Surat Jalan untuk Job Sheet ini terbit.']);
            }

            // Products always come from the linked quotation in the database.
            $products = $quotation->products;
            if ($request->has('products') && ! $this->sameProducts($validated['products'] ?? [], $products)) {
                throw ValidationException::withMessages(['products' => 'Rincian produk tidak sesuai dengan quotation yang disetujui. Muat ulang halaman.']);
            }

            // Server-side twin of the unchanged Finance Polman formula.
            $calc = LegacyInvoiceCalculator::calculate($products, $validated['down_payment'], $validated['discount'], $validated['shipping_cost']);
            if (LegacyInvoiceCalculator::number($validated['down_payment']) > $calc['sub_total']) {
                throw ValidationException::withMessages(['down_payment' => 'Uang muka (DP) tidak boleh melebihi Sub Total.']);
            }
            if (abs((float) $calc['grand_total']) > 9999999999999.99) {
                throw ValidationException::withMessages(['grand_total' => 'Nilai tagihan melebihi batas yang dapat disimpan.']);
            }

            $expected = ['sub_total' => LegacyInvoiceCalculator::toFixed2($calc['sub_total']), 'dpp' => $calc['dpp'], 'tax_ppn' => $calc['tax_ppn'], 'grand_total' => $calc['grand_total']];
            foreach ($expected as $field => $serverValue) {
                if ($request->filled($field) && LegacyInvoiceCalculator::toFixed2(LegacyInvoiceCalculator::number($validated[$field])) !== $serverValue) {
                    throw ValidationException::withMessages(['grand_total' => 'Nilai tagihan tidak sesuai dengan perhitungan sistem. Muat ulang halaman lalu periksa kembali.']);
                }
            }

            $customer = $quotation->inquiry?->customer;
            if ($customer && $validated['address']) {
                $customer->update(['address' => $validated['address']]);
            }

            // CP12D: the Job Sheet lock does not serialise other Job Sheets; only the number choice and the insert are
            // retried, on the unique invoice number only. The calculation above runs once and is not repeated.
            DocumentNumberRetry::run(fn () => $lockedJobSheet->invoice()->create([
                'invoice_number' => Invoice::where('invoice_number', $validated['invoice_number'])->lockForUpdate()->exists()
                    ? $this->generateInvoiceNumber(true)
                    : $validated['invoice_number'],
                'up' => $validated['up'] ?? null,
                'date' => $validated['date'],
                'products' => $products,

                'sub_total' => DecimalColumnParam::fromFloat($calc['sub_total']), // CP6E.2 A2: storage text only
                'down_payment' => $validated['down_payment'],
                'discount' => $validated['discount'],
                'dpp' => $calc['dpp'],
                'tax_ppn' => $calc['tax_ppn'],
                'shipping_cost' => $validated['shipping_cost'],
                'grand_total' => $calc['grand_total'],

                'remarks' => $validated['remarks'] ?? null,
                'amount' => $calc['grand_total'], // legacy column keeping sync
                'payment_method_preference' => $quotation->inquiry?->details['terms_of_payment'] ?? 'Transfer',
                'status' => 'unpaid',
            ]), 'invoices', 'invoice_number', 'invoices_invoice_number_unique');
        });

        if ($alreadyCreated) {
            return redirect()->route('finance.invoices.index')
                ->with('error', 'Invoice untuk Job Sheet ini sudah ada.');
        }

        return redirect()->route('finance.invoices.index')
            ->with('status', 'Invoice berhasil diterbitkan.');
    }

    /** The submitted products must be the quotation's own lines (same order, names and amounts). */
    private function sameProducts(array $submitted, array $quotation): bool
    {
        $shape = fn (array $rows) => array_map(fn ($row) => [
            (string) ($row['name'] ?? ''),
            LegacyInvoiceCalculator::number($row['quantity'] ?? null),
            LegacyInvoiceCalculator::number($row['unit_price'] ?? null),
            LegacyInvoiceCalculator::number($row['total_price'] ?? null),
        ], array_values($rows));

        return $shape($submitted) === $shape($quotation);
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
