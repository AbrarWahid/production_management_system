<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

use App\Models\Invoice;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;
use Inertia\Inertia;

class CustomerInvoiceController extends Controller
{
    public function index(Request $request)
    {
        $invoices = Invoice::with(['jobSheet.purchaseOrder.quotation.inquiry', 'receipt'])
            ->whereHas('jobSheet.purchaseOrder.quotation.inquiry', function ($query) use ($request) {
                $query->where('customer_id', $request->user()->id);
            })
            ->latest()
            ->get();

        return Inertia::render('Customer/Invoices/Index', [
            'invoices' => $invoices
        ]);
    }

    public function pay(Request $request, Invoice $invoice)
    {
        // Ensure invoice belongs to the logged-in customer
        $invoice->load('jobSheet.purchaseOrder.quotation.inquiry');
        if ($invoice->jobSheet->purchaseOrder->quotation->inquiry->customer_id !== $request->user()->id) {
            abort(403, 'Unauthorized action.');
        }

        if ($invoice->status === 'paid') {
            return redirect()->back()->with('error', 'Tagihan ini sudah lunas.');
        }

        $inquiryPaymentMethod = $invoice->jobSheet->purchaseOrder->quotation->inquiry->details['terms_of_payment']
            ?? $invoice->payment_method_preference
            ?? $request->input('payment_method_preference', 'Transfer');

        $request->merge([
            'payment_method_preference' => $inquiryPaymentMethod,
        ]);

        $validated = $request->validate([
            'payment_method_preference' => 'required|in:COD,Transfer',
            'payment_proof' => 'required_if:payment_method_preference,Transfer|nullable|file|mimes:jpg,jpeg,png,pdf|max:10240'
        ], [
            'payment_proof.required_if' => 'Bukti transfer wajib diunggah untuk metode pembayaran Transfer Bank.'
        ]);

        // CP11C: decide on the invoice row locked inside the transaction, the same lock Finance takes for the receipt,
        // DP verification and rejection, so a stale upload cannot reopen a verified (paid / receipted) invoice. The new
        // proof is written only after the final-state check; a failed write removes only that new file; the replaced,
        // never-verified proof is deleted only after the commit, as before but no longer ahead of the database.
        $newPath = null;
        $replaced = null;
        $outcome = null;
        try {
            DB::transaction(function () use ($request, $invoice, $validated, &$newPath, &$replaced, &$outcome) {
                $locked = Invoice::whereKey($invoice->getKey())->lockForUpdate()->firstOrFail();
                abort_if((int) $locked->job_sheet_id !== (int) $invoice->job_sheet_id, 403, 'Unauthorized action.');

                if ($locked->status === 'paid' || $locked->receipt()->exists()) {
                    $outcome = $locked->status === 'paid' ? 'paid' : 'verified';
                    return;
                }

                $isDpStage = (float) ($locked->down_payment ?? 0) > 0 && in_array($locked->status, ['unpaid', 'dp_payment_failed'], true);
                $column = $isDpStage ? 'dp_proof_path' : 'payment_proof_path';
                $data = [
                    'payment_method_preference' => $validated['payment_method_preference'],
                    'status' => $isDpStage ? 'pending_dp_verification' : 'pending_verification',
                ];

                if ($request->hasFile('payment_proof')) {
                    $replaced = $locked->{$column};
                    $data[$column] = $newPath = $request->file('payment_proof')->store('payment_proofs', 'public');
                } elseif ($validated['payment_method_preference'] === 'COD') {
                    $replaced = $locked->{$column};
                    $data[$column] = null;
                }

                $locked->update($data);
                $outcome = $isDpStage ? 'dp' : 'settlement';
            });
        } catch (Throwable $e) {
            if ($newPath) {
                Storage::disk('public')->delete($newPath);
            }
            throw $e;
        }

        if ($replaced) {
            Storage::disk('public')->delete($replaced);
        }

        return match ($outcome) {
            'paid' => redirect()->back()->with('error', 'Tagihan ini sudah lunas.'),
            'verified' => redirect()->back()->with('error', 'Pembayaran sudah diverifikasi dan tidak dapat diubah.'),
            'dp' => redirect()->back()->with('status', 'Konfirmasi pembayaran Uang Muka (DP) berhasil dikirim dan menunggu verifikasi Finance.'),
            default => redirect()->back()->with('status', 'Konfirmasi pembayaran berhasil dikirim dan menunggu verifikasi Finance.'),
        };
    }
}
