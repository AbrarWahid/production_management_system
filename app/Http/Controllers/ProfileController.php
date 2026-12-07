<?php

namespace App\Http\Controllers;

use App\Http\Requests\ProfileUpdateRequest;
use App\Models\User;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Redirect;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ProfileController extends Controller
{
    public const DELETE_BLOCKED_MESSAGE = 'Akun tidak dapat dihapus karena memiliki riwayat pengajuan atau transaksi yang wajib dipertahankan. Hubungi administrator Polman bila Anda tidak lagi memerlukan akses.';

    /**
     * Display the user's profile form.
     */
    public function edit(Request $request): Response
    {
        return Inertia::render('Profile/Edit', [
            'mustVerifyEmail' => $request->user() instanceof MustVerifyEmail,
            'status' => session('status'),
        ]);
    }

    /**
     * Update the user's profile information.
     */
    public function update(ProfileUpdateRequest $request): RedirectResponse
    {
        $request->user()->fill($request->validated());

        if ($request->user()->isDirty('email')) {
            $request->user()->email_verified_at = null;
        }

        $request->user()->save();

        return Redirect::route('profile.edit');
    }

    /**
     * Delete the user's account.
     */
    public function destroy(Request $request): RedirectResponse
    {
        $request->validate([
            'password' => ['required', 'current_password'],
        ]);

        // R4: an account that owns inquiries would cascade-delete its whole transaction history
        // (inquiry → quotation → PO → job sheet → DO/invoice → receipt). Check and delete atomically;
        // FOR UPDATE on the user row also serialises against a concurrent inquiry insert.
        $deleted = DB::transaction(function () use ($request) {
            $user = User::whereKey($request->user()->getKey())->lockForUpdate()->first();

            if (! $user || $user->inquiries()->exists()) {
                return false;
            }

            Auth::logout();

            return (bool) $user->delete();
        });

        if (! $deleted) {
            throw ValidationException::withMessages(['account' => self::DELETE_BLOCKED_MESSAGE]);
        }

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return Redirect::to('/');
    }
}
