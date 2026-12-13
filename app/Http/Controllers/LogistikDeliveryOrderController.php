<?php

namespace App\Http\Controllers;

use App\Models\JobSheet;
use App\Models\DeliveryOrder;
use App\Support\DocumentNumberRetry;
use App\Support\OneToOneConflict;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class LogistikDeliveryOrderController extends Controller
{
    public function index()
    {
        // Hanya tampilkan Job Sheet yang sudah selesai diproduksi (completed) dan belum memiliki DO
        $pendingJobSheets = JobSheet::with(['purchaseOrder.quotation.inquiry.customer'])
            ->where('status', 'completed')
            ->doesntHave('deliveryOrder')
            ->latest()
            ->get();

        $completedDos = DeliveryOrder::with(['jobSheet.purchaseOrder.quotation.inquiry.customer'])
            ->latest()
            ->get();

        return Inertia::render('Logistik/DeliveryOrders/Index', [
            'pendingJobSheets' => $pendingJobSheets,
            'completedDos' => $completedDos
        ]);
    }

    public function create(JobSheet $jobSheet)
    {
        if ($jobSheet->status !== 'completed') {
            return redirect()->route('logistik.delivery-orders.index')
                ->with('error', 'Delivery Order hanya dapat dibuat untuk Job Sheet yang sudah selesai diproduksi.');
        }

        // Ensure DO doesn't exist yet
        if ($jobSheet->deliveryOrder) {
            return redirect()->route('logistik.delivery-orders.index')
                ->with('error', 'Delivery Order untuk Job Sheet ini sudah ada.');
        }

        $jobSheet->load('purchaseOrder.quotation.inquiry.customer');
        
        $doNumber = $this->generateDoNumber();

        return Inertia::render('Logistik/DeliveryOrders/Create', [
            'jobSheet' => $jobSheet,
            'generatedDoNumber' => $doNumber
        ]);
    }

    public function store(Request $request, JobSheet $jobSheet)
    {
        // CP8C: every decision uses the Job Sheet row locked inside the transaction, not the route-bound
        // snapshot. Lock order matches the other Job Sheet writers (destroy, vendor PO, PPC, invoice):
        // Job Sheet row first, then its documents. Checks keep their original order (status, existing DO,
        // then input validation); a validation failure rolls the transaction back.
        // CP12J: delivery_orders_job_sheet_id_unique backs up the Job Sheet lock; a violation is answered like the guard.
        try {
            $result = DB::transaction(function () use ($request, $jobSheet) {
                $locked = JobSheet::whereKey($jobSheet->getKey())->lockForUpdate()->first();

                if (! $locked) {
                    return 'missing';
                }
                if ($locked->status !== 'completed') {
                    return 'not_completed';
                }
                if ($locked->deliveryOrder()->exists()) {
                    return 'exists';
                }

                $validated = $request->validate([
                    'do_number' => 'required|string',
                    'delivery_date' => 'required|date',
                    'quantity' => 'required|string|max:255',
                    'description' => 'required|string',
                    'forwarding_instructions' => 'nullable|string'
                ]);

                // CP12D: the Job Sheet lock does not serialise other Job Sheets; the number choice and insert retry on the unique number only.
                DocumentNumberRetry::run(fn () => $locked->deliveryOrder()->create([
                    'do_number' => DeliveryOrder::where('do_number', $validated['do_number'])->lockForUpdate()->exists()
                        ? $this->generateDoNumber(true)
                        : $validated['do_number'],
                    'delivery_date' => $validated['delivery_date'],
                    'quantity' => $validated['quantity'],
                    'description' => $validated['description'],
                    'forwarding_instructions' => $validated['forwarding_instructions'] ?? null, // CP12G: optional; an absent key is stored as NULL
                    'status' => 'delivered'
                ]), 'delivery_orders', 'do_number', 'delivery_orders_do_number_unique');

                return 'created';
            });
        } catch (QueryException $e) {
            if (! OneToOneConflict::matches($e, 'delivery_orders_job_sheet_id_unique')) {
                throw $e;
            }
            $result = 'exists';
        }

        $redirect = redirect()->route('logistik.delivery-orders.index');

        return match ($result) {
            'created' => $redirect->with('status', 'Delivery Order berhasil diterbitkan.'),
            'missing' => $redirect->with('error', 'Job Sheet sudah tidak tersedia.'),
            'not_completed' => $redirect->with('error', 'Delivery Order hanya dapat dibuat untuk Job Sheet yang sudah selesai diproduksi.'),
            default => $redirect->with('error', 'Delivery Order untuk Job Sheet ini sudah ada.'),
        };
    }

    public function edit(DeliveryOrder $deliveryOrder)
    {
        $deliveryOrder->load('jobSheet.purchaseOrder.quotation.inquiry.customer');
        
        return Inertia::render('Logistik/DeliveryOrders/Edit', [
            'deliveryOrder' => $deliveryOrder
        ]);
    }

    public function update(Request $request, DeliveryOrder $deliveryOrder)
    {
        $validated = $request->validate([
            'delivery_date' => 'required|date',
            'forwarding_instructions' => 'nullable|string'
        ]);

        $deliveryOrder->update([
            'delivery_date' => $validated['delivery_date'],
            'forwarding_instructions' => $validated['forwarding_instructions'] ?? null, // CP12G: optional; an absent key is stored as NULL
        ]);

        return redirect()->route('logistik.delivery-orders.index')
            ->with('status', 'Delivery Order berhasil diperbarui.');
    }

    private function generateDoNumber(bool $lock = false)
    {
        $year = date('y'); // 2 digits year
        $prefix = "DO{$year}";

        $query = DeliveryOrder::where('do_number', 'like', "{$prefix}.%")
            ->orderBy('id', 'desc');

        if ($lock) {
            $query->lockForUpdate();
        }

        $lastDo = $query->first();

        $sequence = 1;
        if ($lastDo) {
            $parts = explode('.', $lastDo->do_number);
            if (count($parts) == 2) {
                $sequence = (int) $parts[1] + 1;
            }
        }

        $paddedSequence = str_pad($sequence, 4, '0', STR_PAD_LEFT);
        return "{$prefix}.{$paddedSequence}";
    }

    public function print(DeliveryOrder $deliveryOrder, Request $request)
    {
        $deliveryOrder->load('jobSheet.purchaseOrder.quotation.inquiry.customer');

        if ($request->user()->role === 'customer') {
            $ownerId = $deliveryOrder->jobSheet?->purchaseOrder?->quotation?->inquiry?->customer_id;
            if ($ownerId !== $request->user()->id) {
                abort(403, 'Anda tidak memiliki akses untuk mencetak dokumen ini.');
            }
        }
        
        return Inertia::render('Logistik/DeliveryOrders/Print', [
            'deliveryOrder' => $deliveryOrder
        ]);
    }
}
