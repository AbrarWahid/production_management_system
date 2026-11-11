<?php

namespace App\Http\Controllers;

use App\Models\Inquiry;
use App\Models\Quotation;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class DpbQuotationController extends Controller
{
    public function index()
    {
        // Ambil inquiry yang sudah feasible tapi belum punya quotation
        $inquiries = Inquiry::with('customer')
            ->whereIn('feasibility_status', ['feasible_inhouse', 'feasible_outhouse'])
            ->doesntHave('quotation')
            ->latest()
            ->get();

        // Ambil quotation yang sudah dibuat (untuk history)
        $quotations = Quotation::with('inquiry.customer')->latest()->get();

        return Inertia::render('DPB/Quotations/Index', [
            'inquiries' => $inquiries,
            'quotations' => $quotations
        ]);
    }

    public function create(Inquiry $inquiry)
    {
        $inquiry->load('customer');
        $quotationNumber = $this->generateQuotationNumber();
        
        return Inertia::render('DPB/Quotations/Create', [
            'inquiry' => $inquiry,
            'generatedQuotationNumber' => $quotationNumber
        ]);
    }

    public function store(Request $request, Inquiry $inquiry)
    {
        if ($inquiry->quotation()->exists()) {
            return redirect()->route('dpb.quotations.index')
                ->with('error', 'Quotation untuk Inquiry ini sudah dibuat.');
        }

        $validated = $request->validate([
            'quotation_number' => 'required|string|max:255',
            'products' => 'required|array|min:1',
            'products.*.name' => 'required|string|max:255',
            'products.*.quantity' => 'required|integer|min:1',
            'products.*.material' => 'nullable|string|max:255',
            'products.*.unit_price' => 'required|numeric|min:0',
            'products.*.total_price' => 'required|numeric|min:0',
            'notes' => 'nullable|string',
            'payment_terms' => 'nullable|string',
        ]);

        $totalAmount = collect($validated['products'])->sum('total_price');
        $alreadyCreated = false;

        DB::transaction(function () use ($inquiry, $validated, $totalAmount, &$alreadyCreated) {
            if ($inquiry->quotation()->lockForUpdate()->exists()) {
                $alreadyCreated = true;
                return;
            }

            $quotationNumber = $validated['quotation_number'];
            if (Quotation::where('quotation_number', $quotationNumber)->lockForUpdate()->exists()) {
                $quotationNumber = $this->generateQuotationNumber(true);
            }

            $inquiry->quotation()->create([
                'quotation_number' => $quotationNumber,
                'products' => $validated['products'],
                'notes' => $validated['notes'] ?? null,
                'payment_terms' => $validated['payment_terms'] ?? null,
                'total_amount' => $totalAmount,
                'status' => 'pending_customer_approval',
            ]);
        });

        if ($alreadyCreated) {
            return redirect()->route('dpb.quotations.index')
                ->with('error', 'Quotation untuk Inquiry ini sudah dibuat.');
        }

        return redirect()->route('dpb.quotations.index')->with('status', 'Quotation berhasil dikirim ke Customer.');
    }

    public function edit(Quotation $quotation)
    {
        if (!in_array($quotation->status, ['pending_customer_approval', 'rejected'])) {
            return redirect()->route('dpb.quotations.index')->with('error', 'Quotation yang sudah disetujui tidak dapat diubah.');
        }

        $quotation->load('inquiry.customer');
        return Inertia::render('DPB/Quotations/Edit', [
            'quotation' => $quotation
        ]);
    }

    public function update(Request $request, Quotation $quotation)
    {
        if (!in_array($quotation->status, ['pending_customer_approval', 'rejected'])) {
            return redirect()->route('dpb.quotations.index')->with('error', 'Quotation yang sudah disetujui tidak dapat diubah.');
        }

        $validated = $request->validate([
            'quotation_number' => 'required|string|max:255|unique:quotations,quotation_number,' . $quotation->id,
            'products' => 'required|array|min:1',
            'products.*.name' => 'required|string|max:255',
            'products.*.quantity' => 'required|integer|min:1',
            'products.*.material' => 'nullable|string|max:255',
            'products.*.unit_price' => 'required|numeric|min:0',
            'products.*.total_price' => 'required|numeric|min:0',
            'notes' => 'nullable|string',
            'payment_terms' => 'nullable|string',
        ]);

        $totalAmount = collect($validated['products'])->sum('total_price');
        $wasRejected = $quotation->status === 'rejected';

        $quotation->update([
            'quotation_number' => $validated['quotation_number'],
            'products' => $validated['products'],
            'notes' => $validated['notes'] ?? null,
            'payment_terms' => $validated['payment_terms'] ?? null,
            'total_amount' => $totalAmount,
            'status' => 'pending_customer_approval',
            'rejection_reason' => null,
        ]);

        $message = $wasRejected
            ? 'Revisi Quotation berhasil disimpan dan dikirim ulang ke Customer.'
            : 'Quotation berhasil diperbarui.';

        return redirect()->route('dpb.quotations.index')->with('status', $message);
    }

    private function generateQuotationNumber(bool $lock = false)
    {
        $year = date('y'); // 2 digits year
        $prefix = "Q{$year}";

        $query = Quotation::where('quotation_number', 'like', "{$prefix}.%")
            ->orderBy('id', 'desc');

        if ($lock) {
            $query->lockForUpdate();
        }

        $lastQuotation = $query->first();

        $sequence = 1;
        if ($lastQuotation) {
            $parts = explode('.', $lastQuotation->quotation_number);
            if (count($parts) == 2) {
                $sequence = (int) $parts[1] + 1;
            }
        }

        $paddedSequence = str_pad($sequence, 4, '0', STR_PAD_LEFT);
        return "{$prefix}.{$paddedSequence}";
    }

    public function destroy(Quotation $quotation)
    {
        if (!in_array($quotation->status, ['pending_customer_approval', 'rejected'])) {
            return back()->with('error', 'Quotation yang sudah disetujui tidak dapat dihapus.');
        }

        $quotation->delete();

        return redirect()->route('dpb.quotations.index')->with('status', 'Quotation berhasil dihapus secara permanen.');
    }

    public function print(Quotation $quotation)
    {
        $quotation->load('inquiry.customer');

        return Inertia::render('Quotations/Print', [
            'quotation' => $quotation
        ]);
    }
}
