<?php

namespace App\Http\Controllers;

use App\Models\Inquiry;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;
use Inertia\Inertia;

class InquiryController extends Controller
{
    public function index(Request $request)
    {
        $inquiries = Inquiry::where('customer_id', $request->user()->id)->latest()->get();
        return Inertia::render('Inquiries/Index', [
            'inquiries' => $inquiries
        ]);
    }

    public function create()
    {
        return Inertia::render('Inquiries/Create');
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'request_type' => 'required|string|max:255',
            'details' => 'nullable|array',
            'attachment' => 'nullable|file|mimes:pdf,doc,docx,xls,xlsx,zip,rar,png,jpg,jpeg|max:10240',
        ]);

        $details = $validated['details'] ?? [];
        $description = '';
        if ($validated['request_type'] === 'Produksi Rekayasa') {
            $description = $details['nama_barang'] ?? '';
        } else {
            $description = $details['pemesan'] ?? '';
        }

        $customerId = $request->user()->getAuthIdentifier();
        $attachmentPath = null;
        try {
            $created = DB::transaction(function () use ($customerId, $validated, $description, $details, &$attachmentPath) {
                // Queue behind R4 deletion and serialize RFQ number allocation for this customer.
                $customer = User::whereKey($customerId)->lockForUpdate()->first();
                if (! $customer) {
                    return false;
                }
                abort_unless($customer->role === User::ROLE_CUSTOMER, 403, 'Anda tidak memiliki akses ke halaman ini.');

                $attachmentPath = isset($validated['attachment'])
                    ? $validated['attachment']->store('inquiries', 'public')
                    : null;
                // CP11E: other customers share the RFQ namespace; see Inquiry::createWithDocumentNumber.
                Inquiry::createWithDocumentNumber(fn () => $customer->inquiries()->create([
                    'request_type' => $validated['request_type'],
                    'description' => $description,
                    'details' => $details,
                    'attachment_path' => $attachmentPath,
                    'feasibility_status' => 'pending',
                ]));

                return true;
            });
        } catch (Throwable $e) {
            // The transaction rolled back: remove only the attachment this request stored.
            if ($attachmentPath) {
                Storage::disk('public')->delete($attachmentPath);
            }
            throw $e;
        }

        if (! $created) {
            // No account remains on which to rotate a remember token.
            Auth::guard('web')->logoutCurrentDevice();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return redirect()->route('login')->with('status', 'Akun sudah tidak tersedia.');
        }

        return redirect()->route('inquiries.index')->with('status', 'Inquiry berhasil dibuat.');
    }

    public function edit(Inquiry $inquiry)
    {
        if ($inquiry->customer_id !== auth()->id()) {
            abort(403);
        }
        
        if ($inquiry->feasibility_status !== 'pending') {
            return redirect()->route('inquiries.index')->with('error', 'Inquiry yang sudah diproses tidak dapat diubah.');
        }

        return Inertia::render('Inquiries/Edit', [
            'inquiry' => $inquiry
        ]);
    }

    public function update(Request $request, Inquiry $inquiry)
    {
        if ($inquiry->customer_id !== auth()->id()) {
            abort(403);
        }
        
        if ($inquiry->feasibility_status !== 'pending') {
            return redirect()->route('inquiries.index')->with('error', 'Inquiry yang sudah diproses tidak dapat diubah.');
        }

        $validated = $request->validate([
            'request_type' => 'required|string|max:255',
            'details' => 'nullable|array',
            'attachment' => 'nullable|file|mimes:pdf,doc,docx,xls,xlsx,zip,rar,png,jpg,jpeg|max:10240',
        ]);

        $details = $validated['details'] ?? [];
        $description = '';
        if ($validated['request_type'] === 'Produksi Rekayasa') {
            $description = $details['nama_barang'] ?? '';
        } else {
            $description = $details['pemesan'] ?? '';
        }

        // CP12C: decide on the Inquiry row locked inside the transaction (the lock DPB feasibility, quotation creation
        // and R2 deletion take first), so an edit can never land after DPB decided. The new attachment is stored only
        // after that check; a failed write removes only that new file, and the replaced attachment is deleted only
        // after the commit (previously it was deleted before the database write).
        $newPath = null;
        $replaced = null;
        try {
            $result = DB::transaction(function () use ($request, $inquiry, $validated, $description, $details, &$newPath, &$replaced) {
                $locked = Inquiry::whereKey($inquiry->getKey())->lockForUpdate()->first();
                if (! $locked) {
                    return 'missing';
                }
                abort_if((int) $locked->customer_id !== (int) auth()->id(), 403);
                if ($locked->feasibility_status !== 'pending') {
                    return 'processed';
                }

                $attachmentPath = $locked->attachment_path;
                if ($request->hasFile('attachment')) {
                    $replaced = $locked->attachment_path;
                    $attachmentPath = $newPath = $request->file('attachment')->store('inquiries', 'public');
                }

                $locked->update([
                    'request_type' => $validated['request_type'],
                    'description' => $description,
                    'details' => $details,
                    'attachment_path' => $attachmentPath,
                ]);

                return 'updated';
            });
        } catch (Throwable $e) {
            if ($newPath) {
                Storage::disk('public')->delete($newPath);
            }
            throw $e;
        }

        if ($result === 'missing') {
            return redirect()->route('inquiries.index')->with('error', 'Inquiry sudah tidak tersedia.');
        }
        if ($result === 'processed') {
            return redirect()->route('inquiries.index')->with('error', 'Inquiry yang sudah diproses tidak dapat diubah.');
        }
        if ($replaced && $replaced !== $newPath) {
            Storage::disk('public')->delete($replaced);
        }

        return redirect()->route('inquiries.index')->with('status', 'Inquiry berhasil diperbarui.');
    }
}
