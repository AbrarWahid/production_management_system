<?php

namespace App\Http\Controllers;

use App\Models\Inquiry;
use App\Models\Vendor;
use App\Models\VendorQuotation;
use Illuminate\Http\Request;
use Inertia\Inertia;

class DpbInquiryController extends Controller
{
    public function index()
    {
        $inquiries = Inquiry::with('customer')->latest()->get();
        return Inertia::render('DPB/Inquiries/Index', [
            'inquiries' => $inquiries
        ]);
    }

    public function show(Inquiry $inquiry)
    {
        $inquiry->load('customer');
        $vendors = Vendor::orderBy('name')->get();

        return Inertia::render('DPB/Inquiries/Show', [
            'inquiry' => $inquiry,
            'vendors' => $vendors
        ]);
    }

    public function updateFeasibility(Request $request, Inquiry $inquiry)
    {
        $validated = $request->validate([
            'feasibility_status' => 'required|in:feasible_inhouse,feasible_outhouse,rejected',
            'vendor_id' => 'required_if:feasibility_status,feasible_outhouse|nullable|exists:vendors,id',
            'sifat_pesanan' => 'required|string',
            'jenis_pesanan' => 'required|string',
            'dasar_pesanan' => 'required|string',
            'status_gambar_kerja' => 'nullable|string|required_if:dasar_pesanan,Gambar kerja',
            'no_gambar' => 'nullable|string|required_if:dasar_pesanan,Gambar kerja',
            'contoh_benda_jadi' => 'nullable|string|required_if:dasar_pesanan,Contoh barang jadi',
        ]);

        $inquiry->update([
            'feasibility_status' => $validated['feasibility_status'],
            'sifat_pesanan' => $validated['sifat_pesanan'],
            'jenis_pesanan' => $validated['jenis_pesanan'],
            'dasar_pesanan' => $validated['dasar_pesanan'],
            'status_gambar_kerja' => $validated['status_gambar_kerja'] ?? null,
            'no_gambar' => $validated['no_gambar'] ?? null,
            'contoh_benda_jadi' => $validated['contoh_benda_jadi'] ?? null,
        ]);

        // Jika Outhouse, otomatis buat record permintaan penawaran ke Vendor
        if ($validated['feasibility_status'] === 'feasible_outhouse' && $validated['vendor_id']) {
            VendorQuotation::firstOrCreate([
                'inquiry_id' => $inquiry->id,
                'vendor_id' => $validated['vendor_id']
            ]);
        }

        return redirect()->route('dpb.inquiries.index')->with('status', 'Status kelayakan Inquiry berhasil diperbarui.');
    }

    public function destroy(Inquiry $inquiry)
    {
        if (auth()->user()->role !== \App\Models\User::ROLE_KETUA_DPB) {
            abort(403, 'Hanya Ketua DPB yang dapat menghapus Inquiry.');
        }

        if ($inquiry->feasibility_status !== 'rejected') {
            return back()->with('error', 'Hanya Inquiry yang berstatus Ditolak yang dapat dihapus.');
        }

        $inquiry->delete();

        return redirect()->route('dpb.inquiries.index')->with('status', 'Inquiry berhasil dihapus secara permanen.');
    }
}
