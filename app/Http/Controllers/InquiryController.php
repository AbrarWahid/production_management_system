<?php

namespace App\Http\Controllers;

use App\Models\Inquiry;
use Illuminate\Http\Request;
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
            'description' => 'required|string',
        ]);

        $request->user()->inquiries()->create([
            'request_type' => $validated['request_type'],
            'description' => $validated['description'],
            'feasibility_status' => 'pending',
        ]);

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
            'description' => 'required|string',
        ]);

        $inquiry->update([
            'request_type' => $validated['request_type'],
            'description' => $validated['description'],
        ]);

        return redirect()->route('inquiries.index')->with('status', 'Inquiry berhasil diperbarui.');
    }
}
