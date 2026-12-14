<?php

namespace App\Http\Controllers;

use App\Models\JobSheet;
use App\Models\PurchaseOrder;
use App\Support\DocumentNumberRetry;
use App\Support\OneToOneConflict;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class DpbJobSheetController extends Controller
{
    public function index()
    {
        // PO yang belum punya Job Sheet
        $pendingPOs = PurchaseOrder::with('quotation.inquiry.customer')
            ->doesntHave('jobSheet')
            ->latest()
            ->get();

        // Job Sheet yang sudah terbit
        $jobSheets = JobSheet::with('purchaseOrder.quotation.inquiry.customer')
            ->latest()
            ->get();

        return Inertia::render('DPB/JobSheets/Index', [
            'pendingPOs' => $pendingPOs,
            'jobSheets' => $jobSheets
        ]);
    }

    public function create(PurchaseOrder $purchaseOrder)
    {
        $purchaseOrder->load('quotation.inquiry.customer');
        
        $jobSheetNumber = $this->generateJobSheetNumber($purchaseOrder->quotation->inquiry);
        
        return Inertia::render('DPB/JobSheets/Create', [
            'purchaseOrder' => $purchaseOrder,
            'generatedJobSheetNumber' => $jobSheetNumber
        ]);
    }

    public function store(Request $request, PurchaseOrder $purchaseOrder)
    {
        if ($purchaseOrder->jobSheet()->exists()) {
            return redirect()->route('dpb.job-sheets.index')
                ->with('error', 'Job Sheet untuk Purchase Order ini sudah dibuat.');
        }

        $validated = $request->validate([
            'job_sheet_number' => 'required|string|max:255',
            'pic' => 'required|string|max:255',
            'delivery_date' => 'required|date',
            'details' => 'nullable|string',
        ]);

        $alreadyCreated = false;
        $missing = false;
        $notExecutable = false;

        // CP12J: job_sheets_po_id_unique backs up the PO lock; a violation is answered like the existing guard.
        try {
            DB::transaction(function () use ($purchaseOrder, $validated, &$alreadyCreated, &$missing, &$notExecutable) {
                // CP10D: lock the parent Purchase Order first and decide on the locked row, not the
                // route-bound snapshot. This serialises concurrent creations (no second Job Sheet) and turns a
                // PO deleted after route binding into a controlled response instead of an FK violation (23503 → 500).
                $lockedPo = PurchaseOrder::whereKey($purchaseOrder->getKey())->lockForUpdate()->first();

                if (! $lockedPo) {
                    $missing = true;
                    return;
                }

                if ($lockedPo->jobSheet()->exists()) {
                    $alreadyCreated = true;
                    return;
                }

                $inquiry = $lockedPo->quotation->inquiry;
                $executionType = str_replace('feasible_', '', $inquiry->feasibility_status);

                // CP11H (E6): PPC handles only inhouse and Logistik only outhouse; never register a Job Sheet no queue can
                // process (no number allocated). Feasibility is frozen once a quotation exists, so no Inquiry lock is needed.
                if (! in_array($executionType, ['inhouse', 'outhouse'], true)) {
                    $notExecutable = true;
                    return;
                }

                // CP12D: the PO lock does not serialise other POs; the number choice and insert retry on the unique number only.
                DocumentNumberRetry::run(fn () => $lockedPo->jobSheet()->create([
                    'job_sheet_number' => JobSheet::where('job_sheet_number', $validated['job_sheet_number'])->lockForUpdate()->exists()
                        ? $this->generateJobSheetNumber($inquiry, true)
                        : $validated['job_sheet_number'],
                    'execution_type' => $executionType,
                    'status' => 'pending',
                    'pic' => $validated['pic'],
                    'delivery_date' => $validated['delivery_date'],
                    'details' => $validated['details'] ?? null,
                ]), 'job_sheets', 'job_sheet_number', 'job_sheets_job_sheet_number_unique');
            });
        } catch (QueryException $e) {
            if (! OneToOneConflict::matches($e, 'job_sheets_po_id_unique')) {
                throw $e;
            }
            $alreadyCreated = true;
        }

        if ($missing) {
            return redirect()->route('dpb.job-sheets.index')
                ->with('error', 'Purchase Order sudah tidak tersedia.');
        }

        if ($alreadyCreated) {
            return redirect()->route('dpb.job-sheets.index')
                ->with('error', 'Job Sheet untuk Purchase Order ini sudah dibuat.');
        }

        if ($notExecutable) {
            return redirect()->route('dpb.job-sheets.index')
                ->with('error', 'Job Sheet tidak dapat dibuat karena feasibility Inquiry bukan inhouse atau outhouse.');
        }

        return redirect()->route('dpb.job-sheets.index')->with('status', 'Job Sheet berhasil diregistrasi.');
    }

    private function generateJobSheetNumber($inquiry, bool $lock = false)
    {
        $requestType = $inquiry->request_type;
        $categoryMap = [
            'Produksi Rekayasa' => 'P',
            'Pelatihan' => 'T',
            'Konsultasi' => 'C',
        ];
        $catChar = $categoryMap[$requestType] ?? 'P';

        $divChar = 'O'; // Divisi O (Otomasi)
        $year = date('y'); // 2 digit tahun

        $prefix = "{$catChar}{$divChar}{$year}";

        $query = JobSheet::where('job_sheet_number', 'like', "{$prefix}.0.%")
            ->orderBy('id', 'desc');

        if ($lock) {
            $query->lockForUpdate();
        }

        $lastJobSheet = $query->first();

        $sequence = 1;
        if ($lastJobSheet) {
            $parts = explode('.0.', $lastJobSheet->job_sheet_number);
            if (count($parts) == 2) {
                $sequence = (int) $parts[1] + 1;
            }
        }

        $paddedSequence = str_pad($sequence, 4, '0', STR_PAD_LEFT);
        return "{$prefix}.0.{$paddedSequence}";
    }

    public function edit(JobSheet $jobSheet)
    {
        if ($jobSheet->status !== 'pending') {
            return redirect()->route('dpb.job-sheets.index')->with('error', 'Job Sheet yang sudah diproses tidak dapat diubah.');
        }

        $jobSheet->load('purchaseOrder.quotation.inquiry.customer');
        return Inertia::render('DPB/JobSheets/Edit', [
            'jobSheet' => $jobSheet
        ]);
    }

    public function update(Request $request, JobSheet $jobSheet)
    {
        if ($jobSheet->status !== 'pending') {
            return redirect()->route('dpb.job-sheets.index')->with('error', 'Job Sheet yang sudah diproses tidak dapat diubah.');
        }

        $validated = $request->validate([
            'job_sheet_number' => 'required|string|max:255|unique:job_sheets,job_sheet_number,' . $jobSheet->id,
            'pic' => 'required|string|max:255',
            'delivery_date' => 'required|date',
            'details' => 'nullable|string',
        ]);

        $jobSheet->update([
            'job_sheet_number' => $validated['job_sheet_number'],
            'pic' => $validated['pic'],
            'delivery_date' => $validated['delivery_date'],
            'details' => $validated['details'] ?? null,
        ]);

        return redirect()->route('dpb.job-sheets.index')->with('status', 'Job Sheet berhasil diperbarui.');
    }

    public function destroy(JobSheet $jobSheet)
    {
        // CP8B: decide on the locked, current row, not the route-bound snapshot. FOR UPDATE also
        // serialises against vendor PO / invoice / PPC writers (they lock this row first) and against
        // any child insert (its FK check needs a key-share lock on this row).
        $result = DB::transaction(function () use ($jobSheet) {
            $locked = JobSheet::whereKey($jobSheet->getKey())->lockForUpdate()->first();

            if (! $locked) {
                return 'missing';
            }
            if ($locked->status !== 'pending') {
                return 'not_pending';
            }
            if ($locked->outboundPo()->exists() || $locked->deliveryOrder()->exists() || $locked->invoice()->exists()) {
                return 'has_documents';
            }

            $locked->delete();

            return 'deleted';
        });

        return match ($result) {
            'deleted' => redirect()->route('dpb.job-sheets.index')->with('status', 'Job Sheet berhasil dihapus secara permanen.'),
            'missing' => redirect()->route('dpb.job-sheets.index')->with('error', 'Job Sheet sudah tidak tersedia.'),
            'has_documents' => back()->with('error', 'Job Sheet yang sudah memiliki PO Vendor, Delivery Order, atau Invoice tidak dapat dihapus.'),
            default => back()->with('error', 'Hanya Job Sheet dengan status Pending yang dapat dihapus.'),
        };
    }
}
