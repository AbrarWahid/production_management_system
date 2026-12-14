<?php

namespace App\Http\Controllers;

use App\Models\Inquiry;
use App\Models\Vendor;
use App\Models\VendorQuotation;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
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
            'vendors' => $vendors,
            'feasibilityLocked' => $inquiry->quotation()->exists(), // CP11H: mirrors the backend guard
        ]);
    }

    public function updateFeasibility(Request $request, Inquiry $inquiry)
    {
        $updated = DB::transaction(function () use ($request, $inquiry) {
            // R2 deletion and DPB quotation creation lock the same parent first.
            $locked = Inquiry::whereKey($inquiry->getKey())->lockForUpdate()->first();
            if (! $locked) {
                return 'missing';
            }
            // CP11H (E6): the decision is locked once a DPB quotation exists. Quotation creation takes this same
            // row lock first, so no quotation can appear between this check and the commit.
            if ($locked->quotation()->exists()) {
                return 'locked';
            }

            $rules = [
                'feasibility_status' => 'required|in:feasible_inhouse,feasible_outhouse,rejected',
                'vendor_id' => 'required_if:feasibility_status,feasible_outhouse|nullable|string',
                'sifat_pesanan' => 'required|string',
            ];
            if (! in_array($locked->request_type, ['Konsultasi', 'Pelatihan'])) {
                $rules['jenis_pesanan'] = 'required|string';
                $rules['dasar_pesanan'] = 'required|string';
                $rules['status_gambar_kerja'] = 'nullable|string|required_if:dasar_pesanan,Gambar kerja';
                $rules['no_gambar'] = 'nullable|string|required_if:dasar_pesanan,Gambar kerja';
                $rules['contoh_benda_jadi'] = 'nullable|string|required_if:dasar_pesanan,Contoh barang jadi';
            }
            $validated = $request->validate($rules);

            $locked->update([
                'feasibility_status' => $validated['feasibility_status'],
                'sifat_pesanan' => $validated['sifat_pesanan'],
                'jenis_pesanan' => $validated['jenis_pesanan'] ?? null,
                'dasar_pesanan' => $validated['dasar_pesanan'] ?? null,
                'status_gambar_kerja' => $validated['status_gambar_kerja'] ?? null,
                'no_gambar' => $validated['no_gambar'] ?? null,
                'contoh_benda_jadi' => $validated['contoh_benda_jadi'] ?? null,
            ]);

            if ($validated['feasibility_status'] === 'feasible_outhouse' && ! empty($validated['vendor_id'])) {
                // The form submits a vendor name, not its database ID.
                $vendor = Vendor::firstOrCreate(['name' => $validated['vendor_id']]);
                VendorQuotation::firstOrCreate(['inquiry_id' => $locked->getKey(), 'vendor_id' => $vendor->id]);
            }

            return 'updated';
        });

        if ($updated === 'missing') {
            return redirect()->route('dpb.inquiries.index')->with('error', 'Inquiry sudah tidak tersedia.');
        }
        if ($updated === 'locked') {
            return redirect()->route('dpb.inquiries.show', $inquiry)->with('error', self::FEASIBILITY_LOCKED_MESSAGE);
        }

        return redirect()->route('dpb.inquiries.index')->with('status', 'Status kelayakan Inquiry berhasil diperbarui.');
    }

    public const FEASIBILITY_LOCKED_MESSAGE = 'Feasibility tidak dapat diubah karena Inquiry sudah memiliki Quotation.';

    /** Statuses whose inquiries never reached a quotation and may be removed (R2). */
    public const DELETABLE_STATUSES = ['pending', 'rejected'];

    public const DELETE_BLOCKED_MESSAGE = 'Inquiry ini tidak dapat dihapus karena sudah diproses atau memiliki dokumen penawaran/transaksi. Riwayat dokumen harus dipertahankan.';

    public function destroy(Inquiry $inquiry)
    {
        // Check and delete atomically. FOR UPDATE on the inquiry row also serialises against a
        // concurrent quotation/vendor-quotation insert, whose FK check needs a key-share lock on it.
        $deleted = DB::transaction(function () use ($inquiry) {
            $locked = Inquiry::whereKey($inquiry->getKey())->lockForUpdate()->first();

            if (! $locked
                || ! in_array($locked->feasibility_status, self::DELETABLE_STATUSES, true)
                || $locked->quotation()->exists()
                || VendorQuotation::where('inquiry_id', $locked->getKey())->exists()) {
                return false;
            }

            return (bool) $locked->delete();
        });

        if (! $deleted) {
            return redirect()->route('dpb.inquiries.index')->with('error', self::DELETE_BLOCKED_MESSAGE);
        }

        return redirect()->route('dpb.inquiries.index')->with('status', 'Inquiry berhasil dihapus secara permanen.');
    }
}
