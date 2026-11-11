<?php

namespace App\Http\Controllers;

use App\Models\Inquiry;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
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

        $attachmentPath = null;
        if ($request->hasFile('attachment')) {
            $attachmentPath = $request->file('attachment')->store('inquiries', 'public');
        }

        $details = $validated['details'] ?? [];
        $description = '';
        if ($validated['request_type'] === 'Produksi Rekayasa') {
            $description = $details['nama_barang'] ?? '';
        } else {
            $description = $details['pemesan'] ?? '';
        }

        DB::transaction(function () use ($request, $validated, $description, $details, $attachmentPath) {
            $request->user()->inquiries()->create([
                'request_type' => $validated['request_type'],
                'description' => $description,
                'details' => $details,
                'attachment_path' => $attachmentPath,
                'feasibility_status' => 'pending',
            ]);
        });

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

        $attachmentPath = $inquiry->attachment_path;
        if ($request->hasFile('attachment')) {
            if ($attachmentPath) {
                Storage::disk('public')->delete($attachmentPath);
            }
            $attachmentPath = $request->file('attachment')->store('inquiries', 'public');
        }

        $details = $validated['details'] ?? [];
        $description = '';
        if ($validated['request_type'] === 'Produksi Rekayasa') {
            $description = $details['nama_barang'] ?? '';
        } else {
            $description = $details['pemesan'] ?? '';
        }

        $inquiry->update([
            'request_type' => $validated['request_type'],
            'description' => $description,
            'details' => $details,
            'attachment_path' => $attachmentPath,
        ]);

        return redirect()->route('inquiries.index')->with('status', 'Inquiry berhasil diperbarui.');
    }
}
