<?php

use App\Http\Controllers\ProfileController;
use App\Http\Controllers\InquiryController;
use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', function () {
    return redirect()->route('login');
});

Route::get('/dashboard', function () {
    return Inertia::render('Dashboard');
})->middleware(['auth', 'verified'])->name('dashboard');

Route::middleware('auth')->group(function () {
    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');

    Route::get('/inquiries', [InquiryController::class, 'index'])->name('inquiries.index');
    Route::get('/inquiries/create', [InquiryController::class, 'create'])->name('inquiries.create');
    Route::post('/inquiries', [InquiryController::class, 'store'])->name('inquiries.store');

    // UPM Routes
    Route::prefix('upm')->name('upm.')->group(function () {
        Route::get('/inquiries', [\App\Http\Controllers\UpmInquiryController::class, 'index'])->name('inquiries.index');
        Route::get('/inquiries/{inquiry}', [\App\Http\Controllers\UpmInquiryController::class, 'show'])->name('inquiries.show');
        Route::patch('/inquiries/{inquiry}/feasibility', [\App\Http\Controllers\UpmInquiryController::class, 'updateFeasibility'])->name('inquiries.feasibility');
    });
});

require __DIR__.'/auth.php';
