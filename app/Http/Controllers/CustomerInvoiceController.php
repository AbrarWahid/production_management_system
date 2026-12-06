<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

use App\Models\Invoice;
use Illuminate\Support\Facades\Storage;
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

        $hasDp = (float) ($invoice->down_payment ?? 0) > 0;
        $isDpStage = $hasDp && in_array($invoice->status, ['unpaid', 'dp_payment_failed'], true);

        if ($isDpStage) {
            $data = [
                'payment_method_preference' => $validated['payment_method_preference'],
                'status' => 'pending_dp_verification',
            ];

            if ($request->hasFile('payment_proof')) {
                if ($invoice->dp_proof_path) {
                    Storage::disk('public')->delete($invoice->dp_proof_path);
                }
                $data['dp_proof_path'] = $request->file('payment_proof')->store('payment_proofs', 'public');
            } elseif ($validated['payment_method_preference'] === 'COD') {
                if ($invoice->dp_proof_path) {
                    Storage::disk('public')->delete($invoice->dp_proof_path);
                }
                $data['dp_proof_path'] = null;
            }

            $invoice->update($data);

            return redirect()->back()->with('status', 'Konfirmasi pembayaran Uang Muka (DP) berhasil dikirim dan menunggu verifikasi Finance.');
        }

        $data = [
            'payment_method_preference' => $validated['payment_method_preference'],
            'status' => 'pending_verification'
        ];

        if ($request->hasFile('payment_proof')) {
            if ($invoice->payment_proof_path) {
                Storage::disk('public')->delete($invoice->payment_proof_path);
            }
            $path = $request->file('payment_proof')->store('payment_proofs', 'public');
            $data['payment_proof_path'] = $path;
        } elseif ($validated['payment_method_preference'] === 'COD') {
            if ($invoice->payment_proof_path) {
                Storage::disk('public')->delete($invoice->payment_proof_path);
            }
            $data['payment_proof_path'] = null;
        }

        $invoice->update($data);

        return redirect()->back()->with('status', 'Konfirmasi pembayaran berhasil dikirim dan menunggu verifikasi Finance.');
    }
}
