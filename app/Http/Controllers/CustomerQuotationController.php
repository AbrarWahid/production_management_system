<?php

namespace App\Http\Controllers;

use App\Models\Quotation;
use App\Support\OneToOneConflict;
use Illuminate\Http\Request;
use Inertia\Inertia;

use App\Models\PurchaseOrder;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Throwable;

class CustomerQuotationController extends Controller
{
    public function index(Request $request)
    {
        $quotations = Quotation::whereHas('inquiry', function ($query) use ($request) {
            $query->where('customer_id', $request->user()->id);
        })->with('inquiry')->latest()->get();

        return Inertia::render('Quotations/Index', [
            'quotations' => $quotations
        ]);
    }

    public function show(Quotation $quotation, Request $request)
    {
        // Pastikan quotation ini milik customer yang login
        if ($quotation->inquiry->customer_id !== $request->user()->id) {
            abort(403);
        }

        $quotation->load('inquiry');

        return Inertia::render('Quotations/Show', [
            'quotation' => $quotation
        ]);
    }

    public function print(Quotation $quotation, Request $request)
    {
        if ($quotation->inquiry->customer_id !== $request->user()->id) {
            abort(403);
        }

        $quotation->load('inquiry.customer');

        return Inertia::render('Quotations/Print', [
            'quotation' => $quotation
        ]);
    }

    public function updateStatus(Request $request, Quotation $quotation)
    {
        if ($quotation->inquiry->customer_id !== $request->user()->id) {
            abort(403);
        }

        if ($quotation->status !== 'pending_customer_approval') {
            return redirect()->route('quotations.show', $quotation->id)
                ->with('error', 'Penawaran ini sudah diproses sebelumnya dan tidak dapat diubah kembali.');
        }

        $rules = [
            'status' => 'required|in:approved,rejected'
        ];

        if ($request->status === 'approved') {
            $rules['po_number'] = 'required|string|unique:purchase_orders,po_number|max:255';
            $rules['document'] = 'nullable|file|mimes:pdf,doc,docx,png,jpg,jpeg|max:10240'; // max 10MB
        } elseif ($request->status === 'rejected') {
            $rules['rejection_reason'] = 'required|string|max:1000';
        }

        $validated = $request->validate($rules);

        $alreadyProcessed = false;
        $missing = false;

        $documentPath = null;
        try {
            DB::transaction(function () use ($request, $quotation, $validated, &$alreadyProcessed, &$missing, &$documentPath) {
                $lockedQuotation = Quotation::where('id', $quotation->id)->lockForUpdate()->first();

                // CP10B: the quotation can be deleted legitimately (DPB destroy) after route binding; the
                // locked re-read then returns null. Stop with a controlled response instead of a 500.
                if (! $lockedQuotation) {
                    $missing = true;
                    return;
                }

                if ($lockedQuotation->status !== 'pending_customer_approval' || $lockedQuotation->purchaseOrder()->exists()) {
                    $alreadyProcessed = true;
                    return;
                }

                $lockedQuotation->update([
                    'status' => $validated['status'],
                    'rejection_reason' => $validated['status'] === 'rejected' ? $validated['rejection_reason'] : null,
                ]);

                if ($validated['status'] === 'approved') {
                    if ($request->hasFile('document')) {
                        $documentPath = $request->file('document')->store('po-documents', 'public');
                    }

                    PurchaseOrder::create([
                        'quotation_id' => $lockedQuotation->id,
                        'po_number' => $validated['po_number'],
                        'document_path' => $documentPath,
                        'issued_date' => now(),
                    ]);
                }
            });
        } catch (Throwable $e) {
            // CP11D (E1): the transaction has rolled back; remove only the file this request stored.
            if ($documentPath) {
                Storage::disk('public')->delete($documentPath);
            }
            // A PO number taken by a concurrent approval after validation is the same business error the
            // `unique` rule reports: re-run that rule (now that the other row is committed) for the identical
            // message. Any other database error, including another unique violation, is rethrown.
            if ($e instanceof QueryException && $this->isPoNumberConflict($e)) {
                Validator::make(['po_number' => $validated['po_number']], ['po_number' => 'unique:purchase_orders,po_number'])->validate();
            }
            // CP12J: purchase_orders_quotation_id_unique backs up the quotation lock: same "already processed" answer.
            if (! ($e instanceof QueryException && OneToOneConflict::matches($e, 'purchase_orders_quotation_id_unique'))) {
                throw $e;
            }
            $alreadyProcessed = true;
        }

        if ($missing) {
            return redirect()->route('quotations.index')
                ->with('error', 'Penawaran sudah tidak tersedia.');
        }

        if ($alreadyProcessed) {
            return redirect()->route('quotations.show', $quotation->id)
                ->with('error', 'Penawaran ini sudah diproses sebelumnya.');
        }

        if ($validated['status'] === 'approved') {
            return redirect()->route('purchase-orders.index')
                ->with('status', 'Penawaran disetujui! Purchase Order (PO) Anda telah berhasil dikirim ke sistem POLMAN.');
        }

        return redirect()->route('quotations.index')
            ->with('status', 'Penawaran telah ditolak.');
    }

    private function isPoNumberConflict(QueryException $e): bool
    {
        $state = $e->errorInfo[0] ?? null;

        return ($state === '23505' && str_contains($e->getMessage(), '"purchase_orders_po_number_unique"'))
            || ($state === '23000' && str_contains($e->getMessage(), 'UNIQUE constraint failed: purchase_orders.po_number'));
    }
}
