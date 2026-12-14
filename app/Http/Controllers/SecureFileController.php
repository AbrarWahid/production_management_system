<?php

namespace App\Http\Controllers;

use App\Models\Inquiry;
use App\Models\Invoice;
use App\Models\PurchaseOrder;
use App\Models\User;
use App\Support\SecureFiles;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

/**
 * Phase 11 (B-1): authorized delivery of uploaded documents. The file is chosen by record + kind, never by a path
 * from the request. Who may read a file mirrors who can already open the page that links it:
 *
 *   Inquiry attachment      owner customer (inquiries.edit) · staff/ketua DPB (dpb.inquiries.show)
 *   Customer PO document    owner customer (purchase-orders.index) · staff DPB (dpb.job-sheets.create/edit)
 *   DP / payment proof      owner customer (customer.invoices.index) · staff/ketua Finance (finance.receipts.*)
 *
 * Authorization is decided before the file is looked up, so a refused user learns nothing about existence.
 */
class SecureFileController extends Controller
{
    public function inquiryAttachment(Request $request, Inquiry $inquiry): Response
    {
        $this->authorizeFor($request, $inquiry->customer_id, [User::ROLE_STAFF_DPB, User::ROLE_KETUA_DPB], 'inquiry', $inquiry->id);

        return $this->send($request, $inquiry->attachment_path, 'inquiries', "lampiran-{$inquiry->document_number}");
    }

    public function purchaseOrderDocument(Request $request, PurchaseOrder $purchaseOrder): Response
    {
        $this->authorizeFor($request, $purchaseOrder->quotation?->inquiry?->customer_id, [User::ROLE_STAFF_DPB], 'purchase_order', $purchaseOrder->id);

        return $this->send($request, $purchaseOrder->document_path, 'po-documents', "po-{$purchaseOrder->po_number}");
    }

    public function invoiceProof(Request $request, Invoice $invoice, string $kind): Response
    {
        $customerId = $invoice->jobSheet?->purchaseOrder?->quotation?->inquiry?->customer_id;
        $this->authorizeFor($request, $customerId, [User::ROLE_STAFF_FINANCE, User::ROLE_KETUA_FINANCE], 'invoice', $invoice->id);
        $path = $kind === 'dp-proof' ? $invoice->dp_proof_path : $invoice->payment_proof_path;

        return $this->send($request, $path, 'payment_proofs', "{$kind}-{$invoice->invoice_number}");
    }

    private function authorizeFor(Request $request, ?int $ownerId, array $staffRoles, string $type, int $id): void
    {
        $user = $request->user();
        $allowed = $user->role === User::ROLE_CUSTOMER
            ? $ownerId !== null && (int) $ownerId === (int) $user->id
            : in_array($user->role, $staffRoles, true);

        if (! $allowed) {
            // Metadata only: never the path or file contents.
            Log::warning('secure_file.denied', ['user_id' => $user->id, 'role' => $user->role, 'record' => $type, 'record_id' => $id]);
            abort(403);
        }
    }

    private function send(Request $request, ?string $path, string $directory, string $baseName): Response
    {
        $disk = SecureFiles::locate($path, $directory);
        $extension = $disk ? SecureFiles::extension($path) : null;

        if (! $disk || ! isset(SecureFiles::MIME[$extension])) {
            abort(404);
        }

        $inline = in_array($extension, SecureFiles::INLINE, true) && ! $request->boolean('download');
        $name = preg_replace('/[^A-Za-z0-9._-]+/', '-', $baseName).'.'.$extension;

        return Storage::disk($disk)->response($path, $name, [
            'Content-Type' => SecureFiles::MIME[$extension],
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ], $inline ? 'inline' : 'attachment');
    }
}
