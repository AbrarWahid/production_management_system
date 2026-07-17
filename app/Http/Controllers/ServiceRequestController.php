<?php

namespace App\Http\Controllers;

use Inertia\Inertia;
use Illuminate\Http\Request;
use App\Models\ServiceRequest;

class ServiceRequestController extends Controller
{
    public function index(Request $request)
    {
        $requests = $request->user()->serviceRequests()->latest()->get();
        return Inertia::render('Requests/Index', [
            'requests' => $requests,
        ]);
    }

    public function create($type)
    {
        return Inertia::render('Requests/Create', [
            'requestType' => $type
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'type' => 'required|string|in:tool_production,teaching_aid,training,certification',
            'title' => 'required|string|max:255',
            'description' => 'required|string',
            'details' => 'nullable|array',
        ]);

        $request->user()->serviceRequests()->create($validated);

        return redirect()->route('requests.index')
            ->with('status', 'Permintaan berhasil dikirim!');
    }
}
