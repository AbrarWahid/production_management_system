<?php

namespace App\Http\Controllers;

use App\Support\ManualNumberConflict;
use App\Support\OneToOneConflict;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;

use App\Models\JobSheet;
use App\Models\OutboundPo;
use App\Models\Vendor;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class LogistikOutboundPoController extends Controller
{
    /** CP11D (E7): capacity of outbound_pos.amount numeric(15,2); compared exactly (BigNumber), like Finance invoice amounts. */
    private const AMOUNT_MAX = 'max:9999999999999.99';

    public function index()
    {
        $pendingJobSheets = JobSheet::with('purchaseOrder.quotation.inquiry.customer')
            ->where('execution_type', 'outhouse')
            ->doesntHave('outboundPo')
            ->latest()
            ->get();

        $outboundPos = OutboundPo::with(['jobSheet.purchaseOrder.quotation.inquiry.customer', 'vendor'])
            ->latest()
            ->get();

        return Inertia::render('Logistik/OutboundPos/Index', [
            'pendingJobSheets' => $pendingJobSheets,
            'outboundPos' => $outboundPos
        ]);
    }

    public function create(JobSheet $jobSheet)
    {
        if ($jobSheet->outboundPo) {
            return redirect()->route('logistik.outbound-pos.index')
                ->with('error', 'Outbound PO untuk Job Sheet ini sudah diterbitkan.');
        }

        $jobSheet->load('purchaseOrder.quotation.inquiry.customer');
        
        $inquiryId = $jobSheet->purchaseOrder->quotation->inquiry_id;
        $vendorQuotation = \App\Models\VendorQuotation::where('inquiry_id', $inquiryId)->first();
        $selectedVendor = $vendorQuotation ? \App\Models\Vendor::find($vendorQuotation->vendor_id) : null;
        
        $vendors = Vendor::all();

        return Inertia::render('Logistik/OutboundPos/Create', [
            'jobSheet' => $jobSheet,
            'vendors' => $vendors,
            'selectedVendor' => $selectedVendor
        ]);
    }

    public function store(Request $request, JobSheet $jobSheet)
    {
        if ($jobSheet->outboundPo) {
            return redirect()->route('logistik.outbound-pos.index')
                ->with('error', 'Outbound PO untuk Job Sheet ini sudah diterbitkan.');
        }

        $validated = $request->validate([
            'vendor_id' => 'required|exists:vendors,id',
            'po_number' => 'required|string|unique:outbound_pos,po_number|max:255',
            'amount' => 'required|numeric|min:0|'.self::AMOUNT_MAX,
        ]);

        $error = null;

        // Lock order (both endpoints): Job Sheet row first, then the vendor PO row.
        // CP12E: a vendor PO number taken by a concurrent request after validation becomes the same validation error.
        // A regular closure (not fn): $error must be captured by reference.
        // CP12J: outbound_pos_job_sheet_id_unique backs up the Job Sheet lock; a violation is answered like the guard.
        try {
            ManualNumberConflict::guard(function () use ($jobSheet, $validated, &$error) {
                DB::transaction(function () use ($jobSheet, $validated, &$error) {
                    $locked = JobSheet::whereKey($jobSheet->getKey())->lockForUpdate()->firstOrFail();

                    if ($locked->execution_type !== 'outhouse') {
                        $error = 'PO Vendor hanya dapat diterbitkan untuk Job Sheet outhouse.';
                        return;
                    }
                    if ($locked->outboundPo()->exists()) {
                        $error = 'Outbound PO untuk Job Sheet ini sudah diterbitkan.';
                        return;
                    }
                    if ($locked->status === 'completed') {
                        $error = 'Job Sheet yang sudah selesai tidak dapat diproses ulang.';
                        return;
                    }

                    $locked->outboundPo()->create([
                        'vendor_id' => $validated['vendor_id'],
                        'po_number' => $validated['po_number'],
                        'amount' => $validated['amount'],
                        'status' => 'pending',
                    ]);

                    // Otomatis ubah status Job Sheet induk menjadi in_progress
                    $locked->update([
                        'status' => 'in_progress',
                    ]);
                });
            }, 'outbound_pos', 'po_number', 'outbound_pos_po_number_unique', 'po_number', $validated['po_number'], 'unique:outbound_pos,po_number');
        } catch (QueryException $e) {
            if (! OneToOneConflict::matches($e, 'outbound_pos_job_sheet_id_unique')) {
                throw $e;
            }
            $error = 'Outbound PO untuk Job Sheet ini sudah diterbitkan.';
        }

        if ($error) {
            return redirect()->route('logistik.outbound-pos.index')->with('error', $error);
        }

        return redirect()->route('logistik.outbound-pos.index')->with('status', 'Outbound PO berhasil dikirim ke Vendor dan status Job Sheet diperbarui menjadi Sedang Dikerjakan.');
    }

    public function edit(OutboundPo $outboundPo)
    {
        $outboundPo->load('jobSheet.purchaseOrder.quotation.inquiry.customer', 'vendor');
        
        return Inertia::render('Logistik/OutboundPos/Edit', [
            'outboundPo' => $outboundPo,
            'selectedVendor' => $outboundPo->vendor,
        ]);
    }

    public function update(Request $request, OutboundPo $outboundPo)
    {
        $validated = $request->validate([
            'po_number' => 'required|string|max:255|unique:outbound_pos,po_number,' . $outboundPo->id,
            'amount' => 'required|numeric|min:0|'.self::AMOUNT_MAX,
        ]);

        // CP12G: decide on the rows locked inside the transaction, in the order store() and updateStatus() use
        // (Job Sheet, then vendor PO), so an edit and a completion are serialised and never pass each other's guard.
        // Only a pending, unpaid vendor PO is editable here; post-completion corrections are a separate workflow.
        $result = null;
        ManualNumberConflict::guard(function () use ($outboundPo, $validated, &$result) {
            DB::transaction(function () use ($outboundPo, $validated, &$result) {
                JobSheet::whereKey($outboundPo->job_sheet_id)->lockForUpdate()->first();
                $locked = OutboundPo::whereKey($outboundPo->getKey())->lockForUpdate()->first();

                if (! $locked) {
                    $result = 'missing';
                    return;
                }
                if ($locked->status !== 'pending' || $locked->payment_status === 'paid') {
                    $result = 'processed';
                    return;
                }

                $locked->update([
                    'po_number' => $validated['po_number'],
                    'amount' => $validated['amount'],
                ]);
                $result = 'updated';
            });
        }, 'outbound_pos', 'po_number', 'outbound_pos_po_number_unique', 'po_number', $validated['po_number'], 'unique:outbound_pos,po_number,'.$outboundPo->id);

        $redirect = redirect()->route('logistik.outbound-pos.index');

        return match ($result) {
            'missing' => $redirect->with('error', 'Purchase Order Vendor sudah tidak tersedia.'),
            'processed' => $redirect->with('error', 'Purchase Order Vendor yang sudah diproses tidak dapat diubah.'),
            default => $redirect->with('status', 'Outbound PO berhasil diperbarui.'),
        };
    }

    public function updateStatus(Request $request, OutboundPo $outboundPo)
    {
        // Approved R3 matrix (Checkpoint 3B): vendor PO pending → completed only; completed is terminal.
        $validated = $request->validate([
            'status' => 'required|in:completed'
        ], [
            'status.in' => 'PO Vendor yang sudah dibuat hanya dapat diselesaikan (barang diterima).',
        ]);

        DB::transaction(function () use ($outboundPo, $validated) {
            $jobSheet = JobSheet::whereKey($outboundPo->job_sheet_id)->lockForUpdate()->first();
            $locked = OutboundPo::whereKey($outboundPo->getKey())->lockForUpdate()->firstOrFail();

            if (! $jobSheet || (int) $locked->job_sheet_id !== (int) $jobSheet->getKey() || $jobSheet->execution_type !== 'outhouse') {
                throw ValidationException::withMessages(['status' => 'PO Vendor tidak terkait dengan Job Sheet outhouse yang sah.']);
            }
            if ($locked->status !== 'pending') {
                throw ValidationException::withMessages(['status' => 'PO Vendor ini sudah diselesaikan sebelumnya.']);
            }
            if ($jobSheet->status !== 'in_progress') {
                throw ValidationException::withMessages(['status' => 'Job Sheet tidak sedang dikerjakan vendor; status tidak dapat diubah.']);
            }

            $locked->update([
                'status' => $validated['status']
            ]);

            $jobSheet->update([
                'status' => 'completed'
            ]);
        });

        return redirect()->back()->with('status', 'Status Vendor PO berhasil diperbarui.');
    }
}
