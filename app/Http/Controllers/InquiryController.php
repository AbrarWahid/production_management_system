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

        return redirect()->route('inquiries.index')->with('status', 'Inquiry berhasil dikirim dan sedang dievaluasi oleh tim UPM.');
    }
}
