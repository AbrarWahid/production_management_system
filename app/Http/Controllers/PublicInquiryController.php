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
            
            // Data RFQ
            'request_type' => 'required|string|max:255',
            'description' => 'required|string',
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
            ]);
        }

        // Otomatis login
        Auth::login($user);

        // Buat Inquiry
        $user->inquiries()->create([
            'request_type' => $validated['request_type'],
            'description' => $validated['description'],
            'feasibility_status' => 'pending',
        ]);

        return redirect()->route('inquiries.index')->with('status', 'Inquiry berhasil dikirim. Anda sekarang telah masuk ke Dashboard Pelanggan.');
    }
}
