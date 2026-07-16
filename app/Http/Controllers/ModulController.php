<?php

namespace App\Http\Controllers;

use App\Models\Modul;
use Illuminate\Http\Request;
use Inertia\Inertia;

use Illuminate\Support\Facades\Storage;

// use Illuminate\Support\Facades\Storage;

class ModulController extends Controller
{

    public function download($id)
{
    $modul = Modul::findOrFail($id);

    $path = storage_path('app/public/' . $modul->file_pdf);

    return response()->download(
        $path,
        $modul->judul . '.pdf'
    );
}

    public function preview($id)
{
    $modul = Modul::findOrFail($id);

    $path = storage_path('app/public/' . $modul->file_pdf);

    if (!file_exists($path)) {
        abort(404, 'File tidak ditemukan');
    }

    return response()->file($path);
}
    public function index()
    {
        return Inertia::render('Modul/Index', [
            'moduls' => Modul::all()
        ]);
    }

    public function create()
    {
        return Inertia::render('Modul/Create');
    }

    public function store(Request $request)
{
    $request->validate([
    'judul' => 'required|string|max:255',
    'program_studi' => 'required|string',
    'deskripsi' => 'nullable|string',
    'file_pdf' => 'required|file|mimes:pdf|max:20480',
    ], [
        'judul.required' => 'Judul modul wajib diisi.',
        'program_studi.required' => 'Program studi wajib dipilih.',
        'file_pdf.required' => 'File PDF wajib diupload.',
        'file_pdf.mimes' => 'File harus berformat PDF.',
    ]);

    $filePath = null;

    if ($request->hasFile('file_pdf')) {
        $filePath = $request->file('file_pdf')
            ->store('modul', 'public');
    }

    Modul::create([
        'judul' => $request->judul,
        'program_studi' => $request->program_studi,
        'deskripsi' => $request->deskripsi,
        'file_pdf' => $filePath,
    ]);

    return redirect()->route('modul.index');
}

    public function show($id)
{
    $modul = Modul::findOrFail($id);

    return Inertia::render('Modul/Show', [
        'modul' => $modul,
        // 'previewUrl' => route('modul.preview', $modul->id),
    ]);
}

    public function edit($id)
    {
        $modul = Modul::findOrFail($id);

        return Inertia::render('Modul/Edit', [
            'modul' => $modul
        ]);
    }

    public function update(Request $request, $id)
{
   

    $modul = Modul::findOrFail($id);

    $request->validate([
    'judul' => 'required',
    'program_studi' => 'required',
    'deskripsi' => 'nullable',
    'file_pdf' => 'nullable|file|mimes:pdf|max:51200',
]);
    $data = [
        'judul' => $request->judul,
        'program_studi' => $request->program_studi,
        'deskripsi' => $request->deskripsi,
    ];

    if ($request->hasFile('file_pdf')) {

    if ($modul->file_pdf) {
        Storage::disk('public')
            ->delete($modul->file_pdf);
    }

    $data['file_pdf'] = $request
        ->file('file_pdf')
        ->store('modul', 'public');
}

    $modul->update($data);

    return redirect()->route('modul.index');
}

    public function destroy($id)
{
    $modul = Modul::findOrFail($id);

    if ($modul->file_pdf) {

        Storage::disk('public')
            ->delete($modul->file_pdf);
    }

    $modul->delete();

    return redirect()
        ->route('modul.index');
}
}