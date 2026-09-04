<?php

namespace App\Http\Controllers;

use App\Models\Inquiry;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules;

class PublicInquiryController extends Controller
{
    public function store(Request $request)
    {
        $validated = $request->validate([
            // Data Diri
            'name' => 'required|string|max:255',
            'email' => 'required|string|email|max:255',
            'password' => ['required', Rules\Password::defaults()],
            'phone' => 'nullable|string|max:20',
            'institution' => 'nullable|string|max:255',
            
            // Data RFQ
            'request_type' => 'required|string|max:255',
            'details' => 'nullable|array',
            'attachment' => 'nullable|file|max:10240',
        ]);

        // Cek apakah user dengan email tersebut sudah ada
        $user = User::where('email', $validated['email'])->first();

        if ($user) {
            // Jika ada tapi bukan customer, tolak
            if ($user->role !== 'customer') {
                return back()->withErrors(['email' => 'Email ini digunakan oleh staf internal.']);
            }
            // Jika customer, verifikasi passwordnya agar bisa login otomatis
            if (!Hash::check($validated['password'], $user->password)) {
                return back()->withErrors(['password' => 'Email sudah terdaftar. Silakan masukkan kata sandi yang benar, atau Login terlebih dahulu.']);
            }
        } else {
            // Buat user baru
            $user = User::create([
                'name' => $validated['name'],
                'email' => $validated['email'],
                'password' => Hash::make($validated['password']),
                'role' => 'customer',
                'phone' => $validated['phone'] ?? null,
                'institution' => $validated['institution'] ?? null,
            ]);
        }

        // Otomatis login
        Auth::login($user);

        // Generate Document Number RFQYY.XXX
        $year2Digit = date('y');
        $fullYear = date('Y');
        $latestInquiry = Inquiry::whereYear('created_at', $fullYear)->latest('id')->first();
        
        $nextNumber = 1;
        if ($latestInquiry && $latestInquiry->document_number) {
            $parts = explode('.', $latestInquiry->document_number);
            if (count($parts) === 2) {
                $nextNumber = intval($parts[1]) + 1;
            } else {
                $nextNumber = Inquiry::whereYear('created_at', $fullYear)->count() + 1;
            }
        }
        $documentNumber = 'RFQ' . $year2Digit . '.' . str_pad($nextNumber, 3, '0', STR_PAD_LEFT);

        $details = $validated['details'] ?? [];
        $description = '';
        if ($validated['request_type'] === 'Produksi Rekayasa') {
            $description = $details['nama_barang'] ?? '';
        } else {
            $description = $details['pemesan'] ?? '';
        }

        $attachmentPath = null;
        if ($request->hasFile('attachment')) {
            $attachmentPath = $request->file('attachment')->store('inquiries', 'public');
        }

        // Buat Inquiry
        $user->inquiries()->create([
            'document_number' => $documentNumber,
            'request_type' => $validated['request_type'],
            'description' => $description,
            'details' => $details,
            'attachment_path' => $attachmentPath,
            'feasibility_status' => 'pending',
        ]);

        return redirect()->route('inquiries.index')->with('status', 'Inquiry berhasil dikirim. Anda sekarang telah masuk ke Dashboard Pelanggan.');
    }
}
