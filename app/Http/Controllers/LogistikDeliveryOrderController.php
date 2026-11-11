<?php

namespace App\Http\Controllers;

use App\Models\JobSheet;
use App\Models\DeliveryOrder;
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
        if ($jobSheet->status !== 'completed') {
            return redirect()->route('logistik.delivery-orders.index')
                ->with('error', 'Delivery Order hanya dapat dibuat untuk Job Sheet yang sudah selesai diproduksi.');
        }

        if ($jobSheet->deliveryOrder) {
            return redirect()->route('logistik.delivery-orders.index')
                ->with('error', 'Delivery Order untuk Job Sheet ini sudah ada.');
        }

        $validated = $request->validate([
            'do_number' => 'required|string',
            'delivery_date' => 'required|date',
            'quantity' => 'required|string|max:255',
            'description' => 'required|string',
            'forwarding_instructions' => 'nullable|string'
        ]);

        $alreadyCreated = false;

        DB::transaction(function () use ($jobSheet, $validated, &$alreadyCreated) {
            if ($jobSheet->deliveryOrder()->lockForUpdate()->exists()) {
                $alreadyCreated = true;
                return;
            }

            $doNumber = $validated['do_number'];
            if (DeliveryOrder::where('do_number', $doNumber)->lockForUpdate()->exists()) {
                $doNumber = $this->generateDoNumber(true);
            }

            $jobSheet->deliveryOrder()->create([
                'do_number' => $doNumber,
                'delivery_date' => $validated['delivery_date'],
                'quantity' => $validated['quantity'],
                'description' => $validated['description'],
                'forwarding_instructions' => $validated['forwarding_instructions'],
                'status' => 'delivered'
            ]);
        });

        if ($alreadyCreated) {
            return redirect()->route('logistik.delivery-orders.index')
                ->with('error', 'Delivery Order untuk Job Sheet ini sudah ada.');
        }

        return redirect()->route('logistik.delivery-orders.index')
            ->with('status', 'Delivery Order berhasil diterbitkan.');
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
            'forwarding_instructions' => $validated['forwarding_instructions'],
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
